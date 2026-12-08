import { buildSeedDatabase } from '../data/seed';
import { detectAnomalies } from './anomalyEngine';
import {
  calculateDataQualityScore,
  calculateSubmissionLines,
  convertGasesToCo2e,
  round2,
  type ActivityLineInput,
} from './calculationEngine';
import { bootstrapSeedLedgerHashes, createLedgerEvent } from './ledgerService';
import { validateSubmission } from './validationEngine';
import {
  canTransitionStatus,
  createApprovalRecord,
  createWorkflowAuditLog,
  createWorkflowNotification,
  mapStatusToLedgerEventType,
} from './workflowService';
import type {
  AdminThresholds,
  Batch,
  CapAndTraceDatabase,
  Component,
  DataSourceType,
  EmissionFactor,
  EvidenceFile,
  GasBreakdown,
  IndustryTemplate,
  Organization,
  Product,
  Scenario,
  Submission,
  SubmissionStatus,
  User,
} from '../types/domain';

const STORAGE_KEY = 'capandtrace_db_v1';

/**
 * In-memory + localStorage Repository Service.
 * Designed so every method maps 1:1 to a future REST endpoint under /api/v1/...
 * (e.g., GET /api/v1/products, POST /api/v1/submissions, POST /api/v1/ledger/verify).
 */
export async function loadOrSeedDatabase(): Promise<CapAndTraceDatabase> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CapAndTraceDatabase;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.ledgerEvents)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seed if localStorage is corrupted
  }

  return resetDatabaseToSeed();
}

export async function resetDatabaseToSeed(): Promise<CapAndTraceDatabase> {
  const seed = buildSeedDatabase();
  seed.ledgerEvents = await bootstrapSeedLedgerHashes(seed.ledgerEvents);
  saveDatabase(seed);
  return seed;
}

export function saveDatabase(db: CapAndTraceDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

// ============================================================================
// Role-Based Visibility Enforcement (Service Layer)
// Suppliers are strictly isolated to their own organization's assignments & submissions.
// ============================================================================

export function getVisibleComponentsForUser(
  db: CapAndTraceDatabase,
  user: User,
  batchId?: string
): Component[] {
  const filtered = batchId ? db.components.filter((c) => c.batchId === batchId) : db.components;
  if (user.role === 'supplier') {
    return filtered.filter((c) => c.assignedSupplierId === user.organizationId);
  }
  if (user.role === 'public') {
    return [];
  }
  return filtered;
}

export function getVisibleSubmissionsForUser(
  db: CapAndTraceDatabase,
  user: User,
  batchId?: string
): Submission[] {
  const filtered = batchId ? db.submissions.filter((s) => s.batchId === batchId) : db.submissions;
  if (user.role === 'supplier') {
    return filtered.filter((s) => s.supplierOrgId === user.organizationId);
  }
  if (user.role === 'public') {
    return [];
  }
  return filtered;
}

export function getVisibleNotificationsForUser(
  db: CapAndTraceDatabase,
  user: User
) {
  return db.notifications
    .filter((n) => {
      if (n.targetRole !== 'all' && n.targetRole !== user.role) return false;
      if (n.targetOrgId && n.targetOrgId !== user.organizationId) return false;
      return true;
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

// ============================================================================
// Product, Batch & BOM Operations (/api/v1/products, /api/v1/batches, /api/v1/bom)
// ============================================================================

export function createProductAndInitialBatch(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    name: string;
    sku: string;
    industry: Product['industry'];
    massKg: number;
    unit: string;
    description: string;
    batchCode: string;
    quantityUnits: number;
    productionDate: string;
  }
): { db: CapAndTraceDatabase; product: Product; batch: Batch } {
  const now = new Date().toISOString();
  const product: Product = {
    id: `prod-${Date.now()}`,
    name: input.name.trim(),
    sku: input.sku.trim(),
    industry: input.industry,
    massKg: input.massKg,
    unit: input.unit.trim() || 'unit',
    manufacturerOrgId: actor.organizationId,
    description: input.description.trim(),
    createdAt: now,
  };

  const token = `pass-${input.batchCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  const batch: Batch = {
    id: `batch-${Date.now()}`,
    batchCode: input.batchCode.trim(),
    productId: product.id,
    quantityUnits: input.quantityUnits,
    traceabilityToken: token,
    productionDate: input.productionDate,
    status: 'Active',
    createdAt: now,
  };

  const template = db.industryTemplates.find((t) => t.industry === input.industry);
  const lastStage = template?.stages[template.stages.length - 1]?.stageName ?? 'Assembly';

  const rootComponent: Component = {
    id: `comp-${Date.now()}-root`,
    productId: product.id,
    batchId: batch.id,
    parentId: null,
    name: `${product.name} — Final ${lastStage}`,
    materialType: 'Final Assembly',
    quantity: 1,
    unit: product.unit,
    massKg: product.massKg,
    stage: lastStage,
    assignedSupplierId: actor.organizationId,
    deadline: input.productionDate,
    isManufacturerOwnStage: true,
  };

  const nextDb: CapAndTraceDatabase = {
    ...db,
    products: [...db.products, product],
    batches: [...db.batches, batch],
    components: [...db.components, rootComponent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'PRODUCT_BATCH_CREATED',
        entityType: 'Batch',
        entityId: batch.id,
        summary: `Created product "${product.name}" (${product.industry}) and batch ${batch.batchCode}.`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb, product, batch };
}

export function createBatchForProduct(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    productId: string;
    batchCode: string;
    quantityUnits: number;
    productionDate: string;
    cloneBomFromBatchId?: string;
  }
): { db: CapAndTraceDatabase; batch: Batch } {
  const product = db.products.find((p) => p.id === input.productId);
  if (!product) throw new Error('Product not found.');

  const now = new Date().toISOString();
  const token = `pass-${input.batchCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  const batch: Batch = {
    id: `batch-${Date.now()}`,
    batchCode: input.batchCode.trim(),
    productId: product.id,
    quantityUnits: input.quantityUnits,
    traceabilityToken: token,
    productionDate: input.productionDate,
    status: 'Active',
    createdAt: now,
  };

  const newComponents: Component[] = [];
  const newEdges = [...db.bomEdges];

  if (input.cloneBomFromBatchId) {
    const sourceComps = db.components.filter((c) => c.batchId === input.cloneBomFromBatchId);
    const idMap = new Map<string, string>();
    sourceComps.forEach((c, idx) => {
      idMap.set(c.id, `comp-${Date.now()}-${idx}`);
    });
    for (const c of sourceComps) {
      const clonedId = idMap.get(c.id)!;
      const clonedParent = c.parentId ? idMap.get(c.parentId) ?? null : null;
      newComponents.push({
        ...c,
        id: clonedId,
        batchId: batch.id,
        parentId: clonedParent,
        deadline: input.productionDate,
      });
      if (clonedParent) {
        newEdges.push({
          id: `edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          batchId: batch.id,
          parentComponentId: clonedParent,
          childComponentId: clonedId,
          quantityPerParent: c.quantity,
        });
      }
    }
  }

  const nextDb: CapAndTraceDatabase = {
    ...db,
    batches: [...db.batches, batch],
    components: [...db.components, ...newComponents],
    bomEdges: newEdges,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'BATCH_CREATED',
        entityType: 'Batch',
        entityId: batch.id,
        summary: `Created batch ${batch.batchCode} for ${product.name}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, batch };
}

export function addOrUpdateBomComponent(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    id?: string;
    productId: string;
    batchId: string;
    parentId: string | null;
    name: string;
    materialType: string;
    quantity: number;
    unit: string;
    massKg: number;
    stage: string;
    assignedSupplierId: string | null;
    deadline: string | null;
    isManufacturerOwnStage?: boolean;
  }
): { db: CapAndTraceDatabase; error?: string } {
  // Validate component mass <= parent mass
  if (input.parentId) {
    const parent = db.components.find((c) => c.id === input.parentId);
    if (parent && parent.massKg > 0 && input.massKg > parent.massKg) {
      return {
        db,
        error: `Component mass (${input.massKg} kg) cannot exceed parent "${parent.name}" mass (${parent.massKg} kg).`,
      };
    }
  }

  let components = [...db.components];
  let bomEdges = [...db.bomEdges];
  let notifications = [...db.notifications];

  if (input.id) {
    components = components.map((c) =>
      c.id === input.id
        ? {
            ...c,
            parentId: input.parentId,
            name: input.name.trim(),
            materialType: input.materialType.trim(),
            quantity: input.quantity,
            unit: input.unit.trim(),
            massKg: input.massKg,
            stage: input.stage,
            assignedSupplierId: input.assignedSupplierId,
            deadline: input.deadline,
            isManufacturerOwnStage: input.isManufacturerOwnStage,
          }
        : c
    );
  } else {
    const newId = `comp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const comp: Component = {
      id: newId,
      productId: input.productId,
      batchId: input.batchId,
      parentId: input.parentId,
      name: input.name.trim(),
      materialType: input.materialType.trim(),
      quantity: input.quantity,
      unit: input.unit.trim(),
      massKg: input.massKg,
      stage: input.stage,
      assignedSupplierId: input.assignedSupplierId,
      deadline: input.deadline,
      isManufacturerOwnStage: input.isManufacturerOwnStage,
    };
    components.push(comp);
    if (input.parentId) {
      bomEdges.push({
        id: `edge-${Date.now()}`,
        productId: input.productId,
        batchId: input.batchId,
        parentComponentId: input.parentId,
        childComponentId: newId,
        quantityPerParent: input.quantity,
      });
    }

    if (input.assignedSupplierId && input.assignedSupplierId !== actor.organizationId) {
      notifications = [
        createWorkflowNotification({
          targetRole: 'supplier',
          targetOrgId: input.assignedSupplierId,
          title: `New BOM Assignment · ${input.name}`,
          message: `You have been invited to submit ${input.stage} emissions data${input.deadline ? ` (due ${input.deadline})` : ''}.`,
          severity: 'info',
          linkView: 'supplier',
        }),
        ...notifications,
      ];
    }
  }

  const nextDb: CapAndTraceDatabase = {
    ...db,
    components,
    bomEdges,
    notifications,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: input.id ? 'BOM_COMPONENT_UPDATED' : 'BOM_COMPONENT_ADDED',
        entityType: 'Component',
        entityId: input.id ?? 'new',
        summary: `${input.id ? 'Updated' : 'Added'} BOM node "${input.name}" (${input.massKg} kg, stage: ${input.stage}).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb };
}

export function deleteBomComponent(
  db: CapAndTraceDatabase,
  actor: User,
  componentId: string
): CapAndTraceDatabase {
  const toDelete = new Set<string>();
  function collect(id: string) {
    toDelete.add(id);
    db.components.filter((c) => c.parentId === id).forEach((child) => collect(child.id));
  }
  collect(componentId);

  const target = db.components.find((c) => c.id === componentId);
  const nextDb: CapAndTraceDatabase = {
    ...db,
    components: db.components.filter((c) => !toDelete.has(c.id)),
    bomEdges: db.bomEdges.filter(
      (e) => !toDelete.has(e.parentComponentId) && !toDelete.has(e.childComponentId)
    ),
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'BOM_COMPONENT_DELETED',
        entityType: 'Component',
        entityId: componentId,
        summary: `Removed BOM component "${target?.name ?? componentId}" and ${toDelete.size - 1} child node(s).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

// ============================================================================
// Supplier Submission & Correction (/api/v1/submissions)
// ============================================================================

export async function submitComponentActivityData(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    batchId: string;
    componentId: string;
    dataSource: DataSourceType;
    reportingPeriodEnd: string;
    productionOutputUnits: number;
    productionOutputUnit: string;
    lineInputs: ActivityLineInput[];
    gasBreakdown?: GasBreakdown;
    evidence: EvidenceFile[];
    isDraft?: boolean;
    parentSubmissionId?: string | null;
    correctionReason?: string;
  }
): Promise<{ db: CapAndTraceDatabase; submission: Submission; error?: string }> {
  const component = db.components.find((c) => c.id === input.componentId);
  const batch = db.batches.find((b) => b.id === input.batchId);
  if (!component || !batch) {
    return { db, submission: {} as Submission, error: 'Component or batch not found.' };
  }
  const product = db.products.find((p) => p.id === batch.productId);
  if (!product) {
    return { db, submission: {} as Submission, error: 'Product not found.' };
  }

  // Enforce supplier isolation
  if (actor.role === 'supplier' && component.assignedSupplierId !== actor.organizationId) {
    return {
      db,
      submission: {} as Submission,
      error: 'Access denied: you may only submit data for components assigned to your organization.',
    };
  }

  // Check if latest submission is Locked
  const existingForComp = db.submissions
    .filter((s) => s.batchId === input.batchId && s.componentId === input.componentId)
    .sort((a, b) => b.revision - a.revision);
  const latestExisting = existingForComp[0];

  if (latestExisting && latestExisting.status === 'Locked') {
    return {
      db,
      submission: latestExisting,
      error: 'This component submission is Locked and cannot be modified.',
    };
  }

  const revision = latestExisting ? latestExisting.revision + 1 : 1;
  const isCorrection = Boolean(
    input.parentSubmissionId || (latestExisting && latestExisting.status === 'Needs Correction')
  );

  const { lines, linesTotalCo2eKg } = calculateSubmissionLines(input.lineInputs, db.emissionFactors);
  const gasRes = convertGasesToCo2e(input.gasBreakdown);
  const totalCo2eKg = round2(linesTotalCo2eKg + gasRes.totalCo2eKg);

  const now = new Date().toISOString();
  const subId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const status: SubmissionStatus = input.isDraft ? 'Draft' : 'Submitted';

  const parentComponent = component.parentId
    ? db.components.find((c) => c.id === component.parentId) ?? null
    : null;
  const siblingComponents = component.parentId
    ? db.components.filter((c) => c.batchId === batch.id && c.parentId === component.parentId)
    : [];
  const template = db.industryTemplates.find((t) => t.industry === product.industry) ?? null;

  const partialSub = {
    id: subId,
    batchId: batch.id,
    componentId: component.id,
    stage: component.stage,
    lines,
    totalCo2eKg,
    evidence: input.evidence,
    productionOutputUnits: input.productionOutputUnits,
    parentSubmissionId: input.parentSubmissionId ?? latestExisting?.id ?? null,
  };

  const validationResult = validateSubmission({
    submission: partialSub,
    component,
    parentComponent,
    siblingComponents,
    template,
    allSubmissions: db.submissions,
    factors: db.emissionFactors,
    thresholds: db.thresholds,
  });

  const dq = calculateDataQualityScore(
    input.dataSource,
    input.evidence.length,
    input.reportingPeriodEnd,
    validationResult,
    now
  );

  const newSub: Submission = {
    id: subId,
    batchId: batch.id,
    componentId: component.id,
    supplierOrgId: component.assignedSupplierId ?? actor.organizationId,
    submittedByUserId: actor.id,
    stage: component.stage,
    revision,
    parentSubmissionId: input.parentSubmissionId ?? latestExisting?.id ?? null,
    correctionReason: input.correctionReason,
    status,
    dataSource: input.dataSource,
    reportingPeriodEnd: input.reportingPeriodEnd,
    productionOutputUnits: input.productionOutputUnits,
    productionOutputUnit: input.productionOutputUnit,
    lines,
    gasBreakdown: input.gasBreakdown,
    gasCo2eKg: gasRes.totalCo2eKg,
    totalCo2eKg,
    evidence: input.evidence,
    validationResult,
    anomalyResult: { flagged: false, highestSeverity: null, flags: [], checkedAt: now },
    dataQualityScore: dq.totalScore,
    dataQualityBreakdown: dq,
    submittedAt: now,
    updatedAt: now,
  };

  const batchSubs = db.submissions.filter((s) => s.batchId === batch.id);
  newSub.anomalyResult = detectAnomalies({
    submission: newSub,
    component,
    parentComponent,
    product,
    batchSubmissions: batchSubs,
    historicalSubmissions: db.submissions,
    benchmarks: db.benchmarks,
    thresholds: db.thresholds,
  });

  let ledgerEvents = [...db.ledgerEvents];
  let notifications = [...db.notifications];

  if (!input.isDraft) {
    const evtType = isCorrection ? 'Corrected' : 'Submitted';
    const ledgerEvent = await createLedgerEvent(ledgerEvents, {
      batchId: batch.id,
      componentId: component.id,
      supplierId: newSub.supplierOrgId,
      eventType: evtType,
      payload: {
        submissionId: newSub.id,
        revision: newSub.revision,
        totalCo2eKg: newSub.totalCo2eKg,
        dataSource: newSub.dataSource,
        correctionReason: newSub.correctionReason ?? null,
        anomalySeverity: newSub.anomalyResult.highestSeverity,
        lines: newSub.lines.map((l) => ({
          fieldKey: l.fieldKey,
          activityValue: l.activityValue,
          unit: l.unit,
          factorId: l.factorId,
          factorVersion: l.factorVersion,
          co2eKg: l.co2eKg,
        })),
      },
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now,
    });
    ledgerEvents = [...ledgerEvents, ledgerEvent];

    const orgName =
      db.organizations.find((o) => o.id === newSub.supplierOrgId)?.name ?? actor.name;
    notifications = [
      createWorkflowNotification({
        targetRole: 'manufacturer',
        title: isCorrection
          ? `Correction Submitted · ${component.name}`
          : `New Submission · ${component.name}`,
        message: `${orgName} submitted rev ${revision} (${newSub.totalCo2eKg.toFixed(1)} kg CO2e)${
          newSub.anomalyResult.flagged
            ? ` · ${newSub.anomalyResult.highestSeverity} anomaly flagged`
            : ''
        }.`,
        severity:
          newSub.anomalyResult.highestSeverity === 'Critical'
            ? 'critical'
            : newSub.anomalyResult.flagged
              ? 'warning'
              : 'info',
        linkView: 'review',
      }),
      ...notifications,
    ];
  }

  const nextDb: CapAndTraceDatabase = {
    ...db,
    submissions: [...db.submissions, newSub],
    ledgerEvents,
    notifications,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: input.isDraft
          ? 'SUBMISSION_DRAFT_SAVED'
          : isCorrection
            ? 'SUBMISSION_CORRECTED'
            : 'SUBMISSION_SUBMITTED',
        entityType: 'Submission',
        entityId: newSub.id,
        summary: `${isCorrection ? 'Submitted correction rev ' + revision : 'Submitted'} for "${component.name}" (${totalCo2eKg.toFixed(2)} kg CO2e).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb, submission: newSub };
}

// ============================================================================
// Approval & Review Workflow (/api/v1/approvals)
// ============================================================================

export async function transitionSubmissionStatus(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    submissionId: string;
    nextStatus: SubmissionStatus;
    comment: string;
  }
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const sub = db.submissions.find((s) => s.id === input.submissionId);
  if (!sub) return { db, error: 'Submission not found.' };

  const check = canTransitionStatus(sub.status, input.nextStatus);
  if (!check.allowed) {
    return { db, error: check.reason };
  }

  const now = new Date().toISOString();
  const updatedSub: Submission = {
    ...sub,
    status: input.nextStatus,
    reviewerComment: input.comment || sub.reviewerComment,
    updatedAt: now,
    approvedAt: input.nextStatus === 'Approved' ? now : sub.approvedAt,
    lockedAt: input.nextStatus === 'Locked' ? now : sub.lockedAt,
  };

  let ledgerEvents = [...db.ledgerEvents];
  const ledgerType = mapStatusToLedgerEventType(input.nextStatus, false);
  if (ledgerType) {
    const evt = await createLedgerEvent(ledgerEvents, {
      batchId: sub.batchId,
      componentId: sub.componentId,
      supplierId: sub.supplierOrgId,
      eventType: ledgerType,
      payload: {
        submissionId: sub.id,
        revision: sub.revision,
        totalCo2eKg: sub.totalCo2eKg,
        comment: input.comment,
      },
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now,
    });
    ledgerEvents = [...ledgerEvents, evt];
  }

  const approvalAction =
    input.nextStatus === 'Approved'
      ? 'Approved'
      : input.nextStatus === 'Rejected'
        ? 'Rejected'
        : input.nextStatus === 'Locked'
          ? 'Locked'
          : input.nextStatus === 'Needs Correction'
            ? 'CorrectionRequested'
            : null;

  const approvals = approvalAction
    ? [
        createApprovalRecord({
          submission: updatedSub,
          action: approvalAction,
          actorUserId: actor.id,
          comment: input.comment,
        }),
        ...db.approvals,
      ]
    : db.approvals;

  const comp = db.components.find((c) => c.id === sub.componentId);
  const notifications = [...db.notifications];
  if (
    input.nextStatus === 'Needs Correction' ||
    input.nextStatus === 'Approved' ||
    input.nextStatus === 'Rejected' ||
    input.nextStatus === 'Locked'
  ) {
    notifications.unshift(
      createWorkflowNotification({
        targetRole: 'supplier',
        targetOrgId: sub.supplierOrgId,
        title: `${input.nextStatus} · ${comp?.name ?? sub.componentId}`,
        message: input.comment || `Submission status updated to ${input.nextStatus}.`,
        severity:
          input.nextStatus === 'Approved' || input.nextStatus === 'Locked'
            ? 'success'
            : input.nextStatus === 'Rejected'
              ? 'critical'
              : 'warning',
        linkView: 'supplier',
      })
    );
  }

  const nextDb: CapAndTraceDatabase = {
    ...db,
    submissions: db.submissions.map((s) => (s.id === sub.id ? updatedSub : s)),
    ledgerEvents,
    approvals,
    notifications,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: `SUBMISSION_${input.nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
        entityType: 'Submission',
        entityId: sub.id,
        summary: `Changed "${comp?.name ?? sub.componentId}" rev ${sub.revision} from ${sub.status} to ${input.nextStatus}.`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb };
}

export function requestEvidenceForAnomalyFlag(
  db: CapAndTraceDatabase,
  actor: User,
  submissionId: string,
  flagId: string,
  note: string
): CapAndTraceDatabase {
  const sub = db.submissions.find((s) => s.id === submissionId);
  if (!sub) return db;

  const updatedFlags = sub.anomalyResult.flags.map((f) =>
    f.id === flagId ? { ...f, evidenceRequested: true, evidenceRequestComment: note } : f
  );

  const comp = db.components.find((c) => c.id === sub.componentId);
  const nextDb: CapAndTraceDatabase = {
    ...db,
    submissions: db.submissions.map((s) =>
      s.id === submissionId
        ? {
            ...s,
            anomalyResult: { ...s.anomalyResult, flags: updatedFlags },
          }
        : s
    ),
    notifications: [
      createWorkflowNotification({
        targetRole: 'supplier',
        targetOrgId: sub.supplierOrgId,
        title: `Evidence Requested · ${comp?.name ?? sub.componentId}`,
        message: note || 'Please upload supporting utility bills, mill certificates, or metered records for review.',
        severity: 'warning',
        linkView: 'supplier',
      }),
      ...db.notifications,
    ],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'EVIDENCE_REQUESTED',
        entityType: 'Submission',
        entityId: submissionId,
        summary: `Requested supporting evidence on "${comp?.name ?? sub.componentId}" (${flagId}).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return nextDb;
}

// ============================================================================
// Scenarios, Admin Governance & Tamper Demo (/api/v1/scenarios, /api/v1/admin)
// ============================================================================

export function saveScenarioToDb(
  db: CapAndTraceDatabase,
  actor: User,
  scenario: Scenario
): CapAndTraceDatabase {
  const nextDb: CapAndTraceDatabase = {
    ...db,
    scenarios: [scenario, ...db.scenarios],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'SCENARIO_SAVED',
        entityType: 'Scenario',
        entityId: scenario.id,
        summary: `Saved scenario "${scenario.name}" (-${scenario.reductionPct.toFixed(1)}% CO2e).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function addOrUpdateEmissionFactor(
  db: CapAndTraceDatabase,
  actor: User,
  factor: Omit<EmissionFactor, 'id'>,
  deprecateOldId?: string
): CapAndTraceDatabase {
  const newFactor: EmissionFactor = {
    ...factor,
    id: `ef-${Date.now()}`,
  };
  const emissionFactors = db.emissionFactors.map((f) =>
    deprecateOldId && f.id === deprecateOldId
      ? { ...f, deprecated: true, supersededById: newFactor.id }
      : f
  );
  emissionFactors.push(newFactor);

  const nextDb: CapAndTraceDatabase = {
    ...db,
    emissionFactors,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'FACTOR_VERSION_CREATED',
        entityType: 'EmissionFactor',
        entityId: newFactor.id,
        summary: `Published emission factor ${newFactor.name} ${newFactor.version} (${newFactor.kgCo2ePerUnit} kg CO2e/${newFactor.unit}).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function toggleFactorDeprecated(
  db: CapAndTraceDatabase,
  actor: User,
  factorId: string
): CapAndTraceDatabase {
  const target = db.emissionFactors.find((f) => f.id === factorId);
  const nextDb: CapAndTraceDatabase = {
    ...db,
    emissionFactors: db.emissionFactors.map((f) =>
      f.id === factorId ? { ...f, deprecated: !f.deprecated } : f
    ),
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'FACTOR_STATUS_TOGGLED',
        entityType: 'EmissionFactor',
        entityId: factorId,
        summary: `${target?.deprecated ? 'Reactivated' : 'Deprecated'} emission factor "${target?.name ?? factorId}" (${target?.version ?? ''}).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function updateAdminThresholds(
  db: CapAndTraceDatabase,
  actor: User,
  thresholds: AdminThresholds
): CapAndTraceDatabase {
  const nextDb: CapAndTraceDatabase = {
    ...db,
    thresholds,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'THRESHOLDS_UPDATED',
        entityType: 'AdminThresholds',
        entityId: 'global',
        summary: `Updated validation & anomaly thresholds (Critical below: ${thresholds.criticalBelowBenchmarkPct}%, High-impact evidence: ${thresholds.highImpactEvidenceKg} kg).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function updateIndustryTemplate(
  db: CapAndTraceDatabase,
  actor: User,
  updatedTemplate: IndustryTemplate
): CapAndTraceDatabase {
  const nextDb: CapAndTraceDatabase = {
    ...db,
    industryTemplates: db.industryTemplates.map((t) =>
      t.id === updatedTemplate.id ? updatedTemplate : t
    ),
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'TEMPLATE_UPDATED',
        entityType: 'IndustryTemplate',
        entityId: updatedTemplate.id,
        summary: `Updated "${updatedTemplate.industry}" template (${updatedTemplate.stages.length} stages).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function addOrganizationAndUser(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    orgName: string;
    orgType: Organization['type'];
    region: string;
    contactEmail: string;
    userName: string;
    userEmail: string;
    userTitle: string;
  }
): CapAndTraceDatabase {
  const orgId = `org-${Date.now()}`;
  const org: Organization = {
    id: orgId,
    name: input.orgName.trim(),
    type: input.orgType,
    region: input.region.trim(),
    contactEmail: input.contactEmail.trim(),
  };
  const newUser: User = {
    id: `usr-${Date.now()}`,
    name: input.userName.trim(),
    email: input.userEmail.trim(),
    role: input.orgType,
    organizationId: orgId,
    title: input.userTitle.trim(),
  };

  const nextDb: CapAndTraceDatabase = {
    ...db,
    organizations: [...db.organizations, org],
    users: [...db.users, newUser],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'ORG_USER_CREATED',
        entityType: 'Organization',
        entityId: orgId,
        summary: `Onboarded ${org.type} organization "${org.name}" with user ${newUser.name}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function markAllNotificationsRead(
  db: CapAndTraceDatabase,
  user: User
): CapAndTraceDatabase {
  const nextDb: CapAndTraceDatabase = {
    ...db,
    notifications: db.notifications.map((n) => {
      const matchesRole = n.targetRole === 'all' || n.targetRole === user.role;
      const matchesOrg = !n.targetOrgId || n.targetOrgId === user.organizationId;
      return matchesRole && matchesOrg ? { ...n, read: true } : n;
    }),
  };
  saveDatabase(nextDb);
  return nextDb;
}

/**
 * Hidden-in-Admin "Tamper Demo" action:
 * Directly modifies a stored ledger event's payload in localStorage without
 * updating its cryptographic SHA-256 payloadHash or eventHash, allowing the
 * Auditor to run "Verify Integrity" and pinpoint the exact compromised event.
 */
export function tamperLedgerEventForDemo(
  db: CapAndTraceDatabase,
  actor: User,
  targetEventIndex: number = 1
): { db: CapAndTraceDatabase; tamperedEventId: string } {
  const sorted = [...db.ledgerEvents].sort((a, b) => a.sequence - b.sequence);
  const idx = Math.min(Math.max(0, targetEventIndex), sorted.length - 1);
  const target = sorted[idx];
  if (!target) {
    return { db, tamperedEventId: '' };
  }

  const tamperedEvents = db.ledgerEvents.map((e) =>
    e.eventId === target.eventId
      ? {
          ...e,
          payload: {
            ...e.payload,
            totalCo2eKg: 1.0,
            tamperNote: 'UNRECORDED_DIRECT_STORAGE_EDIT',
          },
        }
      : e
  );

  const nextDb: CapAndTraceDatabase = {
    ...db,
    ledgerEvents: tamperedEvents,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'TAMPER_DEMO_TRIGGERED',
        entityType: 'LedgerEvent',
        entityId: target.eventId,
        summary: `Simulated direct storage tamper on event #${target.sequence} (${target.eventId}) for Auditor verification test.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, tamperedEventId: target.eventId };
}
