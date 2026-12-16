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
  | 'DeliveryStatusUpdated'
  | 'BillEmissionRecorded'
  | 'SensorEmissionRecorded'
  | 'EmissionCorrectionReversed'
  | 'AnomalyStatusUpdated'
  | 'EmissionReportGenerated';

export interface Organization {
  id: string;
  name: string;
  type: 'manufacturer' | 'supplier' | 'auditor';
  region: string;
  industryFocus?: IndustryType;
  contactEmail: string;
  registrationCode?: string;
  contactNumber?: string;
  website?: string;
  description?: string;
  logoDataUrl?: string;
  registeredAddress?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  businessLocation?: string;
  accountStatus?: 'Active' | 'Pending Verification' | 'Suspended';
  verificationStatus?: 'Verified' | 'Pending Review' | 'Unverified';
  createdAt?: string;
  updatedAt?: string;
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
  createdAt?: string;
  lastLoginAt?: string;
}

export interface BusinessProfileAccountInfo {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  organizationId: string;
  createdAt: string;
  lastLoginAt: string | null;
  verificationStatus: 'Verified' | 'Pending Review' | 'Unverified';
}

export interface BusinessOperationalStats {
  totalProducts: number;
  totalRawMaterials: number;
  totalSuppliers: number;
  totalIncomingDeliveries: number;
  totalOutgoingDeliveries: number;
  totalCarbonRecords: number;
  totalEmissionsKg: number;
}

export interface BusinessCarbonSummary {
  totalCo2eKg: number;
  scope1Kg: number;
  scope2Kg: number;
  scope3Kg: number;
  carbonRecordsCount: number;
  mostRecentEntryDate: string | null;
  mostRecentEntryLabel: string | null;
}

export interface BusinessProfileResponse {
  organization: Organization;
  account: BusinessProfileAccountInfo;
  operations: BusinessOperationalStats;
  carbonSummary: BusinessCarbonSummary;
}

export interface BusinessProfileUpdateInput {
  name: string;
  contactEmail: string;
  contactNumber?: string;
  website?: string;
  industryFocus?: IndustryType;
  description?: string;
  registeredAddress?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  businessLocation?: string;
  logoDataUrl?: string;
}

export interface AssistantDestination {
  view: string;
  supplyTab?: 'inventory' | 'procurement' | 'incoming' | 'outgoing' | 'ledger';
  label: string;
  section: string;
  breadcrumb?: string;
  routePath?: string;
}

export type AssistantResponseSource =
  | 'local-navigation'
  | 'local-faq'
  | 'local-guidance'
  | 'gemini';

export interface AssistantNavigationResponse {
  intent: string;
  shouldNavigate: boolean;
  needsClarification: boolean;
  reply: string;
  destination: AssistantDestination | null;
  breadcrumbDestination?: AssistantDestination | null;
  pendingDestination?: AssistantDestination | null;
  followUpSuggestions: string[];
  source?: AssistantResponseSource;
  usedGemini?: boolean;
  cached?: boolean;
  confidence?: number;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  navigatedTo?: AssistantDestination | null;
  breadcrumbDestination?: AssistantDestination | null;
  suggestions?: string[];
  source?: AssistantResponseSource;
  isError?: boolean;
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

export type FactoryBillCategory =
  | 'Electricity'
  | 'Diesel'
  | 'Petrol'
  | 'Natural Gas'
  | 'LPG'
  | 'Water'
  | 'Other Fuel';

export type EmissionScope = 'Scope 1' | 'Scope 2' | 'Scope 3';

export type MeasurementQuality = 'Verified Measurement' | 'Estimated';

export type SensorType =
  | 'Electricity Smart Meter'
  | 'Fuel Flow Meter'
  | 'Gas Meter'
  | 'Machine Energy Sensor'
  | 'Temperature Sensor'
  | 'Water Flow Sensor'
  | 'Production Line Sensor';

export type FactoryAnomalyCategory =
  | 'High Energy Consumption'
  | 'Emission Spike'
  | 'Abnormal Fuel Usage'
  | 'Idle Machine Consumption'
  | 'Sensor Anomaly'
  | 'Bill Anomaly';

export type FactoryAnomalySeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type FactoryAnomalyStatus = 'Open' | 'Investigating' | 'Resolved' | 'Dismissed';

export interface FactoryFacility {
  id: string;
  ownerOrgId: string;
  name: string;
  code: string;
  location: string;
  region: string;
  gridFactorId: string;
  industry: IndustryType;
  operatingHoursPerDay: number;
  isDemoData?: boolean;
  createdAt: string;
}

export interface ProductionDepartment {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  name: string;
  code: string;
  managerName: string;
}

export interface ProductionStageConfig {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  name: string;
  sequenceOrder: number;
  isCustom: boolean;
  description: string;
  targetCo2ePerUnit?: number;
}

export interface FactoryMachine {
  id: string;
  ownerOrgId: string;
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
  status: 'Operational' | 'Maintenance' | 'Standby';
}

export interface ExtractedBillData {
  billNumber: string;
  providerName: string;
  billingDate: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  totalConsumption: number;
  consumptionUnit: string;
  totalBillAmount: number;
  currency: string;
  energyCategory: FactoryBillCategory;
  rawNotes?: string;
}

export interface UtilityBillRecord {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  billCategory: FactoryBillCategory;
  providerName: string;
  billNumber: string;
  billingDate: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  fileSha256: string;
  extractionMethod: 'gemini-ocr' | 'tabular-parser' | 'manual-verified';
  extractionConfidence: number;
  extractedData: ExtractedBillData;
  verifiedData: ExtractedBillData;
  duplicateWarning?: string;
  duplicateOfBillId?: string;
  isDuplicateConfirmed?: boolean;
  verificationStatus: 'Verified' | 'Corrected' | 'Duplicate Flagged';
  measurementType: MeasurementQuality;
  emissionCalculationId: string;
  uploadedByUserId: string;
  uploadedAt: string;
  isDemoData?: boolean;
}

export interface SensorDevice {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  sensorCode: string;
  name: string;
  sensorType: SensorType;
  defaultUnit: string;
  protocol: 'CSV/XLSX Import' | 'JSON Batch' | 'REST Webhook Ready' | 'MQTT Topic Ready';
  connectivityStatus: 'Historical / Imported' | 'Connected (REST/MQTT)' | 'No Signal / Gap';
  lastReadingAt: string;
  expectedIntervalMinutes: number;
  isDemoData?: boolean;
}

export type SensorReadingQualityFlag =
  | 'Valid'
  | 'Missing Gap'
  | 'Invalid Negative'
  | 'Spike'
  | 'Duplicate Skipped'
  | 'Stuck Constant'
  | 'Irregular Interval';

export interface SensorReadingRecord {
  id: string;
  ownerOrgId: string;
  sensorId: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  timestamp: string;
  sensorType: SensorType;
  rawValue: number;
  rawUnit: string;
  normalizedValue: number;
  normalizedUnit: string;
  dataOrigin: 'Historical / Imported' | 'IoT Webhook';
  qualityFlag: SensorReadingQualityFlag;
  readingHash: string;
  emissionCalculationId?: string;
  importBatchId: string;
  createdAt: string;
  isDemoData?: boolean;
}

export interface FactoryEmissionCalculation {
  id: string;
  ownerOrgId: string;
  sourceType: 'Bill' | 'Sensor';
  sourceRecordId: string;
  sourceReference: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  productId?: string;
  billingOrReadingDate: string;
  periodStart: string;
  periodEnd: string;
  scope: EmissionScope;
  energyCategory: FactoryBillCategory;
  activityQuantity: number;
  activityUnit: string;
  normalizedQuantity: number;
  normalizedUnit: string;
  factorId: string;
  factorCode: string;
  factorName: string;
  factorVersion: string;
  factorSource: string;
  factorRegion: string;
  factorKgCo2ePerUnit: number;
  co2eKg: number;
  co2eTonnes: number;
  measurementQuality: MeasurementQuality;
  calculationBreakdown: string;
  doubleCountExcluded?: boolean;
  doubleCountNote?: string;
  reversedCalculationId?: string;
  isReversal?: boolean;
  ledgerEventId: string;
  createdAt: string;
  isDemoData?: boolean;
}

export interface FactoryProductionRecord {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  productId?: string;
  recordDate: string;
  periodStart: string;
  periodEnd: string;
  quantityProduced: number;
  unit: string;
  operatingHours: number;
  seasonalFactor: 'Normal' | 'Peak Summer Cooling' | 'Winter Heating';
  notes?: string;
  isDemoData?: boolean;
}

export interface FactoryAnomalyRecord {
  id: string;
  ownerOrgId: string;
  factoryId: string;
  departmentId: string;
  stageId: string;
  machineId?: string;
  sourceType: 'Bill' | 'Sensor' | 'Machine' | 'Stage';
  sourceRefId: string;
  sourceLabel: string;
  detectionDate: string;
  category: FactoryAnomalyCategory;
  severity: FactoryAnomalySeverity;
  expectedValue: number;
  observedValue: number;
  unit: string;
  percentageDeviation: number;
  zScore?: number;
  productionContext: string;
  explanation: string;
  suggestedAction: string;
  status: FactoryAnomalyStatus;
  assignedTo?: string;
  resolutionNotes?: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  isDemoData?: boolean;
}

export type FactoryReportScope =
  | 'Entire Factory'
  | 'Department'
  | 'Production Stage'
  | 'Machine'
  | 'Product'
  | 'Date Range';

export interface GeneratedFactoryReport {
  id: string;
  ownerOrgId: string;
  title: string;
  reportScope: FactoryReportScope;
  factoryId?: string;
  departmentId?: string;
  stageId?: string;
  machineId?: string;
  productId?: string;
  emissionScopeFilter: 'All' | EmissionScope;
  periodStart: string;
  periodEnd: string;
  format: 'PDF' | 'XLSX' | 'CSV';
  generatedAt: string;
  generatedByUserId: string;
  generatedByName: string;
  totalCo2eKg: number;
  totalCo2eTonnes: number;
  scope1Kg: number;
  scope2Kg: number;
  scope3Kg: number;
  anomalyCount: number;
  snapshotJson: string;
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
  factories: FactoryFacility[];
  productionDepartments: ProductionDepartment[];
  productionStages: ProductionStageConfig[];
  factoryMachines: FactoryMachine[];
  utilityBills: UtilityBillRecord[];
  sensorDevices: SensorDevice[];
  sensorReadings: SensorReadingRecord[];
  factoryCalculations: FactoryEmissionCalculation[];
  factoryProductionRecords: FactoryProductionRecord[];
  factoryAnomalies: FactoryAnomalyRecord[];
  generatedReports: GeneratedFactoryReport[];
}
