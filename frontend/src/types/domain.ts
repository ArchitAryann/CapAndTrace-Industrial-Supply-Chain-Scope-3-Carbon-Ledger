export type Role = 'manufacturer' | 'supplier' | 'auditor' | 'admin' | 'public';

export type IndustryType =
  | 'Mining'
  | 'Automotive'
  | 'Electronics'
  | 'Textiles'
  | 'Food & Agriculture'
  | 'Construction'
  | 'Chemicals';

export type SubmissionStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Needs Correction'
  | 'Approved'
  | 'Rejected'
  | 'Locked';

export type DataSourceType =
  | 'Measured primary data'
  | 'Estimated secondary'
  | 'Utility bill or invoice'
  | 'IoT-meter';

export type AnomalySeverity = 'Info' | 'Warning' | 'Critical';

export type LedgerEventType =
  | 'Submitted'
  | 'Corrected'
  | 'Approved'
  | 'Rejected'
  | 'Locked'
  | 'CorrectionRequested'
  | 'MaterialProcured'
  | 'MaterialImported'
  | 'IncomingDelivered'
  | 'ProductionRecorded'
  | 'InventoryUpdated'
  | 'OutgoingDispatched'
  | 'DeliveryStatusUpdated';

export interface Organization {
  id: string;
  name: string;
  type: 'manufacturer' | 'supplier' | 'auditor';
  region: string;
  industryFocus?: IndustryType;
  contactEmail: string;
  registrationCode?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string;
  title: string;
  passwordHash?: string;
  demoPasscodeHint?: string;
}

export interface TemplateField {
  key: string;
  label: string;
  unit: string;
  factorCategory: string;
  defaultFactorId: string;
  required: boolean;
  helperText?: string;
}

export interface IndustryStageTemplate {
  stageName: string;
  description: string;
  fields: TemplateField[];
}

export interface IndustryTemplate {
  id: string;
  industry: IndustryType;
  version: string;
  stages: IndustryStageTemplate[];
  applicableFactorCategories: string[];
}

export interface EmissionFactor {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  kgCo2ePerUnit: number;
  region: string;
  source: string;
  version: string;
  validFrom: string;
  deprecated?: boolean;
  supersededById?: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  industry: IndustryType;
  massKg: number;
  unit: string;
  manufacturerOrgId: string;
  description: string;
  createdAt: string;
}

export interface Batch {
  id: string;
  batchCode: string;
  productId: string;
  quantityUnits: number;
  traceabilityToken: string;
  productionDate: string;
  status: 'Active' | 'Completed' | 'Verified';
  createdAt: string;
}

export interface Component {
  id: string;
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

export interface BomEdge {
  id: string;
  productId: string;
  batchId: string;
  parentComponentId: string;
  childComponentId: string;
  quantityPerParent: number;
}

export interface GasBreakdown {
  co2Kg: number;
  ch4Kg: number;
  n2oKg: number;
  refrigerantKg: number;
  refrigerantType?: string;
}

export interface SubmissionLine {
  id: string;
  fieldKey: string;
  label: string;
  activityValue: number;
  unit: string;
  factorId: string;
  factorCode: string;
  factorName: string;
  factorVersion: string;
  factorKgCo2ePerUnit: number;
  co2eKg: number;
  calculationTrace: string;
}

export interface EvidenceFile {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  simulatedSha256: string;
  uploadedAt: string;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  field?: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errorCount: number;
  warningCount: number;
  issues: ValidationIssue[];
  checkedAt: string;
}

export interface AnomalyFlag {
  id: string;
  ruleCode: string;
  title: string;
  severity: AnomalySeverity;
  explanation: string;
  metricObserved: string;
  benchmarkContext: string;
  evidenceRequested?: boolean;
  evidenceRequestComment?: string;
}

export interface AnomalyResult {
  flagged: boolean;
  highestSeverity: AnomalySeverity | null;
  flags: AnomalyFlag[];
  checkedAt: string;
}

export interface DataQualityBreakdown {
  totalScore: number;
  sourceScore: number;
  sourceMax: number;
  evidenceScore: number;
  evidenceMax: number;
  recencyScore: number;
  recencyMax: number;
  validationScore: number;
  validationMax: number;
  rationale: string;
}

export interface Submission {
  id: string;
  batchId: string;
  componentId: string;
  supplierOrgId: string;
  submittedByUserId: string;
  stage: string;
  revision: number;
  parentSubmissionId?: string | null;
  correctionReason?: string;
  status: SubmissionStatus;
  dataSource: DataSourceType;
  reportingPeriodEnd: string;
  productionOutputUnits: number;
  productionOutputUnit: string;
  lines: SubmissionLine[];
  gasBreakdown?: GasBreakdown;
  gasCo2eKg: number;
  totalCo2eKg: number;
  evidence: EvidenceFile[];
  validationResult: ValidationResult;
  anomalyResult: AnomalyResult;
  dataQualityScore: number;
  dataQualityBreakdown: DataQualityBreakdown;
  reviewerComment?: string;
  submittedAt: string;
  updatedAt: string;
  approvedAt?: string;
  lockedAt?: string;
}

export interface LedgerEvent {
  eventId: string;
  sequence: number;
  batchId: string;
  componentId: string;
  supplierId: string;
  eventType: LedgerEventType;
  payload: Record<string, unknown>;
  payloadHash: string;
  previousEventHash: string;
  eventHash: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export interface LedgerEventVerification {
  eventId: string;
  sequence: number;
  valid: boolean;
  payloadHashValid: boolean;
  previousLinkValid: boolean;
  eventHashValid: boolean;
  expectedPayloadHash: string;
  actualPayloadHash: string;
  expectedEventHash: string;
  actualEventHash: string;
  failureReason?: string;
}

export interface LedgerVerificationResult {
  isValid: boolean;
  totalEvents: number;
  validCount: number;
  brokenCount: number;
  firstBrokenEventId: string | null;
  details: LedgerEventVerification[];
  verifiedAt: string;
}

export interface Approval {
  id: string;
  submissionId: string;
  batchId: string;
  componentId: string;
  action: 'Approved' | 'Rejected' | 'CorrectionRequested' | 'Locked';
  actorUserId: string;
  comment: string;
  createdAt: string;
}

export interface ScenarioAdjustment {
  id: string;
  componentId: string;
  componentName: string;
  adjustmentType:
    | 'switch_factor'
    | 'switch_transport'
    | 'reduce_waste'
    | 'switch_supplier';
  description: string;
  targetLineFieldKey?: string;
  newFactorId?: string;
  reductionPct?: number;
  newSupplierOrgId?: string;
}

export interface Scenario {
  id: string;
  name: string;
  batchId: string;
  productId: string;
  createdByUserId: string;
  createdAt: string;
  notes: string;
  adjustments: ScenarioAdjustment[];
  baselineTotalCo2eKg: number;
  simulatedTotalCo2eKg: number;
  baselineIntensity: number;
  simulatedIntensity: number;
  reductionPct: number;
}

export interface BenchmarkRule {
  id: string;
  industry: IndustryType;
  stage: string;
  materialKeyword?: string;
  minKgCo2ePerKgComponent: number;
  typicalKgCo2ePerKgComponent: number;
  maxKgCo2ePerKgComponent: number;
  unitLabel: string;
}

export interface AdminThresholds {
  infoDeviationPct: number;
  warningBelowBenchmarkPct: number;
  criticalBelowBenchmarkPct: number;
  highPeerDeviationPct: number;
  spikeVsHistoryPct: number;
  highImpactEvidenceKg: number;
  maxUnrealisticLineCo2eKg: number;
  minElectricityPerOutputKwh: number;
  dieselExpectedPerTkmL: number;
}

export interface AppNotification {
  id: string;
  targetRole: Role | 'all';
  targetOrgId?: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  read: boolean;
  createdAt: string;
  linkView?: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface RollupNode {
  component: Component;
  supplierName: string;
  latestSubmission: Submission | null;
  status: SubmissionStatus | 'Pending';
  ownCo2eKg: number;
  childrenCo2eKg: number;
  totalCo2eKg: number;
  contributionPct: number;
  hasData: boolean;
  children: RollupNode[];
}

export interface BatchRollupResult {
  batch: Batch;
  product: Product;
  tree: RollupNode[];
  totalCo2eKg: number;
  intensityKgCo2ePerKg: number;
  assignedNodesCount: number;
  reportedNodesCount: number;
  approvedNodesCount: number;
  completenessPct: number;
  averageDataQualityScore: number;
  openAnomaliesCount: number;
  criticalAnomaliesCount: number;
  pendingReviewsCount: number;
  byStage: Array<{ stage: string; co2eKg: number; pct: number }>;
  bySupplier: Array<{
    supplierOrgId: string;
    supplierName: string;
    co2eKg: number;
    pct: number;
    avgQualityScore: number;
    anomalyCount: number;
    submissionCount: number;
    approvedCount: number;
  }>;
  hotspots: Array<{
    label: string;
    category: string;
    co2eKg: number;
    pct: number;
  }>;
}

export type InventoryStatus =
  | 'In Production'
  | 'Quality Check'
  | 'Ready for Dispatch'
  | 'Dispatched'
  | 'Depleted';

export interface ProductInventoryRecord {
  id: string;
  ownerOrgId: string;
  productId: string;
  batchId?: string;
  productCode: string;
  productName: string;
  category: IndustryType;
  quantityProduced: number;
  availableStock: number;
  unit: string;
  productionDate: string;
  warehouseLocation: string;
  status: InventoryStatus;
  updatedAt: string;
}

export type ProcurementStatus = 'Ordered' | 'In Customs / Transit' | 'Received' | 'Allocated to BOM';

export interface RawMaterialProcurement {
  id: string;
  ownerOrgId: string;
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
  status: ProcurementStatus;
  createdAt: string;
}

export type IncomingDeliveryStatus = 'In Transit' | 'Delivered' | 'Delayed';

export interface IncomingDelivery {
  id: string;
  ownerOrgId: string;
  procurementId?: string;
  supplierOrgId: string;
  supplierName: string;
  itemName: string;
  itemCategory: 'Raw Material' | 'Sub-Assembly' | 'Packaging';
  quantityReceived: number;
  unit: string;
  origin: string;
  destination: string;
  deliveryDate: string;
  transportMode: 'Heavy Road Freight' | 'Electric Rail Freight' | 'Ocean + Road Container' | 'Cold-Chain Reefer';
  carrierName: string;
  trackingRef: string;
  distanceKm: number;
  estimatedTransportCo2eKg: number;
  status: IncomingDeliveryStatus;
  createdAt: string;
}

export type OutgoingDeliveryStatus = 'Pending' | 'In Transit' | 'Delivered';

export interface OutgoingDelivery {
  id: string;
  ownerOrgId: string;
  productId: string;
  batchId?: string;
  inventoryId?: string;
  productName: string;
  quantity: number;
  unit: string;
  customerOrgId?: string;
  customerName: string;
  customerRegion: string;
  deliveryDestination: string;
  dispatchDate: string;
  transportMode: 'Heavy Road Freight' | 'Electric Rail Freight' | 'Ocean + Road Container' | 'Cold-Chain Reefer';
  carrierName: string;
  trackingRef: string;
  distanceKm: number;
  estimatedTransportCo2eKg: number;
  status: OutgoingDeliveryStatus;
  createdAt: string;
}

export interface BusinessCarbonAnalytics {
  organizationId: string;
  organizationName: string;
  totalEmissionsKg: number;
  scope1Kg: number;
  scope2Kg: number;
  scope3Kg: number;
  transportTotalKg: number;
  inboundLogisticsKg: number;
  outboundLogisticsKg: number;
  bomTransportKg: number;
  productFootprints: Array<{
    productId: string;
    productName: string;
    sku: string;
    industry: IndustryType;
    batchCount: number;
    totalCo2eKg: number;
    avgIntensityKgPerKg: number;
    scope1Kg: number;
    scope2Kg: number;
    scope3Kg: number;
  }>;
  supplierEmissions: Array<{
    supplierOrgId: string;
    supplierName: string;
    totalCo2eKg: number;
    pct: number;
    avgQualityScore: number;
    submissionCount: number;
  }>;
  transportBreakdown: Array<{
    source: string;
    mode: string;
    direction: 'BOM Inbound' | 'Incoming Delivery' | 'Outgoing Dispatch';
    co2eKg: number;
    distanceOrTkm: string;
  }>;
  historicalTrends: Array<{
    period: string;
    scope1Kg: number;
    scope2Kg: number;
    scope3Kg: number;
    transportKg: number;
    totalKg: number;
  }>;
}

export interface CapAndTraceDatabase {
  organizations: Organization[];
  users: User[];
  industryTemplates: IndustryTemplate[];
  emissionFactors: EmissionFactor[];
  products: Product[];
  batches: Batch[];
  components: Component[];
  bomEdges: BomEdge[];
  submissions: Submission[];
  ledgerEvents: LedgerEvent[];
  approvals: Approval[];
  scenarios: Scenario[];
  benchmarks: BenchmarkRule[];
  thresholds: AdminThresholds;
  notifications: AppNotification[];
  auditLogs: AuditLog[];
  productInventory: ProductInventoryRecord[];
  rawMaterialProcurements: RawMaterialProcurement[];
  incomingDeliveries: IncomingDelivery[];
  outgoingDeliveries: OutgoingDelivery[];
}
