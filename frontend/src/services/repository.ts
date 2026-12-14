import {
  buildSeedDatabase,
  SEED_INCOMING_DELIVERIES,
  SEED_OUTGOING_DELIVERIES,
  SEED_PRODUCT_INVENTORY,
  SEED_RAW_MATERIAL_PROCUREMENTS,
} from '../../../database/seeds/seed';
import {
  FACTORY_ADDITIONAL_EMISSION_FACTORS,
  SEED_FACTORIES,
  SEED_FACTORY_ANOMALIES,
  SEED_FACTORY_CALCULATIONS,
  SEED_FACTORY_MACHINES,
  SEED_FACTORY_PRODUCTION_RECORDS,
  SEED_GENERATED_REPORTS,
  SEED_PRODUCTION_DEPARTMENTS,
  SEED_PRODUCTION_STAGES,
  SEED_SENSOR_DEVICES,
  SEED_SENSOR_READINGS,
  SEED_UTILITY_BILLS,
} from '../../../database/seeds/factorySeed';
import { detectAnomalies } from './anomalyEngine';
import { evaluateBillAnomalies, evaluateSensorBatchAnomalies } from './factoryAnomalyEngine';
import {
  computeFactoryEmissionCalculation,
  mapSensorTypeToBillCategory,
  normalizeEnergyQuantity,
  selectFactoryEmissionFactor,
} from './factoryCalculationEngine';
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
  ExtractedBillData,
  FactoryAnomalyRecord,
  FactoryAnomalyStatus,
  FactoryBillCategory,
  FactoryEmissionCalculation,
  FactoryFacility,
  FactoryMachine,
  FactoryProductionRecord,
  GasBreakdown,
  GeneratedFactoryReport,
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
  ProductionDepartment,
  ProductionStageConfig,
  RawMaterialProcurement,
  Scenario,
  SensorDevice,
  SensorReadingRecord,
  SensorType,
  Submission,
  SubmissionStatus,
  User,
  UtilityBillRecord,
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
        if (!Array.isArray(parsed.factories)) {
          parsed.factories = SEED_FACTORIES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.productionDepartments)) {
          parsed.productionDepartments = SEED_PRODUCTION_DEPARTMENTS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.productionStages)) {
          parsed.productionStages = SEED_PRODUCTION_STAGES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.factoryMachines)) {
          parsed.factoryMachines = SEED_FACTORY_MACHINES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.utilityBills)) {
          parsed.utilityBills = SEED_UTILITY_BILLS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.sensorDevices)) {
          parsed.sensorDevices = SEED_SENSOR_DEVICES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.sensorReadings)) {
          parsed.sensorReadings = SEED_SENSOR_READINGS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.factoryCalculations)) {
          parsed.factoryCalculations = SEED_FACTORY_CALCULATIONS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.factoryProductionRecords)) {
          parsed.factoryProductionRecords = SEED_FACTORY_PRODUCTION_RECORDS;
          needsSave = true;
        }
        if (!Array.isArray(parsed.factoryAnomalies)) {
          parsed.factoryAnomalies = SEED_FACTORY_ANOMALIES;
          needsSave = true;
        }
        if (!Array.isArray(parsed.generatedReports)) {
          parsed.generatedReports = SEED_GENERATED_REPORTS;
          needsSave = true;
        }
        for (const extraFactor of FACTORY_ADDITIONAL_EMISSION_FACTORS) {
          if (!parsed.emissionFactors.some((f) => f.id === extraFactor.id)) {
            parsed.emissionFactors.push(extraFactor);
            needsSave = true;
          }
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

        // Backfill missing organization profile metadata from seed for upgraded localStorage sessions
        const seedOrgMap = new Map(seed.organizations.map((o) => [o.id, o]));
        parsed.organizations = parsed.organizations.map((org) => {
          const seedOrg = seedOrgMap.get(org.id);
          if (!seedOrg) return org;
          const missingFields =
            org.contactNumber === undefined ||
            org.registeredAddress === undefined ||
            org.accountStatus === undefined ||
            org.createdAt === undefined;
          if (!missingFields) return org;
          needsSave = true;
          return {
            ...seedOrg,
            ...org,
            contactNumber: org.contactNumber ?? seedOrg.contactNumber,
            website: org.website ?? seedOrg.website,
            description: org.description ?? seedOrg.description,
            registeredAddress: org.registeredAddress ?? seedOrg.registeredAddress,
            city: org.city ?? seedOrg.city,
            state: org.state ?? seedOrg.state,
            country: org.country ?? seedOrg.country,
            postalCode: org.postalCode ?? seedOrg.postalCode,
            businessLocation: org.businessLocation ?? seedOrg.businessLocation,
            accountStatus: org.accountStatus ?? seedOrg.accountStatus,
            verificationStatus: org.verificationStatus ?? seedOrg.verificationStatus,
            createdAt: org.createdAt ?? seedOrg.createdAt,
            updatedAt: org.updatedAt ?? seedOrg.updatedAt,
          };
        });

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
    orgId?: string;
    userId?: string;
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

  const nowIso = new Date().toISOString();
  const orgId = input.orgId || `org-biz-${Date.now()}`;
  const usrId = input.userId || `usr-biz-${Date.now()}`;
  const salt = `ct-${usrId}-${Math.random().toString(36).slice(2, 8)}`;
  const passwordHash = await hashCredentialWithSalt(salt, input.password);
  const regionText = input.region.trim() || 'India / Global';

  const organization: Organization = {
    id: orgId,
    name: input.businessName.trim(),
    type: input.businessType,
    region: regionText,
    industryFocus: input.industryFocus,
    contactEmail: email,
    registrationCode: input.registrationCode?.trim() || `REG-${Date.now().toString().slice(-6)}`,
    contactNumber: '',
    website: '',
    description: `${input.businessName.trim()} registered on CapAndTrace for ${input.industryFocus} Scope 3 carbon and supply chain traceability.`,
    registeredAddress: '',
    city: '',
    state: '',
    country: regionText,
    postalCode: '',
    businessLocation: regionText,
    accountStatus: 'Active',
    verificationStatus: 'Pending Review',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const user: User = {
    id: usrId,
    name: input.userName.trim(),
    email,
    role: input.businessType,
    organizationId: orgId,
    title: input.title?.trim() || 'Supply Chain & ESG Lead',
    passwordHash,
    createdAt: nowIso,
    lastLoginAt: nowIso,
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

export function syncAuthenticatedOrgAndLogin(
  db: CapAndTraceDatabase,
  user: User,
  serverOrg?: Organization,
  lastLoginAt?: string
): CapAndTraceDatabase {
  const nextUsers = db.users.map((u) =>
    u.id === user.id ? { ...u, lastLoginAt: lastLoginAt ?? u.lastLoginAt ?? new Date().toISOString() } : u
  );
  const nextOrgs = serverOrg
    ? db.organizations.some((o) => o.id === serverOrg.id)
      ? db.organizations.map((o) => (o.id === serverOrg.id ? { ...o, ...serverOrg } : o))
      : [...db.organizations, serverOrg]
    : db.organizations;

  const nextDb: CapAndTraceDatabase = {
    ...db,
    users: nextUsers,
    organizations: nextOrgs,
  };
  saveDatabase(nextDb);
  return nextDb;
}

export function applyOrganizationProfileUpdate(
  db: CapAndTraceDatabase,
  actor: User,
  updatedOrg: Organization
): CapAndTraceDatabase {
  // Enforce strict own-organization scoping even in client repository
  if (updatedOrg.id !== actor.organizationId) {
    return db;
  }
  const nextDb: CapAndTraceDatabase = {
    ...db,
    organizations: db.organizations.map((o) => (o.id === actor.organizationId ? updatedOrg : o)),
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'BUSINESS_PROFILE_UPDATED',
        entityType: 'Organization',
        entityId: actor.organizationId,
        summary: `Updated business profile details for "${updatedOrg.name}".`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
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

// ============================================================================
// Factory Carbon Monitoring, Utility Bills, Sensors, Anomalies & Reports
// ============================================================================

export function getVisibleFactoriesForUser(
  db: CapAndTraceDatabase,
  user: User
): FactoryFacility[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.factories;
  if (user.role === 'public') return [];
  return db.factories.filter((f) => f.ownerOrgId === user.organizationId);
}

export function getVisibleDepartmentsForUser(
  db: CapAndTraceDatabase,
  user: User
): ProductionDepartment[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.productionDepartments;
  if (user.role === 'public') return [];
  return db.productionDepartments.filter((d) => d.ownerOrgId === user.organizationId);
}

export function getVisibleStagesForUser(
  db: CapAndTraceDatabase,
  user: User
): ProductionStageConfig[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.productionStages;
  if (user.role === 'public') return [];
  return db.productionStages.filter((s) => s.ownerOrgId === user.organizationId);
}

export function getVisibleMachinesForUser(
  db: CapAndTraceDatabase,
  user: User
): FactoryMachine[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.factoryMachines;
  if (user.role === 'public') return [];
  return db.factoryMachines.filter((m) => m.ownerOrgId === user.organizationId);
}

export function getVisibleUtilityBillsForUser(
  db: CapAndTraceDatabase,
  user: User
): UtilityBillRecord[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.utilityBills;
  if (user.role === 'public') return [];
  return db.utilityBills.filter((b) => b.ownerOrgId === user.organizationId);
}

export function getVisibleSensorDevicesForUser(
  db: CapAndTraceDatabase,
  user: User
): SensorDevice[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.sensorDevices;
  if (user.role === 'public') return [];
  return db.sensorDevices.filter((s) => s.ownerOrgId === user.organizationId);
}

export function getVisibleSensorReadingsForUser(
  db: CapAndTraceDatabase,
  user: User
): SensorReadingRecord[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.sensorReadings;
  if (user.role === 'public') return [];
  return db.sensorReadings.filter((r) => r.ownerOrgId === user.organizationId);
}

export function getVisibleFactoryCalculationsForUser(
  db: CapAndTraceDatabase,
  user: User
): FactoryEmissionCalculation[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.factoryCalculations;
  if (user.role === 'public') return [];
  return db.factoryCalculations.filter((c) => c.ownerOrgId === user.organizationId);
}

export function getVisibleProductionRecordsForUser(
  db: CapAndTraceDatabase,
  user: User
): FactoryProductionRecord[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.factoryProductionRecords;
  if (user.role === 'public') return [];
  return db.factoryProductionRecords.filter((p) => p.ownerOrgId === user.organizationId);
}

export function getVisibleFactoryAnomaliesForUser(
  db: CapAndTraceDatabase,
  user: User
): FactoryAnomalyRecord[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.factoryAnomalies;
  if (user.role === 'public') return [];
  return db.factoryAnomalies.filter((a) => a.ownerOrgId === user.organizationId);
}

export function getVisibleGeneratedReportsForUser(
  db: CapAndTraceDatabase,
  user: User
): GeneratedFactoryReport[] {
  if (user.role === 'auditor' || user.role === 'admin') return db.generatedReports;
  if (user.role === 'public') return [];
  return db.generatedReports.filter((r) => r.ownerOrgId === user.organizationId);
}

export function createFactoryFacility(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    name: string;
    code: string;
    location: string;
    region: string;
    gridFactorId: string;
    industry: Product['industry'];
    operatingHoursPerDay: number;
  }
): { db: CapAndTraceDatabase; factory: FactoryFacility; stages: ProductionStageConfig[]; department: ProductionDepartment } {
  const facId = `fac-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const factory: FactoryFacility = {
    id: facId,
    ownerOrgId: actor.organizationId,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    location: input.location.trim(),
    region: input.region.trim() || 'India',
    gridFactorId: input.gridFactorId || 'ef-elec-in-v1',
    industry: input.industry,
    operatingHoursPerDay: Math.max(1, input.operatingHoursPerDay || 16),
    createdAt: new Date().toISOString(),
  };

  const department: ProductionDepartment = {
    id: `dept-${Date.now()}-main`,
    ownerOrgId: actor.organizationId,
    factoryId: facId,
    name: 'Main Production Operations',
    code: 'DEPT-MAIN',
    managerName: actor.name,
  };

  const stdNames = [
    'Raw Material Processing',
    'Manufacturing',
    'Machining',
    'Assembly',
    'Heating / Cooling',
    'Packaging',
    'Testing',
    'Warehouse / Storage',
    'Other',
  ];
  const stages: ProductionStageConfig[] = stdNames.map((sName, idx) => ({
    id: `stage-${Date.now()}-${idx + 1}`,
    ownerOrgId: actor.organizationId,
    factoryId: facId,
    name: sName,
    sequenceOrder: idx + 1,
    isCustom: false,
    description: `Standard factory production stage: ${sName}`,
  }));

  const nextDb: CapAndTraceDatabase = {
    ...db,
    factories: [...db.factories, factory],
    productionDepartments: [...db.productionDepartments, department],
    productionStages: [...db.productionStages, ...stages],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'FACTORY_CREATED',
        entityType: 'FactoryFacility',
        entityId: facId,
        summary: `Created factory facility "${factory.name}" (${factory.code}) with 9 standard stages.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, factory, stages, department };
}

export function createProductionDepartment(
  db: CapAndTraceDatabase,
  actor: User,
  input: { factoryId: string; name: string; code: string; managerName: string }
): { db: CapAndTraceDatabase; department: ProductionDepartment } {
  const department: ProductionDepartment = {
    id: `dept-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    factoryId: input.factoryId,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    managerName: input.managerName.trim() || actor.name,
  };
  const nextDb: CapAndTraceDatabase = {
    ...db,
    productionDepartments: [...db.productionDepartments, department],
  };
  saveDatabase(nextDb);
  return { db: nextDb, department };
}

export function createCustomProductionStage(
  db: CapAndTraceDatabase,
  actor: User,
  input: { factoryId: string; name: string; description: string; targetCo2ePerUnit?: number }
): { db: CapAndTraceDatabase; stage: ProductionStageConfig } {
  const existingForFac = db.productionStages.filter((s) => s.factoryId === input.factoryId);
  const stage: ProductionStageConfig = {
    id: `stage-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    factoryId: input.factoryId,
    name: input.name.trim(),
    sequenceOrder: existingForFac.length + 1,
    isCustom: true,
    description: input.description.trim() || 'Custom factory production stage',
    targetCo2ePerUnit: input.targetCo2ePerUnit,
  };
  const nextDb: CapAndTraceDatabase = {
    ...db,
    productionStages: [...db.productionStages, stage],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'CUSTOM_STAGE_CREATED',
        entityType: 'ProductionStageConfig',
        entityId: stage.id,
        summary: `Added custom production stage "${stage.name}".`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb, stage };
}

export function createFactoryMachine(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    factoryId: string;
    departmentId: string;
    stageId: string;
    name: string;
    code: string;
    machineType: string;
    ratedPowerKw: number;
    fuelType: FactoryBillCategory;
    baselineKwhPerHour: number;
    baselineFuelPerHour: number;
  }
): { db: CapAndTraceDatabase; machine: FactoryMachine } {
  const machine: FactoryMachine = {
    id: `mach-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    factoryId: input.factoryId,
    departmentId: input.departmentId,
    stageId: input.stageId,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    machineType: input.machineType.trim() || 'Industrial Equipment',
    ratedPowerKw: input.ratedPowerKw,
    fuelType: input.fuelType,
    baselineKwhPerHour: input.baselineKwhPerHour,
    baselineFuelPerHour: input.baselineFuelPerHour,
    status: 'Operational',
  };
  const nextDb: CapAndTraceDatabase = {
    ...db,
    factoryMachines: [...db.factoryMachines, machine],
  };
  saveDatabase(nextDb);
  return { db: nextDb, machine };
}

export function checkBillDuplicateCandidate(
  db: CapAndTraceDatabase,
  ownerOrgId: string,
  candidate: {
    fileSha256: string;
    billNumber: string;
    providerName: string;
    factoryId: string;
    stageId: string;
    billCategory: FactoryBillCategory;
    billingPeriodStart: string;
    billingPeriodEnd: string;
  }
): { duplicateOf?: UtilityBillRecord; reason?: string } {
  const orgBills = db.utilityBills.filter((b) => b.ownerOrgId === ownerOrgId);
  const byHash = orgBills.find((b) => b.fileSha256 === candidate.fileSha256);
  if (byHash) {
    return {
      duplicateOf: byHash,
      reason: `Exact file hash (SHA-256) matches previously uploaded bill "${byHash.fileName}" (${byHash.billNumber || byHash.id}).`,
    };
  }
  if (candidate.billNumber.trim()) {
    const byNum = orgBills.find(
      (b) =>
        b.billNumber.trim().toLowerCase() === candidate.billNumber.trim().toLowerCase() &&
        b.providerName.trim().toLowerCase() === candidate.providerName.trim().toLowerCase()
    );
    if (byNum) {
      return {
        duplicateOf: byNum,
        reason: `Bill number "${candidate.billNumber}" from ${candidate.providerName} already exists in the ledger (${byNum.billingPeriodStart}–${byNum.billingPeriodEnd}).`,
      };
    }
  }
  const byWindow = orgBills.find(
    (b) =>
      b.factoryId === candidate.factoryId &&
      b.stageId === candidate.stageId &&
      b.billCategory === candidate.billCategory &&
      candidate.billingPeriodStart <= b.billingPeriodEnd &&
      candidate.billingPeriodEnd >= b.billingPeriodStart
  );
  if (byWindow) {
    return {
      duplicateOf: byWindow,
      reason: `Overlaps existing ${byWindow.billCategory} bill "${byWindow.billNumber || byWindow.fileName}" (${byWindow.billingPeriodStart}–${byWindow.billingPeriodEnd}) for the same factory & production stage.`,
    };
  }
  return {};
}

export async function saveVerifiedUtilityBill(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    factoryId: string;
    departmentId: string;
    stageId: string;
    machineId?: string;
    productId?: string;
    billCategory: FactoryBillCategory;
    providerName: string;
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    fileSha256: string;
    extractionMethod: UtilityBillRecord['extractionMethod'];
    extractionConfidence: number;
    extractedData: ExtractedBillData;
    verifiedData: ExtractedBillData;
    overrideFactorId?: string;
    confirmDuplicate?: boolean;
    duplicateOfBillId?: string;
    duplicateWarning?: string;
  }
): Promise<{
  db: CapAndTraceDatabase;
  bill: UtilityBillRecord;
  calculation: FactoryEmissionCalculation;
  anomalies: FactoryAnomalyRecord[];
}> {
  const now = new Date().toISOString();
  const billId = `bill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const calcId = `fcalc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const factory = db.factories.find((f) => f.id === input.factoryId);
  const stage = db.productionStages.find((s) => s.id === input.stageId);
  const factor = selectFactoryEmissionFactor(
    db.emissionFactors,
    input.billCategory,
    input.verifiedData.consumptionUnit,
    factory,
    input.overrideFactorId
  );

  const wasEdited =
    input.extractedData.totalConsumption !== input.verifiedData.totalConsumption ||
    input.extractedData.consumptionUnit !== input.verifiedData.consumptionUnit ||
    input.extractedData.billNumber !== input.verifiedData.billNumber;

  const bill: UtilityBillRecord = {
    id: billId,
    ownerOrgId: actor.organizationId,
    factoryId: input.factoryId,
    departmentId: input.departmentId,
    stageId: input.stageId,
    machineId: input.machineId || undefined,
    billCategory: input.billCategory,
    providerName: input.providerName.trim() || input.verifiedData.providerName.trim() || 'Utility Provider',
    billNumber: input.verifiedData.billNumber.trim() || `BILL-${Date.now().toString().slice(-6)}`,
    billingDate: input.verifiedData.billingDate || input.verifiedData.billingPeriodEnd || now.slice(0, 10),
    billingPeriodStart: input.verifiedData.billingPeriodStart || input.verifiedData.billingDate || now.slice(0, 10),
    billingPeriodEnd: input.verifiedData.billingPeriodEnd || input.verifiedData.billingDate || now.slice(0, 10),
    fileName: input.fileName,
    fileType: input.fileType,
    fileSizeBytes: input.fileSizeBytes,
    fileSha256: input.fileSha256,
    extractionMethod: input.extractionMethod,
    extractionConfidence: input.extractionConfidence,
    extractedData: input.extractedData,
    verifiedData: input.verifiedData,
    duplicateWarning: input.duplicateWarning,
    duplicateOfBillId: input.duplicateOfBillId,
    isDuplicateConfirmed: input.confirmDuplicate,
    verificationStatus: input.confirmDuplicate ? 'Duplicate Flagged' : wasEdited ? 'Corrected' : 'Verified',
    measurementType: 'Verified Measurement',
    emissionCalculationId: calcId,
    uploadedByUserId: actor.id,
    uploadedAt: now,
  };

  const calculationDraft = computeFactoryEmissionCalculation({
    id: calcId,
    ownerOrgId: actor.organizationId,
    sourceType: 'Bill',
    sourceRecordId: billId,
    sourceReference: bill.billNumber,
    factoryId: input.factoryId,
    departmentId: input.departmentId,
    stageId: input.stageId,
    machineId: input.machineId || undefined,
    productId: input.productId || undefined,
    billingOrReadingDate: bill.billingDate,
    periodStart: bill.billingPeriodStart,
    periodEnd: bill.billingPeriodEnd,
    energyCategory: input.billCategory,
    rawQuantity: input.verifiedData.totalConsumption,
    rawUnit: input.verifiedData.consumptionUnit,
    factor,
    measurementQuality: 'Verified Measurement',
    ledgerEventId: '',
    existingCalculations: db.factoryCalculations,
  });

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: input.factoryId,
    componentId: billId,
    supplierId: actor.organizationId,
    eventType: 'BillEmissionRecorded',
    payload: {
      billId,
      billNumber: bill.billNumber,
      providerName: bill.providerName,
      category: bill.billCategory,
      scope: calculationDraft.scope,
      rawConsumption: calculationDraft.activityQuantity,
      rawUnit: calculationDraft.activityUnit,
      normalizedQuantity: calculationDraft.normalizedQuantity,
      normalizedUnit: calculationDraft.normalizedUnit,
      factorId: factor.id,
      factorVersion: factor.version,
      co2eKg: calculationDraft.co2eKg,
      fileSha256: bill.fileSha256,
      duplicateOverride: Boolean(input.confirmDuplicate),
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const calculation: FactoryEmissionCalculation = {
    ...calculationDraft,
    ledgerEventId: ledgerEvent.eventId,
  };

  const detectedAnomalies = evaluateBillAnomalies({
    bill,
    calculation,
    existingBills: db.utilityBills,
    existingCalculations: db.factoryCalculations,
    sensorReadings: db.sensorReadings,
    machines: db.factoryMachines,
    productionRecords: db.factoryProductionRecords,
    stageName: stage?.name ?? input.stageId,
  });

  const notifications = [...db.notifications];
  if (detectedAnomalies.length > 0) {
    notifications.unshift(
      createWorkflowNotification({
        targetRole: 'manufacturer',
        targetOrgId: actor.organizationId,
        title: `${detectedAnomalies.length} Anomaly Flagged · ${bill.billNumber}`,
        message: detectedAnomalies[0].explanation,
        severity: detectedAnomalies.some((a) => a.severity === 'Critical' || a.severity === 'High')
          ? 'critical'
          : 'warning',
        linkView: 'factory-anomalies',
      })
    );
  }

  const nextDb: CapAndTraceDatabase = {
    ...db,
    utilityBills: [bill, ...db.utilityBills],
    factoryCalculations: [calculation, ...db.factoryCalculations],
    factoryAnomalies: [...detectedAnomalies, ...db.factoryAnomalies],
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    notifications,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'UTILITY_BILL_VERIFIED',
        entityType: 'UtilityBillRecord',
        entityId: billId,
        summary: `Verified ${bill.billCategory} bill ${bill.billNumber} (${calculation.normalizedQuantity} ${calculation.normalizedUnit} → ${calculation.co2eKg.toFixed(2)} kg CO2e, ${calculation.scope}).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return { db: nextDb, bill, calculation, anomalies: detectedAnomalies };
}

export async function reverseAndCorrectFactoryCalculation(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    calculationId: string;
    correctedQuantity: number;
    correctedUnit: string;
    reason: string;
    overrideFactorId?: string;
  }
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const original = db.factoryCalculations.find((c) => c.id === input.calculationId);
  if (!original) return { db, error: 'Calculation record not found.' };
  if (original.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
    return { db, error: 'Access denied.' };
  }
  if (original.isReversal || original.reversedCalculationId) {
    return { db, error: 'This calculation has already been reversed.' };
  }

  const now = new Date().toISOString();
  const factory = db.factories.find((f) => f.id === original.factoryId);
  const factor = selectFactoryEmissionFactor(
    db.emissionFactors,
    original.energyCategory,
    input.correctedUnit,
    factory,
    input.overrideFactorId ?? original.factorId
  );

  const reversalId = `fcalc-rev-${Date.now()}`;
  const replacementId = `fcalc-corr-${Date.now() + 1}`;

  const ledgerEvent = await createLedgerEvent(db.ledgerEvents, {
    batchId: original.factoryId,
    componentId: original.sourceRecordId,
    supplierId: actor.organizationId,
    eventType: 'EmissionCorrectionReversed',
    payload: {
      reversedCalculationId: original.id,
      replacementCalculationId: replacementId,
      previousCo2eKg: original.co2eKg,
      correctedQuantity: input.correctedQuantity,
      correctedUnit: input.correctedUnit,
      reason: input.reason,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const reversalEntry: FactoryEmissionCalculation = {
    ...original,
    id: reversalId,
    co2eKg: -original.co2eKg,
    co2eTonnes: -original.co2eTonnes,
    activityQuantity: -original.activityQuantity,
    normalizedQuantity: -original.normalizedQuantity,
    isReversal: true,
    reversedCalculationId: original.id,
    calculationBreakdown: `REVERSAL of ${original.id}: ${input.reason}`,
    ledgerEventId: ledgerEvent.eventId,
    createdAt: now,
  };

  const replacementEntry = computeFactoryEmissionCalculation({
    id: replacementId,
    ownerOrgId: original.ownerOrgId,
    sourceType: original.sourceType,
    sourceRecordId: original.sourceRecordId,
    sourceReference: `${original.sourceReference} (Corrected)`,
    factoryId: original.factoryId,
    departmentId: original.departmentId,
    stageId: original.stageId,
    machineId: original.machineId,
    productId: original.productId,
    billingOrReadingDate: original.billingOrReadingDate,
    periodStart: original.periodStart,
    periodEnd: original.periodEnd,
    energyCategory: original.energyCategory,
    rawQuantity: input.correctedQuantity,
    rawUnit: input.correctedUnit,
    factor,
    measurementQuality: 'Verified Measurement',
    ledgerEventId: ledgerEvent.eventId,
  });

  const nextBills = db.utilityBills.map((b) =>
    b.emissionCalculationId === original.id
      ? {
          ...b,
          verificationStatus: 'Corrected' as const,
          emissionCalculationId: replacementId,
          verifiedData: {
            ...b.verifiedData,
            totalConsumption: input.correctedQuantity,
            consumptionUnit: input.correctedUnit,
          },
        }
      : b
  );

  const nextCalcs = [
    replacementEntry,
    reversalEntry,
    ...db.factoryCalculations.map((c) =>
      c.id === original.id ? { ...c, reversedCalculationId: reversalId } : c
    ),
  ];

  const nextDb: CapAndTraceDatabase = {
    ...db,
    utilityBills: nextBills,
    factoryCalculations: nextCalcs,
    ledgerEvents: [...db.ledgerEvents, ledgerEvent],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'EMISSION_CALCULATION_REVERSED',
        entityType: 'FactoryEmissionCalculation',
        entityId: original.id,
        summary: `Reversed ${original.sourceReference} (${original.co2eKg.toFixed(2)} kg) and recorded corrected calculation (${replacementEntry.co2eKg.toFixed(2)} kg): ${input.reason}`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb };
}

export async function importSensorReadingsBatch(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    factoryId: string;
    departmentId: string;
    stageId: string;
    machineId?: string;
    sensorId?: string;
    newSensorName?: string;
    newSensorCode?: string;
    sensorType: SensorType;
    dataOrigin: 'Historical / Imported' | 'IoT Webhook';
    readings: Array<{ timestamp: string; value: number; unit: string }>;
  }
): Promise<{
  db: CapAndTraceDatabase;
  importedCount: number;
  skippedDuplicateCount: number;
  anomalies: FactoryAnomalyRecord[];
  calculation?: FactoryEmissionCalculation;
}> {
  const now = new Date().toISOString();
  const importBatchId = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  let sensorDevices = [...db.sensorDevices];
  let device = input.sensorId ? sensorDevices.find((d) => d.id === input.sensorId) : undefined;
  if (!device) {
    const code = (input.newSensorCode || `SENS-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
    device = sensorDevices.find((d) => d.ownerOrgId === actor.organizationId && d.sensorCode === code);
    if (!device) {
      device = {
        id: `sens-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ownerOrgId: actor.organizationId,
        factoryId: input.factoryId,
        departmentId: input.departmentId,
        stageId: input.stageId,
        machineId: input.machineId || undefined,
        sensorCode: code,
        name: input.newSensorName?.trim() || `${input.sensorType} (${code})`,
        sensorType: input.sensorType,
        defaultUnit: input.readings[0]?.unit || 'kWh',
        protocol: input.dataOrigin === 'IoT Webhook' ? 'REST Webhook Ready' : 'CSV/XLSX Import',
        connectivityStatus: input.dataOrigin === 'IoT Webhook' ? 'Connected (REST/MQTT)' : 'Historical / Imported',
        lastReadingAt: now,
        expectedIntervalMinutes: 60,
      };
      sensorDevices = [device, ...sensorDevices];
    }
  }

  const category = mapSensorTypeToBillCategory(device.sensorType);
  const existingHashes = new Set(
    db.sensorReadings.filter((r) => r.ownerOrgId === actor.organizationId).map((r) => r.readingHash)
  );

  const candidateRecords: SensorReadingRecord[] = [];
  let skippedDuplicateCount = 0;

  for (let i = 0; i < input.readings.length; i += 1) {
    const row = input.readings[i];
    const norm = normalizeEnergyQuantity(row.value, row.unit, category);
    const hash = await sha256Hex(`${device.sensorCode}|${row.timestamp}|${row.value}|${row.unit}`);
    if (existingHashes.has(hash)) {
      skippedDuplicateCount += 1;
      continue;
    }
    existingHashes.add(hash);
    candidateRecords.push({
      id: `sread-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      ownerOrgId: actor.organizationId,
      sensorId: device.id,
      factoryId: input.factoryId,
      departmentId: input.departmentId,
      stageId: input.stageId,
      machineId: input.machineId || device.machineId,
      timestamp: row.timestamp,
      sensorType: device.sensorType,
      rawValue: row.value,
      rawUnit: row.unit,
      normalizedValue: norm.normalizedQuantity,
      normalizedUnit: norm.normalizedUnit,
      dataOrigin: input.dataOrigin,
      qualityFlag: 'Valid',
      readingHash: hash,
      importBatchId,
      createdAt: now,
    });
  }

  const stage = db.productionStages.find((s) => s.id === input.stageId);
  const machine = db.factoryMachines.find((m) => m.id === (input.machineId || device.machineId));
  const { flaggedReadings, anomalies } = evaluateSensorBatchAnomalies({
    ownerOrgId: actor.organizationId,
    device,
    readings: candidateRecords,
    historicalReadings: db.sensorReadings,
    machine,
    productionRecords: db.factoryProductionRecords,
    stageName: stage?.name ?? input.stageId,
  });

  const validForEmissions = flaggedReadings.filter(
    (r) => r.qualityFlag !== 'Invalid Negative' && r.normalizedValue >= 0
  );
  const totalNormalizedQty = validForEmissions.reduce((s, r) => s + r.normalizedValue, 0);

  let calculation: FactoryEmissionCalculation | undefined;
  let ledgerEvents = [...db.ledgerEvents];
  let factoryCalculations = [...db.factoryCalculations];

  if (validForEmissions.length > 0 && totalNormalizedQty > 0) {
    const sortedDates = validForEmissions.map((r) => r.timestamp.slice(0, 10)).sort();
    const periodStart = sortedDates[0];
    const periodEnd = sortedDates[sortedDates.length - 1];
    const factory = db.factories.find((f) => f.id === input.factoryId);
    const factor = selectFactoryEmissionFactor(
      db.emissionFactors,
      category,
      validForEmissions[0].normalizedUnit,
      factory
    );
    const calcId = `fcalc-sens-${Date.now()}`;
    const draftCalc = computeFactoryEmissionCalculation({
      id: calcId,
      ownerOrgId: actor.organizationId,
      sourceType: 'Sensor',
      sourceRecordId: importBatchId,
      sourceReference: `${device.sensorCode} (${validForEmissions.length} readings)`,
      factoryId: input.factoryId,
      departmentId: input.departmentId,
      stageId: input.stageId,
      machineId: input.machineId || device.machineId,
      billingOrReadingDate: periodEnd,
      periodStart,
      periodEnd,
      energyCategory: category,
      rawQuantity: Number(totalNormalizedQty.toFixed(4)),
      rawUnit: validForEmissions[0].normalizedUnit,
      factor,
      measurementQuality: 'Verified Measurement',
      ledgerEventId: '',
      existingCalculations: db.factoryCalculations,
    });

    const evt = await createLedgerEvent(ledgerEvents, {
      batchId: input.factoryId,
      componentId: device.id,
      supplierId: actor.organizationId,
      eventType: 'SensorEmissionRecorded',
      payload: {
        importBatchId,
        sensorCode: device.sensorCode,
        readingCount: validForEmissions.length,
        skippedDuplicates: skippedDuplicateCount,
        category,
        scope: draftCalc.scope,
        normalizedQuantity: draftCalc.normalizedQuantity,
        normalizedUnit: draftCalc.normalizedUnit,
        co2eKg: draftCalc.co2eKg,
        doubleCountExcluded: Boolean(draftCalc.doubleCountExcluded),
      },
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now,
    });
    ledgerEvents = [...ledgerEvents, evt];
    calculation = { ...draftCalc, ledgerEventId: evt.eventId };
    factoryCalculations = [calculation, ...factoryCalculations];
    flaggedReadings.forEach((r) => {
      if (r.qualityFlag !== 'Invalid Negative') r.emissionCalculationId = calcId;
    });
  }

  const latestTs = flaggedReadings.length > 0
    ? flaggedReadings.map((r) => r.timestamp).sort().slice(-1)[0]
    : device.lastReadingAt;

  sensorDevices = sensorDevices.map((d) =>
    d.id === device!.id
      ? {
          ...d,
          lastReadingAt: latestTs,
          connectivityStatus:
            input.dataOrigin === 'IoT Webhook' ? 'Connected (REST/MQTT)' : d.connectivityStatus,
        }
      : d
  );

  const nextDb: CapAndTraceDatabase = {
    ...db,
    sensorDevices,
    sensorReadings: [...flaggedReadings, ...db.sensorReadings],
    factoryCalculations,
    factoryAnomalies: [...anomalies, ...db.factoryAnomalies],
    ledgerEvents,
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'SENSOR_BATCH_IMPORTED',
        entityType: 'SensorDevice',
        entityId: device.id,
        summary: `Imported ${flaggedReadings.length} readings for ${device.sensorCode} (${skippedDuplicateCount} duplicates skipped, ${anomalies.length} anomalies flagged).`,
      }),
      ...db.auditLogs,
    ],
  };

  saveDatabase(nextDb);
  return {
    db: nextDb,
    importedCount: flaggedReadings.length,
    skippedDuplicateCount,
    anomalies,
    calculation,
  };
}

export function recordFactoryProductionLog(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    factoryId: string;
    departmentId: string;
    stageId: string;
    machineId?: string;
    productId?: string;
    recordDate: string;
    quantityProduced: number;
    unit: string;
    operatingHours: number;
    seasonalFactor: FactoryProductionRecord['seasonalFactor'];
    notes?: string;
  }
): { db: CapAndTraceDatabase; record: FactoryProductionRecord } {
  const record: FactoryProductionRecord = {
    id: `fprod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ownerOrgId: actor.organizationId,
    factoryId: input.factoryId,
    departmentId: input.departmentId,
    stageId: input.stageId,
    machineId: input.machineId || undefined,
    productId: input.productId || undefined,
    recordDate: input.recordDate,
    periodStart: input.recordDate,
    periodEnd: input.recordDate,
    quantityProduced: input.quantityProduced,
    unit: input.unit.trim() || 'unit',
    operatingHours: input.operatingHours,
    seasonalFactor: input.seasonalFactor,
    notes: input.notes?.trim() || undefined,
  };
  const nextDb: CapAndTraceDatabase = {
    ...db,
    factoryProductionRecords: [record, ...db.factoryProductionRecords],
  };
  saveDatabase(nextDb);
  return { db: nextDb, record };
}

export async function updateFactoryAnomalyStatus(
  db: CapAndTraceDatabase,
  actor: User,
  input: {
    anomalyId: string;
    status: FactoryAnomalyStatus;
    assignedTo?: string;
    resolutionNotes?: string;
  }
): Promise<{ db: CapAndTraceDatabase; error?: string }> {
  const existing = db.factoryAnomalies.find((a) => a.id === input.anomalyId);
  if (!existing) return { db, error: 'Anomaly record not found.' };
  if (existing.ownerOrgId !== actor.organizationId && actor.role !== 'admin') {
    return { db, error: 'Access denied.' };
  }

  const now = new Date().toISOString();
  const updated: FactoryAnomalyRecord = {
    ...existing,
    status: input.status,
    assignedTo: input.assignedTo !== undefined ? input.assignedTo : existing.assignedTo,
    resolutionNotes: input.resolutionNotes !== undefined ? input.resolutionNotes : existing.resolutionNotes,
    acknowledgedAt:
      input.status === 'Investigating' && !existing.acknowledgedAt ? now : existing.acknowledgedAt,
    resolvedAt:
      input.status === 'Resolved' || input.status === 'Dismissed' ? now : existing.resolvedAt,
  };

  const evt = await createLedgerEvent(db.ledgerEvents, {
    batchId: existing.factoryId,
    componentId: existing.id,
    supplierId: actor.organizationId,
    eventType: 'AnomalyStatusUpdated',
    payload: {
      anomalyId: existing.id,
      category: existing.category,
      previousStatus: existing.status,
      newStatus: input.status,
      assignedTo: updated.assignedTo ?? null,
      resolutionNotes: updated.resolutionNotes ?? null,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: now,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    factoryAnomalies: db.factoryAnomalies.map((a) => (a.id === existing.id ? updated : a)),
    ledgerEvents: [...db.ledgerEvents, evt],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'FACTORY_ANOMALY_UPDATED',
        entityType: 'FactoryAnomalyRecord',
        entityId: existing.id,
        summary: `Updated anomaly "${existing.sourceLabel}" status from ${existing.status} to ${input.status}.`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return { db: nextDb };
}

export async function saveGeneratedFactoryReport(
  db: CapAndTraceDatabase,
  actor: User,
  report: GeneratedFactoryReport
): Promise<CapAndTraceDatabase> {
  const evt = await createLedgerEvent(db.ledgerEvents, {
    batchId: report.factoryId || actor.organizationId,
    componentId: report.id,
    supplierId: actor.organizationId,
    eventType: 'EmissionReportGenerated',
    payload: {
      reportId: report.id,
      title: report.title,
      reportScope: report.reportScope,
      emissionScopeFilter: report.emissionScopeFilter,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      format: report.format,
      totalCo2eKg: report.totalCo2eKg,
    },
    actorId: actor.id,
    actorName: actor.name,
    createdAt: report.generatedAt,
  });

  const nextDb: CapAndTraceDatabase = {
    ...db,
    generatedReports: [report, ...db.generatedReports],
    ledgerEvents: [...db.ledgerEvents, evt],
    auditLogs: [
      createWorkflowAuditLog({
        actor,
        action: 'EMISSION_REPORT_GENERATED',
        entityType: 'GeneratedFactoryReport',
        entityId: report.id,
        summary: `Generated ${report.format} emission report ${report.id} (${report.totalCo2eKg.toFixed(1)} kg CO2e).`,
      }),
      ...db.auditLogs,
    ],
  };
  saveDatabase(nextDb);
  return nextDb;
}


