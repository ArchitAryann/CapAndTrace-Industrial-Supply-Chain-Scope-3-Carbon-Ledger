import {
  buildSeedDatabase,
  SEED_INCOMING_DELIVERIES,
  SEED_OUTGOING_DELIVERIES,
  SEED_PRODUCT_INVENTORY,
  SEED_RAW_MATERIAL_PROCUREMENTS,
} from '../../../database/seeds/seed';
import { detectAnomalies } from './anomalyEngine';
import {
  calculateDataQualityScore,
  calculateSubmissionLines,
  convertGasesToCo2e,
  round2,
  type ActivityLineInput,
} from './calculationEngine';
import { bootstrapSeedLedgerHashes, createLedgerEvent, sha256Hex } from './ledgerService';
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
  IncomingDelivery,
  IncomingDeliveryStatus,
  IndustryTemplate,
  InventoryStatus,
  LedgerEvent,
  Organization,
  OutgoingDelivery,
  OutgoingDeliveryStatus,
  Product,
  ProductInventoryRecord,
  RawMaterialProcurement,
  Scenario,
  Submission,
  SubmissionStatus,
  User,
} from '../types/domain';

const STORAGE_KEY = 'capandtrace_db_v1';

async function hashCredentialWithSalt(salt: string, secret: string): Promise<string> {
  const digest = await sha256Hex(`${salt}:${secret}`);
  return `${salt}:${digest}`;
}

async function verifyCredentialHash(storedHash: string | undefined, candidate: string): Promise<boolean> {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedDigest] = storedHash.split(':');
  if (!salt || !expectedDigest) return false;
  const actualDigest = await sha256Hex(`${salt}:${candidate}`);
  if (actualDigest.length !== expectedDigest.length) return false;
  let diff = 0;
  for (let i = 0; i < actualDigest.length; i++) {
    diff |= actualDigest.charCodeAt(i) ^ expectedDigest.charCodeAt(i);
  }
  return diff === 0;
}

async function ensureSeedUserHashes(users: User[]): Promise<User[]> {
  return Promise.all(
    users.map(async (u) => {
      if (u.passwordHash) return u;
      const defaultSecret = u.demoPasscodeHint ?? 'capandtrace2026';
      const salt = `ct-${u.id}`;
      return {
        ...u,
        passwordHash: await hashCredentialWithSalt(salt, defaultSecret),
      };
    })
  );
}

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
        let needsSave = false;
        const seed = buildSeedDatabase();

        if (!Array.isArray(parsed.productInventory)) {
          parsed.productInventory = SEED_PRODUCT_INVENTORY;
          needsSave = true;
        }
        if (!Array.isArray(parsed.rawMaterialProcurements)) {
          parsed.rawMaterialProcurements = SEED_RAW_MATERIAL_PROCUREMENTS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.incomingDeliveries)) {
          parsed.incomingDeliveries = SEED_INCOMING_DELIVERIES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.outgoingDeliveries)) {
          parsed.outgoingDeliveries = SEED_OUTGOING_DELIVERIES;
          needsSave = true;
        }
        // Merge second seeded business if upgrading from v1 localStorage
        if (!parsed.organizations.some((o) => o.id === 'org-mfg-novagrid')) {
          const novaOrg = seed.organizations.find((o) => o.id === 'org-mfg-novagrid');
          const novaUser = seed.users.find((u) => u.id === 'usr-mfg-novagrid');
          const novaProd = seed.products.find((p) => p.id === 'prod-grid-inverter');
          const novaBatch = seed.batches.find((b) => b.id === 'batch-nova-b01');
          const novaComps = seed.components.filter((c) => c.batchId === 'batch-nova-b01');
          const novaSubs = seed.submissions.filter((s) => s.batchId === 'batch-nova-b01');
          if (novaOrg) parsed.organizations.push(novaOrg);
          if (novaUser) parsed.users.push(novaUser);
          if (novaProd) parsed.products.push(novaProd);
          if (novaBatch) parsed.batches.push(novaBatch);
          parsed.components.push(...novaComps);
          parsed.submissions.push(...novaSubs);
          needsSave = true;
        }

        const missingHash = parsed.users.some((u) => !u.passwordHash);
        if (missingHash) {
          const hintById = new Map(seed.users.map((u) => [u.id, u.demoPasscodeHint]));
          parsed.users = await ensureSeedUserHashes(
            parsed.users.map((u) => ({
              ...u,
              demoPasscodeHint: u.demoPasscodeHint ?? hintById.get(u.id),
            }))
          );
          needsSave = true;
        }

        if (needsSave) {
          saveDatabase(parsed);
        }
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
  seed.users = await ensureSeedUserHashes(seed.users);
  seed.ledgerEvents = await bootstrapSeedLedgerHashes(seed.ledgerEvents);
  saveDatabase(seed);
  return seed;
}

export function saveDatabase(db: CapAndTraceDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

// ============================================================================
// Business Authentication & Registration (/api/v1/auth)
// ============================================================================

export async function authenticateBusinessUser(
  db: CapAndTraceDatabase,
  emailInput: string,
  passwordInput: string
): Promise<{ user?: User; organization?: Organization; error?: string }> {
  const normalizedEmail = emailInput.trim().toLowerCase();
  if (!normalizedEmail || !passwordInput) {
    return { error: 'Please enter both business email and password.' };
  }
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user) {
    return { error: 'No registered business account matches that email address.' };
  }
  const valid = await verifyCredentialHash(user.passwordHash, passwordInput);
  if (!valid) {
    return { error: 'Invalid business credentials. Please verify your email and password.' };
  }
  const organization = db.organizations.find((o) => o.id === user.organizationId);
  return { user, organization };
}

export async function registerBusinessAccount(
  db: CapAndTraceDatabase,
  input: {
    businessName: string;
    businessType: Organization['type'];
    industryFocus: Product['industry'];
    region: string;
    registrationCode?: string;
    userName: string;
    email: string;
    password: string;
    title?: string;
  }
): Promise<{ db: CapAndTraceDatabase; user?: User; organization?: Organization; error?: string }> {
  const email = input.email.trim().toLowerCase();
  if (!input.businessName.trim() || !input.userName.trim() || !email || input.password.length < 6) {
    return {
      db,
      error: 'Business name, user name, valid email, and a password of at least 6 characters are required.',
    };
  }
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    return { db, error: 'An account with this business email is already registered.' };
  }

  const orgId = `org-biz-${Date.now()}`;
  const usrId = `usr-biz-${Date.now()}`;
  const salt = `ct-${usrId}-${Math.random().toString(36).slice(2, 8)}`;
  const passwordHash = await hashCredentialWithSalt(salt, input.password);

  const organization: Organization = {
    id: orgId,
    name: input.businessName.trim(),
    type: input.businessType,
    region: input.region.trim() || 'India / Global',
    industryFocus: input.industryFocus,
    contactEmail: email,
    registrationCode: input.registrationCode?.trim() || undefined,
  };

  const user: User = {
    id: usrId,
    name: input.userName.trim(),
    email,
    role: input.businessType,
    organizationId: orgId,
    title: input.title?.trim() || 'Supply Chain & ESG Lead',
    passwordHash,
  };

  const nextDb: CapAndTraceDatabase = {
    ...db,
    organizations: [...db.organizations, organization],
    users: [...db.users, user],
    auditLogs: [
      createWorkflowAuditLog({
        actor: user,
        action: 'BUSINESS_REGISTERED',
        entityType: 'Organization',
        entityId: orgId,
        summary: `Registered new ${organization.type} business "${organization.name}" (${email}).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb, user, organization };
}

// ============================================================================
// Role & Business-Scoped Visibility Enforcement (Service Layer)
// Every business is strictly isolated to its own products, batches, inventory,
// procurements, deliveries, and ledger records.
// ============================================================================

export function getVisibleProductsForUser(
  db: CapAndTraceDatabase,
  user: User
): Product[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.products;
  }
  if (user.role === 'supplier') {
    const productIds = new Set(
      db.components
        .filter((c) => c.assignedSupplierId === user.organizationId)
        .map((c) => c.productId)
    );
    return db.products.filter((p) => productIds.has(p.id) || p.manufacturerOrgId === user.organizationId);
  }
  if (user.role === 'public') return [];
  return db.products.filter((p) => p.manufacturerOrgId === user.organizationId);
}

export function getVisibleBatchesForUser(
  db: CapAndTraceDatabase,
  user: User
): Batch[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.batches;
  }
  const visibleProductIds = new Set(getVisibleProductsForUser(db, user).map((p) => p.id));
  if (user.role === 'supplier') {
    const batchIds = new Set(
      db.components
        .filter((c) => c.assignedSupplierId === user.organizationId)
        .map((c) => c.batchId)
    );
    return db.batches.filter((b) => batchIds.has(b.id) || visibleProductIds.has(b.productId));
  }
  return db.batches.filter((b) => visibleProductIds.has(b.productId));
}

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
  if (user.role === 'manufacturer') {
    const allowedBatches = new Set(getVisibleBatchesForUser(db, user).map((b) => b.id));
    return filtered.filter((c) => allowedBatches.has(c.batchId));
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
  if (user.role === 'manufacturer') {
    const allowedBatches = new Set(getVisibleBatchesForUser(db, user).map((b) => b.id));
    return filtered.filter((s) => allowedBatches.has(s.batchId));
  }
  return filtered;
}

export function getVisibleInventoryForUser(
  db: CapAndTraceDatabase,
  user: User
): ProductInventoryRecord[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.productInventory;
  }
  if (user.role === 'public') return [];
  return db.productInventory.filter((inv) => inv.ownerOrgId === user.organizationId);
}

export function getVisibleProcurementsForUser(
  db: CapAndTraceDatabase,
  user: User
): RawMaterialProcurement[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.rawMaterialProcurements;
  }
  if (user.role === 'supplier') {
    return db.rawMaterialProcurements.filter(
      (p) => p.supplierOrgId === user.organizationId || p.ownerOrgId === user.organizationId
    );
  }
  if (user.role === 'public') return [];
  return db.rawMaterialProcurements.filter((p) => p.ownerOrgId === user.organizationId);
}

export function getVisibleIncomingDeliveriesForUser(
  db: CapAndTraceDatabase,
  user: User
): IncomingDelivery[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.incomingDeliveries;
  }
  if (user.role === 'supplier') {
    return db.incomingDeliveries.filter(
      (d) => d.supplierOrgId === user.organizationId || d.ownerOrgId === user.organizationId
    );
  }
  if (user.role === 'public') return [];
  return db.incomingDeliveries.filter((d) => d.ownerOrgId === user.organizationId);
}

export function getVisibleOutgoingDeliveriesForUser(
  db: CapAndTraceDatabase,
  user: User
): OutgoingDelivery[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.outgoingDeliveries;
  }
  if (user.role === 'supplier') {
    return db.outgoingDeliveries.filter(
      (d) => d.ownerOrgId === user.organizationId || d.customerOrgId === user.organizationId
    );
  }
  if (user.role === 'public') return [];
  return db.outgoingDeliveries.filter((d) => d.ownerOrgId === user.organizationId);
}

export function getVisibleLedgerEventsForUser(
  db: CapAndTraceDatabase,
  user: User
): LedgerEvent[] {
  if (user.role === 'auditor' || user.role === 'admin') {
    return db.ledgerEvents;
  }
  if (user.role === 'public') return [];
  if (user.role === 'supplier') {
    return db.ledgerEvents.filter((e) => e.supplierId === user.organizationId);
  }
  const allowedBatches = new Set(getVisibleBatchesForUser(db, user).map((b) => b.id));
  return db.ledgerEvents.filter(
    (e) => e.supplierId === user.organizationId || allowedBatches.has(e.batchId)
  );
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

// ============================================================================
// Product & Supply Chain Ledger Operations (Appends to SHA-256 Hash Chain)
// ============================================================================

export async function recordProductInventory(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    productId?: string;
    batchId?: string;
    productCode: string;
    productName: string;
    category: Product['industry'];
    quantityProduced: number;
    availableStock: number;
    unit: string;
    productionDate: string;
    warehouseLocation: string;
    status: InventoryStatus;
  }
): Promise<{ db: CapAndTraceDatabase; record: ProductInventoryRecord }> {
  const now = new Date().toISOString();
  const record: ProductInventoryRecord = {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    productId: input.productId || `prod-${Date.now()}`,
    batchId: input.batchId,
    productCode: input.productCode.trim(),
    productName: input.productName.trim(),
    category: input.category,
    quantityProduced: input.quantityProduced,
    availableStock: input.availableStock,
    unit: input.unit.trim() || 'unit',
    productionDate: input.productionDate,
    warehouseLocation: input.warehouseLocation.trim() || 'Main Plant Warehouse',
    status: input.status,
    updatedAt: now,
  };

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: input.batchId || record.productId,
    componentId: record.id,
    supplierId: actor.organizationId,
    eventType: 'ProductionRecorded',
    payload: {
      inventoryId: record.id,
      productCode: record.productCode,
      productName: record.productName,
      category: record.category,
      quantityProduced: record.quantityProduced,
      availableStock: record.availableStock,
      status: record.status,
      warehouseLocation: record.warehouseLocation,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    productInventory: [record, ...db.productInventory],
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'INVENTORY_PRODUCTION_RECORDED',
        entityType: 'ProductInventoryRecord',
        entityId: record.id,
        summary: `Recorded ${record.quantityProduced} ${record.unit} of "${record.productName}" (${record.productCode}) in inventory.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, record };
}

export async function updateInventoryStockOrStatus(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    inventoryId: string;
    availableStock?: number;
    status?: InventoryStatus;
  }
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const existing = db.productInventory.find((i) => i.id === input.inventoryId);
  if (!existing) return { db, error: 'Inventory record not found.' };
  if (existing.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
    return { db, error: 'Access denied: cannot modify another business inventory record.' };
  }

  const now = new Date().toISOString();
  const nextStock = input.availableStock ?? existing.availableStock;
  const nextStatus = input.status ?? existing.status;
  const updated: ProductInventoryRecord = {
    ...existing,
    availableStock: Math.max(0, nextStock),
    status: nextStatus,
    updatedAt: now,
  };

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: existing.batchId || existing.productId,
    componentId: existing.id,
    supplierId: actor.organizationId,
    eventType: 'InventoryUpdated',
    payload: {
      inventoryId: existing.id,
      productName: existing.productName,
      previousStock: existing.availableStock,
      newStock: updated.availableStock,
      previousStatus: existing.status,
      newStatus: updated.status,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    productInventory: db.productInventory.map((i) => (i.id === existing.id ? updated : i)),
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'INVENTORY_UPDATED',
        entityType: 'ProductInventoryRecord',
        entityId: existing.id,
        summary: `Updated inventory "${existing.productName}": stock ${updated.availableStock} ${existing.unit}, status ${updated.status}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb };
}

export async function recordRawMaterialProcurement(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    productId: string;
    bomComponentId?: string;
    materialName: string;
    materialGrade: string;
    quantity: number;
    unit: string;
    supplierOrgId: string;
    supplierName: string;
    originCountry: string;
    originLocation: string;
    isImported: boolean;
    importSourceDetails: string;
    purchaseOrderRef: string;
    purchaseDate: string;
    arrivalDate: string;
    status: RawMaterialProcurement['status'];
  }
): Promise<{ db: CapAndTraceDatabase; procurement: RawMaterialProcurement }> {
  const now = new Date().toISOString();
  const procurement: RawMaterialProcurement = {
    id: `proc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    productId: input.productId,
    bomComponentId: input.bomComponentId || undefined,
    materialName: input.materialName.trim(),
    materialGrade: input.materialGrade.trim() || 'Industrial Standard',
    quantity: input.quantity,
    unit: input.unit.trim() || 'kg',
    supplierOrgId: input.supplierOrgId,
    supplierName: input.supplierName.trim(),
    originCountry: input.originCountry.trim(),
    originLocation: input.originLocation.trim(),
    isImported: input.isImported,
    importSourceDetails: input.importSourceDetails.trim(),
    purchaseOrderRef: input.purchaseOrderRef.trim() || `PO-${Date.now().toString().slice(-5)}`,
    purchaseDate: input.purchaseDate,
    arrivalDate: input.arrivalDate,
    status: input.status,
    createdAt: now,
  };

  const linkedBatch = db.batches.find((b) => b.productId === input.productId);
  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: linkedBatch?.id || input.productId,
    componentId: input.bomComponentId || procurement.id,
    supplierId: actor.organizationId,
    eventType: input.isImported ? 'MaterialImported' : 'MaterialProcured',
    payload: {
      procurementId: procurement.id,
      materialName: procurement.materialName,
      quantity: procurement.quantity,
      unit: procurement.unit,
      supplierName: procurement.supplierName,
      originCountry: procurement.originCountry,
      originLocation: procurement.originLocation,
      isImported: procurement.isImported,
      importSourceDetails: procurement.importSourceDetails,
      purchaseOrderRef: procurement.purchaseOrderRef,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    rawMaterialProcurements: [procurement, ...db.rawMaterialProcurements],
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: input.isImported ? 'RAW_MATERIAL_IMPORTED' : 'RAW_MATERIAL_PROCURED',
        entityType: 'RawMaterialProcurement',
        entityId: procurement.id,
        summary: `Procured ${procurement.quantity} ${procurement.unit} of "${procurement.materialName}" from ${procurement.supplierName} (${procurement.originLocation}, ${procurement.originCountry}).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, procurement };
}

export async function recordIncomingDelivery(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    procurementId?: string;
    supplierOrgId: string;
    supplierName: string;
    itemName: string;
    itemCategory: IncomingDelivery['itemCategory'];
    quantityReceived: number;
    unit: string;
    origin: string;
    destination: string;
    deliveryDate: string;
    transportMode: IncomingDelivery['transportMode'];
    carrierName: string;
    trackingRef: string;
    distanceKm: number;
    status: IncomingDeliveryStatus;
  }
): Promise<{ db: CapAndTraceDatabase; delivery: IncomingDelivery }> {
  const now = new Date().toISOString();
  const modeFactor =
    input.transportMode === 'Electric Rail Freight'
      ? 0.03
      : input.transportMode === 'Ocean + Road Container'
        ? 0.06
        : input.transportMode === 'Cold-Chain Reefer'
          ? 0.14
          : 0.1;
  const approxTonnes =
    input.unit.toLowerCase() === 'tonne'
      ? input.quantityReceived
      : input.unit.toLowerCase() === 'kg'
        ? input.quantityReceived / 1000
        : Math.max(0.5, input.quantityReceived * 0.002);
  const estimatedTransportCo2eKg = round2(approxTonnes * Math.max(1, input.distanceKm) * modeFactor);

  const delivery: IncomingDelivery = {
    id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    procurementId: input.procurementId || undefined,
    supplierOrgId: input.supplierOrgId,
    supplierName: input.supplierName.trim(),
    itemName: input.itemName.trim(),
    itemCategory: input.itemCategory,
    quantityReceived: input.quantityReceived,
    unit: input.unit.trim() || 'kg',
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    deliveryDate: input.deliveryDate,
    transportMode: input.transportMode,
    carrierName: input.carrierName.trim() || 'FastMove Logistics',
    trackingRef: input.trackingRef.trim() || `TRK-IN-${Date.now().toString().slice(-5)}`,
    distanceKm: input.distanceKm,
    estimatedTransportCo2eKg,
    status: input.status,
    createdAt: now,
  };

  const linkedProc = input.procurementId
    ? db.rawMaterialProcurements.find((p) => p.id === input.procurementId)
    : undefined;
  const linkedBatch = linkedProc
    ? db.batches.find((b) => b.productId === linkedProc.productId)
    : undefined;

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: linkedBatch?.id || linkedProc?.productId || 'supply-chain-inbound',
    componentId: linkedProc?.bomComponentId || delivery.id,
    supplierId: actor.organizationId,
    eventType: 'IncomingDelivered',
    payload: {
      deliveryId: delivery.id,
      itemName: delivery.itemName,
      supplierName: delivery.supplierName,
      quantityReceived: delivery.quantityReceived,
      unit: delivery.unit,
      origin: delivery.origin,
      destination: delivery.destination,
      transportMode: delivery.transportMode,
      trackingRef: delivery.trackingRef,
      estimatedTransportCo2eKg: delivery.estimatedTransportCo2eKg,
      status: delivery.status,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextProcurements =
    input.procurementId && input.status === 'Delivered'
      ? db.rawMaterialProcurements.map((p) =>
          p.id === input.procurementId && p.status !== 'Allocated to BOM'
            ? { ...p, status: 'Received' as const }
            : p
        )
      : db.rawMaterialProcurements;

  const nextDb: CapAndTraceDatabase = {
    ...db,
    incomingDeliveries: [delivery, ...db.incomingDeliveries],
    rawMaterialProcurements: nextProcurements,
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'INCOMING_DELIVERY_LOGGED',
        entityType: 'IncomingDelivery',
        entityId: delivery.id,
        summary: `Logged incoming ${delivery.status} delivery of ${delivery.quantityReceived} ${delivery.unit} "${delivery.itemName}" from ${delivery.supplierName}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, delivery };
}

export async function updateIncomingDeliveryStatus(
  db: CapAndTraceDatabase,
  actor: User,
  deliveryId: string,
  status: IncomingDeliveryStatus
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const existing = db.incomingDeliveries.find((d) => d.id === deliveryId);
  if (!existing) return { db, error: 'Incoming delivery not found.' };
  if (existing.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
    return { db, error: 'Access denied.' };
  }

  const now = new Date().toISOString();
  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: 'supply-chain-inbound',
    componentId: existing.id,
    supplierId: actor.organizationId,
    eventType: 'DeliveryStatusUpdated',
    payload: {
      direction: 'Incoming',
      deliveryId: existing.id,
      itemName: existing.itemName,
      trackingRef: existing.trackingRef,
      previousStatus: existing.status,
      newStatus: status,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    incomingDeliveries: db.incomingDeliveries.map((d) =>
      d.id === deliveryId ? { ...d, status } : d
    ),
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'INCOMING_DELIVERY_STATUS_UPDATED',
        entityType: 'IncomingDelivery',
        entityId: deliveryId,
        summary: `Updated incoming delivery ${existing.trackingRef} (${existing.itemName}) to ${status}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb };
}

export async function recordOutgoingDelivery(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    productId: string;
    batchId?: string;
    inventoryId?: string;
    productName: string;
    quantity: number;
    unit: string;
    customerName: string;
    customerRegion: string;
    deliveryDestination: string;
    dispatchDate: string;
    transportMode: OutgoingDelivery['transportMode'];
    carrierName: string;
    trackingRef: string;
    distanceKm: number;
    status: OutgoingDeliveryStatus;
  }
): Promise<{ db: CapAndTraceDatabase; delivery?: OutgoingDelivery; error?: string }> {
  let nextInventory = [...db.productInventory];
  if (input.inventoryId) {
    const inv = nextInventory.find((i) => i.id === input.inventoryId);
    if (inv) {
      if (inv.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
        return { db, error: 'Access denied: inventory belongs to another business.' };
      }
      if (input.quantity > inv.availableStock) {
        return {
          db,
          error: `Dispatch quantity (${input.quantity} ${inv.unit}) exceeds available stock (${inv.availableStock} ${inv.unit}).`,
        };
      }
      const remaining = Math.max(0, inv.availableStock - input.quantity);
      nextInventory = nextInventory.map((i) =>
        i.id === inv.id
          ? {
              ...i,
              availableStock: remaining,
              status: remaining === 0 ? 'Dispatched' : i.status,
              updatedAt: new Date().toISOString(),
            }
          : i
      );
    }
  }

  const now = new Date().toISOString();
  const product = db.products.find((p) => p.id === input.productId);
  const unitMassKg = product?.massKg ?? 10;
  const totalTonnes = (input.quantity * unitMassKg) / 1000;
  const modeFactor =
    input.transportMode === 'Electric Rail Freight'
      ? 0.03
      : input.transportMode === 'Ocean + Road Container'
        ? 0.06
        : input.transportMode === 'Cold-Chain Reefer'
          ? 0.14
          : 0.1;
  const estimatedTransportCo2eKg = round2(Math.max(0.1, totalTonnes) * Math.max(1, input.distanceKm) * modeFactor);

  const delivery: OutgoingDelivery = {
    id: `out-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    productId: input.productId,
    batchId: input.batchId || undefined,
    inventoryId: input.inventoryId || undefined,
    productName: input.productName.trim(),
    quantity: input.quantity,
    unit: input.unit.trim() || 'unit',
    customerName: input.customerName.trim(),
    customerRegion: input.customerRegion.trim(),
    deliveryDestination: input.deliveryDestination.trim(),
    dispatchDate: input.dispatchDate,
    transportMode: input.transportMode,
    carrierName: input.carrierName.trim() || 'FastMove Logistics',
    trackingRef: input.trackingRef.trim() || `TRK-OUT-${Date.now().toString().slice(-5)}`,
    distanceKm: input.distanceKm,
    estimatedTransportCo2eKg,
    status: input.status,
    createdAt: now,
  };

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: input.batchId || input.productId,
    componentId: delivery.id,
    supplierId: actor.organizationId,
    eventType: 'OutgoingDispatched',
    payload: {
      deliveryId: delivery.id,
      productName: delivery.productName,
      quantity: delivery.quantity,
      unit: delivery.unit,
      customerName: delivery.customerName,
      deliveryDestination: delivery.deliveryDestination,
      transportMode: delivery.transportMode,
      trackingRef: delivery.trackingRef,
      estimatedTransportCo2eKg: delivery.estimatedTransportCo2eKg,
      status: delivery.status,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    productInventory: nextInventory,
    outgoingDeliveries: [delivery, ...db.outgoingDeliveries],
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'OUTGOING_DISPATCH_RECORDED',
        entityType: 'OutgoingDelivery',
        entityId: delivery.id,
        summary: `Dispatched ${delivery.quantity} ${delivery.unit} of "${delivery.productName}" to ${delivery.customerName} (${delivery.deliveryDestination}).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, delivery };
}

export async function updateOutgoingDeliveryStatus(
  db: CapAndTraceDatabase,
  actor: User,
  deliveryId: string,
  status: OutgoingDeliveryStatus
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const existing = db.outgoingDeliveries.find((d) => d.id === deliveryId);
  if (!existing) return { db, error: 'Outgoing delivery not found.' };
  if (existing.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
    return { db, error: 'Access denied.' };
  }

  const now = new Date().toISOString();
  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: existing.batchId || existing.productId,
    componentId: existing.id,
    supplierId: actor.organizationId,
    eventType: 'DeliveryStatusUpdated',
    payload: {
      direction: 'Outgoing',
      deliveryId: existing.id,
      productName: existing.productName,
      customerName: existing.customerName,
      trackingRef: existing.trackingRef,
      previousStatus: existing.status,
      newStatus: status,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    outgoingDeliveries: db.outgoingDeliveries.map((d) =>
      d.id === deliveryId ? { ...d, status } : d
    ),
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'OUTGOING_DELIVERY_STATUS_UPDATED',
        entityType: 'OutgoingDelivery',
        entityId: deliveryId,
        summary: `Updated outgoing dispatch ${existing.trackingRef} (${existing.productName}) to ${status}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb };
}

