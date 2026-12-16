import type { Role } from '../types/domain.ts';

export type NavigationIntentId =
  | 'NAVIGATE_CARBON_DASHBOARD'
  | 'NAVIGATE_FACTORY_OVERVIEW'
  | 'NAVIGATE_BILL_UPLOAD'
  | 'NAVIGATE_SENSOR_MONITORING'
  | 'NAVIGATE_PRODUCTION_ANALYSIS'
  | 'NAVIGATE_BOM_EMISSIONS'
  | 'NAVIGATE_REVIEW_VALIDATION'
  | 'NAVIGATE_FACTORY_ANOMALIES'
  | 'NAVIGATE_EMISSION_SCENARIOS'
  | 'NAVIGATE_CARBON_REPORTS'
  | 'NAVIGATE_SUPPLIER_PORTAL'
  | 'NAVIGATE_PRODUCT_LEDGER'
  | 'NAVIGATE_SUPPLIER_RECORDS'
  | 'NAVIGATE_INCOMING_DELIVERIES'
  | 'NAVIGATE_OUTGOING_DELIVERIES'
  | 'NAVIGATE_SUPPLY_LEDGER_OVERVIEW'
  | 'NAVIGATE_PRODUCT_TRACEABILITY'
  | 'NAVIGATE_QR_PASSPORT'
  | 'NAVIGATE_BUSINESS_PROFILE'
  | 'NAVIGATE_BUSINESS_HOME'
  | 'NAVIGATE_ADMIN_CONSOLE'
  | 'NAVIGATE_SYSTEM_ARCHITECTURE'
  | 'NONE';

export type AppRouteView =
  | 'business-home'
  | 'dashboard'
  | 'factory-overview'
  | 'bill-upload'
  | 'sensor-monitoring'
  | 'production-analysis'
  | 'factory-anomalies'
  | 'factory-reports'
  | 'supply-chain-ledger'
  | 'products'
  | 'supplier'
  | 'review'
  | 'scenarios'
  | 'ledger'
  | 'reports'
  | 'business-profile'
  | 'admin'
  | 'architecture';

export type SupplyTab = 'inventory' | 'procurement' | 'incoming' | 'outgoing' | 'ledger';

export interface RouteKnowledgeEntry {
  intent: Exclude<NavigationIntentId, 'NONE'>;
  pageName: string;
  view: AppRouteView;
  supplyTab?: SupplyTab;
  routePath: string;
  parentMenu: string;
  breadcrumb: string;
  description: string;
  phrases: string[];
  keywords: string[];
  /** Higher specificity breaks ties when a query overlaps a broad parent and a specific child page. */
  specificity: number;
  allowedRoles?: Role[];
  disallowedRoles?: Role[];
}

export interface FaqKnowledgeEntry {
  id: string;
  category: 'general' | 'carbon' | 'supply-chain' | 'profile';
  question: string;
  answer: string;
  /** High-confidence normalized phrases or question variants. */
  phrases: string[];
  /** Core keywords used for scored matching and synonym expansion. */
  keywords: string[];
  /** Optional related page intent so the UI can show a clickable breadcrumb next to the answer. */
  relatedIntent?: Exclude<NavigationIntentId, 'NONE'>;
  /** Follow-up prompts suggested right after this answer. */
  followUpSuggestions: string[];
  specificity: number;
}

export interface AmbiguityRule {
  id: string;
  /** Phrases that trigger clarification when no specific disambiguating token is present. */
  triggers: string[];
  /** If any of these tokens appear, let the specific route/FAQ matcher handle the query instead. */
  excludeIfContains: string[];
  reply: string;
  suggestions: string[];
}

export interface MatcherThresholds {
  /** Minimum score (0..1) required to accept a local navigation route match without Gemini. */
  navigationConfidence: number;
  /** Minimum score (0..1) required to accept a local FAQ entry without Gemini. */
  faqConfidence: number;
  /** Minimum margin between #1 and #2 navigation candidates before treating as ambiguous. */
  ambiguityMargin: number;
  /** Maximum normalized Levenshtein edit distance ratio (0..1) allowed for fuzzy token matching. */
  maxFuzzyEditRatio: number;
}

export const CHATBOT_THRESHOLDS: MatcherThresholds = {
  navigationConfidence: 0.52,
  faqConfidence: 0.56,
  ambiguityMargin: 0.08,
  maxFuzzyEditRatio: 0.25,
};

export const ASSISTANT_WELCOME_MESSAGE =
  "Hello! I'm your CapAndTrace AI Assistant. I can help you navigate your dashboard, monitor carbon emissions, manage your supply chain ledger, and find anything you need. What would you like to do today?";

export const DEFAULT_SUGGESTED_PROMPTS: string[] = [
  'View my carbon emissions',
  'Upload an electricity bill',
  'Upload sensor readings',
  'View my product ledger',
  'Track incoming deliveries',
  'Check outgoing deliveries',
  'View my business profile',
];

/**
 * Bidirectional / canonical synonym groups mapped to canonical terms during normalization.
 * Single-word keys expand tokens; multi-word entries are normalized before tokenization.
 */
export const PHRASE_SYNONYMS: Array<[string, string]> = [
  ['scope one', 'scope 1'],
  ['scope two', 'scope 2'],
  ['scope three', 'scope 3'],
  ['value chain emissions', 'scope 3 emissions'],
  ['indirect supply chain emissions', 'scope 3 emissions'],
  ['upstream and downstream emissions', 'scope 3 emissions'],
  ['supply chain emissions', 'scope 3 emissions'],
  ['carbon footprint', 'carbon emissions'],
  ['greenhouse gas', 'carbon emissions'],
  ['ghg emissions', 'carbon emissions'],
  ['co2e', 'carbon emissions'],
  ['co2 emissions', 'carbon emissions'],
  ['power bill', 'electricity bill'],
  ['electric bill', 'electricity bill'],
  ['utility invoice', 'utility bill'],
  ['electricity invoice', 'electricity bill'],
  ['energy bill', 'electricity bill'],
  ['fuel invoice', 'fuel bill'],
  ['diesel bill', 'fuel bill'],
  ['gas bill', 'fuel bill'],
  ['smart meter', 'sensor'],
  ['iot meter', 'sensor'],
  ['iot readings', 'sensor readings'],
  ['iot data', 'sensor readings'],
  ['machine readings', 'sensor readings'],
  ['meter readings', 'sensor readings'],
  ['telemetry data', 'sensor readings'],
  ['bill of materials', 'bom'],
  ['digital product passport', 'qr passport'],
  ['product passport', 'qr passport'],
  ['incoming shipments', 'incoming deliveries'],
  ['inbound deliveries', 'incoming deliveries'],
  ['inbound shipments', 'incoming deliveries'],
  ['raw material arrivals', 'incoming deliveries'],
  ['material arrivals', 'incoming deliveries'],
  ['materials received', 'incoming deliveries'],
  ['arriving materials', 'incoming deliveries'],
  ['received shipments', 'incoming deliveries'],
  ['shipments arriving', 'incoming deliveries'],
  ['being supplied to me', 'incoming deliveries'],
  ['supplied to me', 'incoming deliveries'],
  ['outgoing shipments', 'outgoing deliveries'],
  ['outbound deliveries', 'outgoing deliveries'],
  ['outbound shipments', 'outgoing deliveries'],
  ['dispatched shipments', 'outgoing deliveries'],
  ['dispatched orders', 'outgoing deliveries'],
  ['sent to customers', 'outgoing deliveries'],
  ['products shipped', 'outgoing deliveries'],
  ['shipped to customers', 'outgoing deliveries'],
  ['products been supplied', 'outgoing deliveries'],
  ['company profile', 'business profile'],
  ['company details', 'business profile'],
  ['company information', 'business profile'],
  ['company info', 'business profile'],
  ['organization profile', 'business profile'],
  ['org profile', 'business profile'],
  ['business details', 'business profile'],
  ['business information', 'business profile'],
  ['business info', 'business profile'],
  ['account details', 'business profile'],
  ['vendor records', 'supplier records'],
  ['vendors', 'suppliers'],
  ['vendor', 'supplier'],
  ['raw material', 'raw materials'],
  ['materials', 'raw materials'],
  ['hash chain', 'sha 256'],
  ['audit trail', 'traceability'],
  ['audit log', 'traceability'],
  ['sign out', 'logout'],
  ['log out', 'logout'],
];

export const TOKEN_SYNONYMS: Record<string, string[]> = {
  carbon: ['emissions', 'co2', 'footprint', 'ghg'],
  emissions: ['carbon', 'co2', 'footprint', 'ghg'],
  emission: ['emissions', 'carbon'],
  monitor: ['monitoring', 'track', 'tracking', 'dashboard', 'overview'],
  monitoring: ['monitor', 'track', 'dashboard'],
  bill: ['bills', 'invoice', 'invoices', 'receipt', 'utility'],
  bills: ['bill', 'invoice', 'invoices', 'utility'],
  invoice: ['bill', 'bills', 'utility'],
  upload: ['import', 'submit', 'attach', 'add', 'ingest', 'record'],
  import: ['upload', 'ingest', 'add'],
  sensor: ['sensors', 'iot', 'meter', 'telemetry'],
  sensors: ['sensor', 'iot', 'meter', 'telemetry'],
  reading: ['readings', 'data', 'measurement'],
  readings: ['reading', 'data', 'telemetry'],
  product: ['products', 'sku', 'inventory', 'goods'],
  products: ['product', 'sku', 'inventory', 'goods'],
  ledger: ['records', 'log', 'registry', 'history'],
  delivery: ['deliveries', 'shipment', 'shipments', 'dispatch'],
  deliveries: ['delivery', 'shipment', 'shipments', 'freight'],
  shipment: ['delivery', 'deliveries', 'shipments'],
  shipments: ['delivery', 'deliveries', 'shipment'],
  incoming: ['inbound', 'received', 'arriving', 'arrivals'],
  outgoing: ['outbound', 'dispatched', 'dispatch', 'sent'],
  supplier: ['suppliers', 'vendor', 'procurement', 'sourcing'],
  suppliers: ['supplier', 'vendors', 'procurement', 'sourcing'],
  profile: ['details', 'account', 'company', 'organization'],
  company: ['business', 'organization', 'profile'],
  business: ['company', 'organization', 'profile'],
  edit: ['update', 'change', 'modify'],
  update: ['edit', 'change', 'modify'],
  anomaly: ['anomalies', 'flag', 'flagged', 'spike', 'alert', 'abnormal'],
  anomalies: ['anomaly', 'flags', 'spikes', 'alerts', 'abnormal'],
  report: ['reports', 'export', 'download', 'pdf', 'csv', 'xlsx'],
  reports: ['report', 'export', 'download', 'pdf', 'csv', 'xlsx'],
  scenario: ['scenarios', 'simulate', 'simulation', 'whatif'],
  scenarios: ['scenario', 'simulate', 'simulation'],
  factory: ['plant', 'facility', 'facilities', 'site'],
  facilities: ['factory', 'plant', 'facility'],
};

/**
 * Centralized navigation catalog mirroring the REAL routes, tabs, and sidebar hierarchy
 * in frontend/src/App.tsx, frontend/src/layouts/Layout.tsx, CarbonSubNav.tsx, and SupplyChainLedgerPage.tsx.
 */
export const ROUTE_KNOWLEDGE_BASE: Record<
  Exclude<NavigationIntentId, 'NONE'>,
  RouteKnowledgeEntry
> = {
  NAVIGATE_CARBON_DASHBOARD: {
    intent: 'NAVIGATE_CARBON_DASHBOARD',
    pageName: 'Carbon Overview',
    view: 'dashboard',
    routePath: '/?view=dashboard',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Carbon Overview',
    description:
      'Main carbon emissions dashboard displaying total CO2e, Scope 1, Scope 2, and Scope 3 breakdowns, product-wise carbon footprints, supplier emissions, transportation emissions, and historical monthly trends.',
    phrases: [
      'carbon emissions',
      'carbon emissions dashboard',
      'carbon monitoring',
      'carbon overview',
      'carbon dashboard',
      'carbon page',
      'emissions dashboard',
      'emissions overview',
      'emissions section',
      'emissions page',
      'monitor my carbon emissions',
      'check my carbon emissions',
      'check my emissions',
      'show my carbon emissions',
      'view my carbon emissions',
      'track my carbon emissions',
      'scope 1 emissions',
      'scope 2 emissions',
      'scope 3 emissions',
      'my scope 3 emissions',
      'my emission reports',
      'calculate my carbon emissions',
      'transportation emissions',
      'historical emissions',
      'product carbon footprint',
    ],
    keywords: ['carbon', 'emissions', 'scope', 'dashboard', 'overview', 'monitoring', 'footprint'],
    specificity: 1.0,
  },
  NAVIGATE_FACTORY_OVERVIEW: {
    intent: 'NAVIGATE_FACTORY_OVERVIEW',
    pageName: 'Factory Facilities',
    view: 'factory-overview',
    routePath: '/?view=factory-overview',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Carbon Overview → Factory Facilities',
    description:
      'Plant-level energy and emission summary across factories, departments, machines, and verified utility or sensor measurements.',
    phrases: [
      'factory overview',
      'factory emission overview',
      'factory emissions',
      'factory facilities',
      'my factories',
      'plant overview',
      'plant emissions',
      'facility overview',
      'manage factories',
      'departments and machines',
    ],
    keywords: ['factory', 'facilities', 'plant', 'departments', 'machines'],
    specificity: 1.25,
  },
  NAVIGATE_BILL_UPLOAD: {
    intent: 'NAVIGATE_BILL_UPLOAD',
    pageName: 'Upload Bills',
    view: 'bill-upload',
    routePath: '/?view=bill-upload',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Data Upload → Upload Bills',
    description:
      'Upload electricity, diesel, petrol, natural gas, LPG, or water bills and invoices (PDF, JPG, PNG, CSV, or XLSX) for automated extraction, verification, and Scope 1/2 emission calculation.',
    phrases: [
      'upload bill',
      'upload bills',
      'bill upload',
      'upload electricity bill',
      'upload an electricity bill',
      'upload my electricity bill',
      'upload fuel bill',
      'upload fuel consumption bills',
      'upload utility bill',
      'electricity bill',
      'fuel bill',
      'utility bill',
      'calculate emissions from bills',
      'calculate emissions from my bills',
      'calculate emissions from documents',
      'i have an electricity bill',
      'data upload bills',
      'submit electricity bill',
      'upload invoice',
      'bill ingestion',
    ],
    keywords: ['bill', 'bills', 'electricity', 'fuel', 'utility', 'invoice', 'upload', 'diesel', 'gas', 'water'],
    specificity: 1.45,
  },
  NAVIGATE_SENSOR_MONITORING: {
    intent: 'NAVIGATE_SENSOR_MONITORING',
    pageName: 'Sensors & IoT',
    view: 'sensor-monitoring',
    routePath: '/?view=sensor-monitoring',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Data Upload → Sensors & IoT',
    description:
      'Import CSV, XLSX, or JSON smart-meter and machine readings or configure REST/MQTT IoT streams for telemetry-based emission calculations.',
    phrases: [
      'sensor readings',
      'upload sensor readings',
      'import sensor readings',
      'sensor data',
      'sensor data upload',
      'sensor monitoring',
      'sensor based monitoring',
      'sensors and iot',
      'iot sensor',
      'iot monitoring',
      'calculate emissions using sensor readings',
      'calculate emissions from sensor',
      'connect sensor',
      'mqtt sensor',
      'webhook sensor',
    ],
    keywords: ['sensor', 'sensors', 'readings', 'iot', 'telemetry', 'meter', 'machine', 'mqtt'],
    specificity: 1.45,
  },
  NAVIGATE_PRODUCTION_ANALYSIS: {
    intent: 'NAVIGATE_PRODUCTION_ANALYSIS',
    pageName: 'Production Analysis',
    view: 'production-analysis',
    routePath: '/?view=production-analysis',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Carbon Overview → Production Analysis',
    description:
      'Analyze carbon intensity per production stage, machine, department, and manufactured batch output volume.',
    phrases: [
      'production analysis',
      'production wise emission analysis',
      'production emissions',
      'stage wise emissions',
      'machine emission intensity',
      'emissions per unit produced',
      'production logs',
    ],
    keywords: ['production', 'analysis', 'stage', 'intensity', 'output'],
    specificity: 1.35,
  },
  NAVIGATE_BOM_EMISSIONS: {
    intent: 'NAVIGATE_BOM_EMISSIONS',
    pageName: 'BOM Emissions',
    view: 'products',
    routePath: '/?view=products',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → BOM Emissions',
    description:
      'Manage products, production batches, and multi-tier Bill of Materials (BOM) component trees with recursive Scope 3 emission roll-ups.',
    phrases: [
      'bom emissions',
      'bom',
      'bom rollup',
      'bom roll up',
      'bom tree',
      'component emissions',
      'product batches',
      'create a batch',
      'manage bom',
      'sub assemblies',
      'recursive rollup',
    ],
    keywords: ['bom', 'component', 'components', 'batch', 'batches', 'rollup', 'tier'],
    specificity: 1.4,
  },
  NAVIGATE_REVIEW_VALIDATION: {
    intent: 'NAVIGATE_REVIEW_VALIDATION',
    pageName: 'Review & Validation',
    view: 'review',
    routePath: '/?view=review',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Review & Validation',
    description:
      'Review supplier activity submissions, inspect anomaly flags, evaluate data-quality scores (0–100), request evidence, and approve or lock verified records.',
    phrases: [
      'review and validation',
      'review queue',
      'validate submissions',
      'approve submissions',
      'pending approvals',
      'pending reviews',
      'supplier submissions',
      'data quality score',
      'verify emissions data',
      'lock submission',
    ],
    keywords: ['review', 'validation', 'validate', 'approve', 'approval', 'queue', 'submissions'],
    specificity: 1.35,
    disallowedRoles: ['supplier'],
  },
  NAVIGATE_FACTORY_ANOMALIES: {
    intent: 'NAVIGATE_FACTORY_ANOMALIES',
    pageName: 'Factory Anomalies',
    view: 'factory-anomalies',
    routePath: '/?view=factory-anomalies',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Review & Validation → Factory Anomalies',
    description:
      'Investigate and resolve factory utility bill anomalies, sensor spikes, abnormal fuel usage, and idle machine consumption alerts.',
    phrases: [
      'factory anomalies',
      'anomaly detection',
      'anomalies',
      'emission anomalies',
      'emission spikes',
      'abnormal emissions',
      'flagged emissions',
      'idle machine consumption',
      'sensor anomalies',
    ],
    keywords: ['anomaly', 'anomalies', 'spike', 'spikes', 'abnormal', 'flagged', 'alerts'],
    specificity: 1.4,
  },
  NAVIGATE_EMISSION_SCENARIOS: {
    intent: 'NAVIGATE_EMISSION_SCENARIOS',
    pageName: 'Emission Scenarios',
    view: 'scenarios',
    routePath: '/?view=scenarios',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Emission Scenarios',
    description:
      'Simulate decarbonization what-if scenarios such as switching emission factors, greener freight modes, waste reduction, or lower-carbon suppliers.',
    phrases: [
      'emission scenarios',
      'scenarios',
      'what if scenarios',
      'what if analysis',
      'reduction scenarios',
      'decarbonization scenarios',
      'simulate emission reductions',
      'compare emission scenarios',
    ],
    keywords: ['scenario', 'scenarios', 'simulate', 'simulation', 'reduction', 'decarbonization'],
    specificity: 1.4,
  },
  NAVIGATE_CARBON_REPORTS: {
    intent: 'NAVIGATE_CARBON_REPORTS',
    pageName: 'Carbon Reports',
    view: 'factory-reports',
    routePath: '/?view=factory-reports',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Carbon Reports',
    description:
      'Generate, archive, and download Scope 1, 2, and 3 factory emission reports in PDF, XLSX, or CSV format.',
    phrases: [
      'carbon reports',
      'download emission reports',
      'download carbon reports',
      'export emission reports',
      'export emissions pdf',
      'export emissions csv',
      'export emissions xlsx',
      'export emissions excel',
      'generate emission report',
      'generate carbon report',
      'factory reports',
    ],
    keywords: ['reports', 'report', 'download', 'export', 'pdf', 'xlsx', 'csv', 'excel'],
    specificity: 1.4,
  },
  NAVIGATE_SUPPLIER_PORTAL: {
    intent: 'NAVIGATE_SUPPLIER_PORTAL',
    pageName: 'Supplier Activity Portal',
    view: 'supplier',
    routePath: '/?view=supplier',
    parentMenu: 'Carbon Emissions',
    breadcrumb: 'Dashboard → Carbon Emissions → Data Upload → Supplier Activity Portal',
    description:
      'Submit component-level primary activity data, attach evidence files, and submit correction revisions for assigned BOM components.',
    phrases: [
      'supplier portal',
      'supplier data portal',
      'supplier activity portal',
      'submit activity data',
      'submit supplier data',
      'submit correction revision',
      'assigned components',
    ],
    keywords: ['portal', 'submit', 'activity', 'correction', 'revision'],
    specificity: 1.45,
  },
  NAVIGATE_PRODUCT_LEDGER: {
    intent: 'NAVIGATE_PRODUCT_LEDGER',
    pageName: 'Product Records',
    view: 'supply-chain-ledger',
    supplyTab: 'inventory',
    routePath: '/?view=supply-chain-ledger&tab=inventory',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Product Records',
    description:
      'View and record manufactured products, batch inventory quantities, available stock, warehouse locations, and dispatch readiness (Product Inventory tab).',
    phrases: [
      'product ledger',
      'my product ledger',
      'product records',
      'product inventory',
      'my products',
      'show my products',
      'view my products',
      'all products',
      'inventory records',
      'available stock',
      'warehouse inventory',
      'finished goods',
      'add a product',
      'record a product',
    ],
    keywords: ['product', 'products', 'inventory', 'stock', 'warehouse', 'records', 'ledger'],
    specificity: 1.25,
  },
  NAVIGATE_SUPPLIER_RECORDS: {
    intent: 'NAVIGATE_SUPPLIER_RECORDS',
    pageName: 'Supplier Records',
    view: 'supply-chain-ledger',
    supplyTab: 'procurement',
    routePath: '/?view=supply-chain-ledger&tab=procurement',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Supplier Records',
    description:
      'Inspect raw material procurement lots, supplier names, origin locations, import source details, purchase orders, and BOM allocations.',
    phrases: [
      'supplier records',
      'my suppliers',
      'show my suppliers',
      'track my suppliers',
      'products and their suppliers',
      'raw materials',
      'my raw materials',
      'see my raw materials',
      'raw materials procurement',
      'procurement records',
      'procurement',
      'raw materials come from',
      'raw materials sources',
      'import source details',
      'purchase orders',
    ],
    keywords: ['supplier', 'suppliers', 'raw', 'procurement', 'sourcing', 'origin', 'imported'],
    specificity: 1.35,
  },
  NAVIGATE_INCOMING_DELIVERIES: {
    intent: 'NAVIGATE_INCOMING_DELIVERIES',
    pageName: 'Incoming Deliveries',
    view: 'supply-chain-ledger',
    supplyTab: 'incoming',
    routePath: '/?view=supply-chain-ledger&tab=incoming',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Incoming Deliveries',
    description:
      'Track inbound raw material and sub-assembly shipments arriving from suppliers, including transport mode, carrier, distance, status, and estimated freight CO2e.',
    phrases: [
      'incoming deliveries',
      'my incoming deliveries',
      'all incoming deliveries',
      'track incoming deliveries',
      'show incoming deliveries',
      'check incoming deliveries',
      'raw materials coming from',
      'where are my raw materials coming from',
      'what raw materials are incoming deliveries',
      'arrivals page',
      'deliveries received',
      'record incoming delivery',
    ],
    keywords: ['incoming', 'deliveries', 'inbound', 'arrivals', 'received', 'arriving'],
    specificity: 1.5,
  },
  NAVIGATE_OUTGOING_DELIVERIES: {
    intent: 'NAVIGATE_OUTGOING_DELIVERIES',
    pageName: 'Outgoing Deliveries',
    view: 'supply-chain-ledger',
    supplyTab: 'outgoing',
    routePath: '/?view=supply-chain-ledger&tab=outgoing',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Outgoing Deliveries',
    description:
      'Track finished product dispatches sent to customers, delivery destinations, carrier tracking references, and outbound logistics emissions.',
    phrases: [
      'outgoing deliveries',
      'my outgoing deliveries',
      'all outgoing deliveries',
      'check outgoing deliveries',
      'show outgoing deliveries',
      'track outgoing deliveries',
      'customer deliveries',
      'customer shipments',
      'dispatch products',
      'record outgoing delivery',
      'deliveries sent',
    ],
    keywords: ['outgoing', 'deliveries', 'outbound', 'dispatched', 'dispatch', 'customer', 'customers', 'sent'],
    specificity: 1.5,
  },
  NAVIGATE_SUPPLY_LEDGER_OVERVIEW: {
    intent: 'NAVIGATE_SUPPLY_LEDGER_OVERVIEW',
    pageName: 'Ledger Overview',
    view: 'supply-chain-ledger',
    supplyTab: 'ledger',
    routePath: '/?view=supply-chain-ledger&tab=ledger',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Ledger Overview',
    description:
      'Unified Supply Chain Ledger timeline combining procurement, product inventory updates, incoming shipments, and outgoing dispatches.',
    phrases: [
      'supply chain ledger',
      'supply ledger',
      'ledger overview',
      'complete supply ledger',
      'supply chain overview',
      'supply chain timeline',
    ],
    keywords: ['supply', 'chain', 'ledger', 'overview', 'timeline'],
    specificity: 1.15,
  },
  NAVIGATE_PRODUCT_TRACEABILITY: {
    intent: 'NAVIGATE_PRODUCT_TRACEABILITY',
    pageName: 'Product Traceability',
    view: 'ledger',
    routePath: '/?view=ledger',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → Product Traceability',
    description:
      'Inspect the append-only SHA-256 hash-chained audit ledger, verify cryptographic integrity across every event, and review complete product history.',
    phrases: [
      'product traceability',
      'traceability',
      'complete product history',
      'product history',
      'sha 256 ledger',
      'verify ledger integrity',
      'ledger integrity',
      'immutable ledger',
      'hash chained ledger',
      'ledger explorer',
    ],
    keywords: ['traceability', 'history', 'sha', '256', 'integrity', 'immutable', 'explorer', 'verify'],
    specificity: 1.45,
  },
  NAVIGATE_QR_PASSPORT: {
    intent: 'NAVIGATE_QR_PASSPORT',
    pageName: 'QR Product Passport',
    view: 'reports',
    routePath: '/?view=reports',
    parentMenu: 'Supply Ledger',
    breadcrumb: 'Dashboard → Supply Ledger → QR Product Passport',
    description:
      'Generate and preview public QR Product Passports and verified batch summary reports without exposing confidential supplier pricing.',
    phrases: [
      'qr passport',
      'qr product passport',
      'qr code passport',
      'public passport',
      'generate passport',
      'shareable passport',
      'batch passport',
    ],
    keywords: ['qr', 'passport', 'public', 'shareable'],
    specificity: 1.5,
    disallowedRoles: ['supplier'],
  },
  NAVIGATE_BUSINESS_PROFILE: {
    intent: 'NAVIGATE_BUSINESS_PROFILE',
    pageName: 'Business Profile',
    view: 'business-profile',
    routePath: '/?view=business-profile',
    parentMenu: 'Account',
    breadcrumb: 'Dashboard → Account → Business Profile',
    description:
      'View and edit registered company information, logo, address, read-only account details, operational counts, and Scope 1/2/3 summary.',
    phrases: [
      'business profile',
      'my business profile',
      'my profile',
      'edit my business profile',
      'edit profile',
      'update my business profile',
      'update profile',
      'business address',
      'company logo',
      'registration id',
      'account status',
      'profile page',
    ],
    keywords: ['profile', 'company', 'business', 'address', 'logo', 'account', 'details', 'registration'],
    specificity: 1.4,
  },
  NAVIGATE_BUSINESS_HOME: {
    intent: 'NAVIGATE_BUSINESS_HOME',
    pageName: 'Dashboard Home',
    view: 'business-home',
    routePath: '/',
    parentMenu: 'Home',
    breadcrumb: 'Dashboard Home',
    description:
      'Main business workspace home displaying KPIs, alerts, and entry points for Carbon Emissions and Supply Ledger.',
    phrases: [
      'dashboard home',
      'home page',
      'home',
      'main dashboard',
      'go home',
      'back to home',
      'start page',
      'workspace home',
    ],
    keywords: ['home', 'main', 'start', 'welcome'],
    specificity: 0.9,
  },
  NAVIGATE_ADMIN_CONSOLE: {
    intent: 'NAVIGATE_ADMIN_CONSOLE',
    pageName: 'Admin Console',
    view: 'admin',
    routePath: '/?view=admin',
    parentMenu: 'Settings',
    breadcrumb: 'Profile & Settings → Admin Console',
    description:
      'Manage versioned emission factors, industry templates, anomaly thresholds, and organization onboarding (Admin role only).',
    phrases: [
      'admin console',
      'admin page',
      'admin settings',
      'admin panel',
      'manage emission factors',
      'industry templates',
      'anomaly thresholds',
      'onboard organization',
    ],
    keywords: ['admin', 'console', 'thresholds', 'templates', 'factors'],
    specificity: 1.5,
    allowedRoles: ['admin'],
  },
  NAVIGATE_SYSTEM_ARCHITECTURE: {
    intent: 'NAVIGATE_SYSTEM_ARCHITECTURE',
    pageName: 'System Architecture',
    view: 'architecture',
    routePath: '/?view=architecture',
    parentMenu: 'Settings',
    breadcrumb: 'Profile & Settings → System Architecture',
    description:
      'Inspect CapAndTrace calculation formulas, SHA-256 ledger design, and multi-tier architecture documentation.',
    phrases: [
      'system architecture',
      'architecture page',
      'architecture docs',
      'how does the system work',
      'calculation formulas',
    ],
    keywords: ['architecture', 'formulas', 'methodology', 'documentation'],
    specificity: 1.45,
  },
};

export const ALL_VALID_INTENTS: NavigationIntentId[] = [
  ...(Object.keys(ROUTE_KNOWLEDGE_BASE) as Array<Exclude<NavigationIntentId, 'NONE'>>),
  'NONE',
];

/**
 * Local FAQ Knowledge Base — answered immediately with zero Gemini API calls.
 */
export const FAQ_KNOWLEDGE_BASE: FaqKnowledgeEntry[] = [
  // A. General Website Questions
  {
    id: 'faq-what-is-capandtrace',
    category: 'general',
    question: 'What is CapAndTrace?',
    answer:
      'CapAndTrace is an industrial supply-chain management and carbon ledger platform designed to help businesses monitor their carbon emissions and manage supply-chain activities.',
    phrases: [
      'what is capandtrace',
      'what does capandtrace do',
      'tell me about capandtrace',
      'explain capandtrace',
      'about capandtrace',
      'about this platform',
      'what is this platform',
      'what is this website',
      'what is this app',
    ],
    keywords: ['capandtrace', 'platform', 'website', 'about'],
    followUpSuggestions: [
      'What can I do with CapAndTrace?',
      'View my carbon emissions',
      'View my product ledger',
    ],
    specificity: 1.4,
  },
  {
    id: 'faq-what-can-i-do',
    category: 'general',
    question: 'What can I do with CapAndTrace?',
    answer:
      'You can monitor carbon emissions, upload bills and sensor readings, manage products, track raw material sources, monitor incoming and outgoing deliveries, and view your business information.',
    phrases: [
      'what can i do with capandtrace',
      'what can i do here',
      'what features are available',
      'features of capandtrace',
      'list of features',
      'what can you help me with',
      'how do i use capandtrace',
      'capabilities of capandtrace',
    ],
    keywords: ['features', 'capabilities', 'do', 'capandtrace', 'help', 'use'],
    followUpSuggestions: [
      'View my carbon emissions',
      'Upload an electricity bill',
      'View my product ledger',
    ],
    specificity: 1.35,
  },
  {
    id: 'faq-scopes-1-2-3',
    category: 'general',
    question: 'What are Scope 1, Scope 2, and Scope 3 emissions?',
    answer:
      '• Scope 1: Direct emissions from sources owned or controlled by a company.\n• Scope 2: Indirect emissions from purchased electricity, steam, heating, and cooling.\n• Scope 3: Other indirect emissions across the company\'s value chain, including suppliers, transportation, and product-related activities.',
    phrases: [
      'what are scope 1 scope 2 and scope 3',
      'what are scope 1 2 and 3',
      'what is scope 1 2 and 3',
      'what is scope 1 2 3',
      'explain scope 1 2 3',
      'difference between scope 1 2 and 3',
      'emission scopes',
      'scope 1 scope 2 scope 3',
    ],
    keywords: ['scope', '1', '2', '3', 'emissions', 'direct', 'indirect'],
    relatedIntent: 'NAVIGATE_CARBON_DASHBOARD',
    followUpSuggestions: [
      'View my carbon emissions',
      'How can I calculate my carbon emissions?',
      'What are emission factors?',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-scope-3',
    category: 'general',
    question: 'What is Scope 3 emissions?',
    answer:
      'Scope 3 covers indirect emissions across a company\'s value chain that come from sources not owned or directly controlled by the business — including upstream suppliers, raw materials, transportation, and product-related activities.\n\nFor reference:\n• Scope 1: Direct emissions from owned or controlled sources.\n• Scope 2: Indirect emissions from purchased electricity, steam, heating, and cooling.',
    phrases: [
      'what is scope 3',
      'what are scope 3 emissions',
      'explain scope 3',
      'explain scope 3 emissions',
      'define scope 3',
      'meaning of scope 3',
      'tell me about scope 3',
      'what does scope 3 mean',
    ],
    keywords: ['scope', '3', 'value', 'chain', 'indirect', 'upstream'],
    relatedIntent: 'NAVIGATE_CARBON_DASHBOARD',
    followUpSuggestions: [
      'View my carbon emissions',
      'What are Scope 1, 2, and 3?',
      'What are emission factors?',
    ],
    specificity: 1.45,
  },
  {
    id: 'faq-scope-1',
    category: 'general',
    question: 'What is Scope 1 emissions?',
    answer:
      'Scope 1 covers direct greenhouse gas emissions from sources owned or controlled by a company, such as on-site fuel combustion (diesel, petrol, natural gas, LPG), boilers, furnaces, and company-owned vehicles.',
    phrases: [
      'what is scope 1',
      'what are scope 1 emissions',
      'explain scope 1',
      'define scope 1',
      'tell me about scope 1',
    ],
    keywords: ['scope', '1', 'direct', 'combustion', 'fuel'],
    relatedIntent: 'NAVIGATE_CARBON_DASHBOARD',
    followUpSuggestions: ['What is Scope 2?', 'What is Scope 3?', 'View my carbon emissions'],
    specificity: 1.45,
  },
  {
    id: 'faq-scope-2',
    category: 'general',
    question: 'What is Scope 2 emissions?',
    answer:
      'Scope 2 covers indirect greenhouse gas emissions from the generation of purchased electricity, steam, heating, and cooling consumed by your facilities.',
    phrases: [
      'what is scope 2',
      'what are scope 2 emissions',
      'explain scope 2',
      'define scope 2',
      'tell me about scope 2',
    ],
    keywords: ['scope', '2', 'purchased', 'electricity', 'steam'],
    relatedIntent: 'NAVIGATE_CARBON_DASHBOARD',
    followUpSuggestions: [
      'How do I upload an electricity bill?',
      'What is Scope 3?',
      'View my carbon emissions',
    ],
    specificity: 1.45,
  },
  {
    id: 'faq-carbon-ledger',
    category: 'general',
    question: 'What is a carbon ledger?',
    answer:
      'A carbon ledger is a record of carbon emissions associated with business operations, products, and supply-chain activities. In CapAndTrace, every recorded action is stored in an append-only, SHA-256 hash-chained ledger for auditability.',
    phrases: [
      'what is a carbon ledger',
      'what is carbon ledger',
      'explain carbon ledger',
      'define carbon ledger',
      'meaning of carbon ledger',
      'how does the ledger work',
      'what is the sha 256 ledger',
    ],
    keywords: ['carbon', 'ledger', 'record', 'hash', 'immutable'],
    relatedIntent: 'NAVIGATE_PRODUCT_TRACEABILITY',
    followUpSuggestions: [
      'Open Product Traceability',
      'What is a product ledger?',
      'View my carbon emissions',
    ],
    specificity: 1.45,
  },

  // B. Carbon Monitoring Questions
  {
    id: 'faq-calculate-emissions',
    category: 'carbon',
    question: 'How can I calculate my carbon emissions?',
    answer:
      'You can calculate emissions by providing electricity or fuel bills, uploading sensor readings, or submitting Bill of Materials (BOM) component activity data. CapAndTrace multiplies each activity quantity by a versioned emission factor (Emissions = Activity Data × Emission Factor).',
    phrases: [
      'how can i calculate my carbon emissions',
      'how do i calculate carbon emissions',
      'how are emissions calculated',
      'how is carbon emissions calculated',
      'how to calculate emissions',
      'how can i calculate them',
      'how do you calculate emissions',
      'emissions calculation method',
    ],
    keywords: ['calculate', 'calculated', 'calculation', 'emissions', 'carbon', 'formula'],
    relatedIntent: 'NAVIGATE_BILL_UPLOAD',
    followUpSuggestions: [
      'Upload an electricity bill',
      'Upload sensor readings',
      'What are emission factors?',
    ],
    specificity: 1.45,
  },
  {
    id: 'faq-how-upload-bill',
    category: 'carbon',
    question: 'How do I upload an electricity bill?',
    answer:
      'Navigate to Dashboard → Carbon Emissions → Data Upload → Upload Bills. Choose your facility, department, and bill category, select your PDF, JPG, PNG, CSV, or XLSX document, verify the extracted reading, and commit it to calculate emissions and record it in the ledger.',
    phrases: [
      'how do i upload an electricity bill',
      'how do i upload a bill',
      'how to upload an electricity bill',
      'how to upload bills',
      'how can i upload my bill',
      'what file formats are supported for bills',
      'supported bill formats',
      'steps to upload a bill',
    ],
    keywords: ['how', 'upload', 'electricity', 'bill', 'pdf', 'formats', 'steps'],
    relatedIntent: 'NAVIGATE_BILL_UPLOAD',
    followUpSuggestions: [
      'Upload an electricity bill',
      'Can I calculate emissions using sensor readings?',
      'What are emission factors?',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-sensor-emissions',
    category: 'carbon',
    question: 'Can I calculate emissions using sensor readings?',
    answer:
      'Yes. Open the Sensors & IoT section (Dashboard → Carbon Emissions → Data Upload → Sensors & IoT) to import CSV, XLSX, or JSON readings or connect REST/MQTT telemetry streams. CapAndTrace normalizes the units, checks for duplicates or spikes, and calculates emissions using versioned emission factors.',
    phrases: [
      'can i calculate emissions using sensor readings',
      'can i use sensor readings',
      'how do i upload sensor readings',
      'how to import sensor readings',
      'how does sensor monitoring work',
      'does capandtrace support iot',
      'supported sensor formats',
    ],
    keywords: ['sensor', 'readings', 'calculate', 'emissions', 'iot', 'can', 'how'],
    relatedIntent: 'NAVIGATE_SENSOR_MONITORING',
    followUpSuggestions: [
      'Upload sensor readings',
      'How do I upload an electricity bill?',
      'View my carbon emissions',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-emission-factors',
    category: 'carbon',
    question: 'What are emission factors?',
    answer:
      'Emission factors are conversion values used to estimate greenhouse gas emissions (in kg CO2e) from a specific activity, such as electricity consumption (kg CO2e/kWh), fuel usage (kg CO2e/L), or freight transport (kg CO2e/tonne-km).',
    phrases: [
      'what are emission factors',
      'what is an emission factor',
      'explain emission factors',
      'define emission factor',
      'meaning of emission factor',
    ],
    keywords: ['emission', 'factor', 'factors', 'conversion', 'kg'],
    relatedIntent: 'NAVIGATE_CARBON_DASHBOARD',
    followUpSuggestions: [
      'How are emissions calculated?',
      'What are Scope 1, 2, and 3?',
      'Open Emission Scenarios',
    ],
    specificity: 1.5,
  },

  // C. Supply Chain Questions
  {
    id: 'faq-product-ledger',
    category: 'supply-chain',
    question: 'What is a product ledger?',
    answer:
      'A product ledger maintains information about your products and their supply-chain activities, including manufactured inventory, raw material sourcing, suppliers, incoming deliveries, and outgoing dispatches.',
    phrases: [
      'what is a product ledger',
      'what is product ledger',
      'what is the product ledger',
      'explain product ledger',
      'define product ledger',
      'what is the supply chain ledger',
    ],
    keywords: ['product', 'ledger', 'supply', 'chain', 'what'],
    relatedIntent: 'NAVIGATE_PRODUCT_LEDGER',
    followUpSuggestions: [
      'View my product ledger',
      'What are incoming deliveries?',
      'What are outgoing deliveries?',
    ],
    specificity: 1.45,
  },
  {
    id: 'faq-add-product',
    category: 'supply-chain',
    question: 'How can I add a product?',
    answer:
      'To record product stock in your inventory, go to Dashboard → Supply Ledger → Product Records and use the button to add a new inventory record. To create a new product line with a Bill of Materials (BOM) and initial batch for Scope 3 roll-up, go to Dashboard → Carbon Emissions → BOM Emissions.',
    phrases: [
      'how can i add a product',
      'how do i add a product',
      'how to add a product',
      'how do i create a product',
      'how to record inventory',
    ],
    keywords: ['add', 'create', 'new', 'product', 'inventory', 'how'],
    relatedIntent: 'NAVIGATE_PRODUCT_LEDGER',
    followUpSuggestions: [
      'Open Product Records',
      'Open BOM Emissions',
      'Show incoming deliveries',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-incoming-deliveries',
    category: 'supply-chain',
    question: 'What are incoming deliveries?',
    answer:
      'Incoming deliveries represent raw materials, sub-assemblies, or packaging received by a business from suppliers, tracked along with transport mode, carrier, distance, status, and estimated inbound freight CO2e.',
    phrases: [
      'what are incoming deliveries',
      'what is an incoming delivery',
      'explain incoming deliveries',
      'define incoming deliveries',
    ],
    keywords: ['incoming', 'deliveries', 'what', 'explain', 'define'],
    relatedIntent: 'NAVIGATE_INCOMING_DELIVERIES',
    followUpSuggestions: [
      'Track incoming deliveries',
      'What are outgoing deliveries?',
      'View supplier records',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-outgoing-deliveries',
    category: 'supply-chain',
    question: 'What are outgoing deliveries?',
    answer:
      'Outgoing deliveries represent finished products or materials dispatched by a business to customers or other destinations, including destination details, carrier tracking, delivery status, and estimated outbound freight emissions.',
    phrases: [
      'what are outgoing deliveries',
      'what is an outgoing delivery',
      'explain outgoing deliveries',
      'define outgoing deliveries',
    ],
    keywords: ['outgoing', 'deliveries', 'what', 'explain', 'define'],
    relatedIntent: 'NAVIGATE_OUTGOING_DELIVERIES',
    followUpSuggestions: [
      'Check outgoing deliveries',
      'What are incoming deliveries?',
      'View my product ledger',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-supplier-importance',
    category: 'supply-chain',
    question: 'Why is supplier information important?',
    answer:
      'Supplier information helps businesses understand their supply-chain dependencies and assess Scope 3 emissions associated with purchased goods, raw materials, and services — enabling accurate verification and lower-carbon sourcing decisions.',
    phrases: [
      'why is supplier information important',
      'why do we need supplier information',
      'importance of supplier information',
      'why track suppliers',
      'why are suppliers important',
    ],
    keywords: ['why', 'supplier', 'suppliers', 'important', 'importance'],
    relatedIntent: 'NAVIGATE_SUPPLIER_RECORDS',
    followUpSuggestions: [
      'Show supplier records',
      'What is Scope 3?',
      'Open Emission Scenarios',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-qr-passport',
    category: 'supply-chain',
    question: 'What is a QR Product Passport?',
    answer:
      'A QR Product Passport is a shareable public summary page (accessible via QR code or token link) for a verified product batch. It shows the product\'s verified carbon footprint, intensity, and lifecycle breakdown without exposing confidential supplier pricing or private data.',
    phrases: [
      'what is a qr passport',
      'what is a product passport',
      'what is a qr product passport',
      'explain qr passport',
      'what does passport mean',
    ],
    keywords: ['qr', 'passport', 'what', 'explain', 'mean'],
    relatedIntent: 'NAVIGATE_QR_PASSPORT',
    followUpSuggestions: [
      'Open QR Product Passport',
      'Open Product Traceability',
      'View my carbon emissions',
    ],
    specificity: 1.45,
  },

  // D. Profile Questions
  {
    id: 'faq-update-profile',
    category: 'profile',
    question: 'Can I update my business information?',
    answer:
      'Yes. Open your Business Profile (Dashboard → Account → Business Profile) and click "Edit Profile". You can update your company name, contact email, phone number, website, industry, description, registered address, and company logo. System-managed fields like your registration ID, account status, and verification status are read-only.',
    phrases: [
      'can i update my business profile',
      'how do i update my business profile',
      'how to edit my business profile',
      'how can i edit my profile',
      'can i edit my business profile',
      'what can i edit here',
      'change company logo',
      'change company address',
    ],
    keywords: ['update', 'edit', 'change', 'business', 'profile', 'logo', 'address'],
    relatedIntent: 'NAVIGATE_BUSINESS_PROFILE',
    followUpSuggestions: [
      'View my business profile',
      'What company information is stored?',
      'Go to Dashboard Home',
    ],
    specificity: 1.5,
  },
  {
    id: 'faq-stored-company-info',
    category: 'profile',
    question: 'What company information is stored?',
    answer:
      'Your Business Profile stores your company name, registration ID, industry, contact email and phone number, website, company description, optional logo, registered address, business location, read-only account metadata (ID, login email, creation date, last login, verification status, role), plus live operational and Scope 1/2/3 summaries. Passwords and secrets are never displayed.',
    phrases: [
      'what business profile is stored',
      'what information is stored',
      'what is on my business profile',
      'what data is stored in profile',
      'what details are stored',
      'what company details are saved',
    ],
    keywords: ['stored', 'saved', 'information', 'profile', 'details', 'company'],
    relatedIntent: 'NAVIGATE_BUSINESS_PROFILE',
    followUpSuggestions: [
      'How do I update my business details?',
      'View my business profile',
      'View my carbon emissions',
    ],
    specificity: 1.45,
  },
];

/**
 * Ambiguity rules for genuinely underspecified requests.
 * Handled locally with zero Gemini API call.
 */
export const AMBIGUITY_RULES: AmbiguityRule[] = [
  {
    id: 'ambig-upload-data',
    triggers: ['upload data', 'import data', 'add data', 'submit data', 'upload something', 'upload a file', 'upload files'],
    excludeIfContains: ['bill', 'bills', 'invoice', 'electricity', 'power', 'utility', 'fuel', 'diesel', 'petrol', 'gas', 'water', 'sensor', 'iot', 'meter', 'reading', 'readings', 'telemetry', 'logo', 'activity', 'supplier', 'bom'],
    reply:
      'What type of data would you like to upload? You can upload utility bills and invoices, import sensor/IoT readings, or submit supplier activity data.',
    suggestions: [
      'Upload an electricity bill',
      'Upload sensor readings',
      'Open Supplier Activity Portal',
    ],
  },
  {
    id: 'ambig-deliveries',
    triggers: ['track deliveries', 'show deliveries', 'view deliveries', 'check deliveries', 'my deliveries', 'open deliveries', 'where are my deliveries', 'deliveries'],
    excludeIfContains: ['incoming', 'inbound', 'outgoing', 'outbound', 'arriving', 'arrival', 'received', 'dispatched', 'dispatch', 'customer', 'sent', 'raw', 'supplier'],
    reply:
      'Would you like to check Incoming Deliveries (from suppliers) or Outgoing Deliveries (dispatched to customers)?',
    suggestions: ['Track incoming deliveries', 'Check outgoing deliveries'],
  },
  {
    id: 'ambig-ledger',
    triggers: ['open ledger', 'show ledger', 'view ledger', 'my ledger', 'the ledger', 'ledger'],
    excludeIfContains: ['product', 'supply', 'chain', 'overview', 'timeline', 'carbon', 'sha', '256', 'hash', 'immutable', 'explorer', 'history', 'verify', 'traceability', 'integrity', 'audit', 'what', 'explain', 'define'],
    reply:
      'Which ledger view would you like to open? You can view the Supply Chain Ledger (products, suppliers, deliveries) or Product Traceability (the SHA-256 hash-chained audit ledger).',
    suggestions: [
      'View my product ledger',
      'Open Supply Ledger Overview',
      'Open Product Traceability',
    ],
  },
];

/**
 * Context-aware suggested questions keyed by the user's current view (or `supply-chain-ledger:<tab>`).
 * Every suggestion maps directly to a fast local FAQ or navigation response.
 */
export function getContextualSuggestionsForPage(
  view: string,
  supplyTab?: string,
  role?: Role
): string[] {
  const key = view === 'supply-chain-ledger' && supplyTab ? `${view}:${supplyTab}` : view;

  let prompts: string[];
  switch (key) {
    case 'dashboard':
    case 'factory-overview':
    case 'production-analysis':
      prompts = [
        'What is Scope 1, 2, and 3?',
        'How do I upload an electricity bill?',
        'How are emissions calculated?',
        'Where can I upload sensor readings?',
      ];
      break;
    case 'bill-upload':
      prompts = [
        'How do I upload an electricity bill?',
        'What are emission factors?',
        'Upload sensor readings',
        'View my carbon emissions',
      ];
      break;
    case 'sensor-monitoring':
      prompts = [
        'Can I calculate emissions using sensor readings?',
        'Upload an electricity bill',
        'Open Factory Anomalies',
        'View my carbon emissions',
      ];
      break;
    case 'products':
      prompts = [
        'How can I add a product?',
        'What is Scope 3?',
        'Open Emission Scenarios',
        'View my product ledger',
      ];
      break;
    case 'review':
    case 'factory-anomalies':
      prompts = [
        'Open Factory Anomalies',
        'Open Review & Validation',
        'What is a carbon ledger?',
        'View my carbon emissions',
      ];
      break;
    case 'scenarios':
    case 'factory-reports':
      prompts = [
        'What are emission factors?',
        'View my carbon emissions',
        'Open Carbon Reports',
        'Open QR Product Passport',
      ];
      break;
    case 'supply-chain-ledger:inventory':
    case 'supply-chain-ledger':
    case 'supply-chain-ledger:ledger':
      prompts = [
        'Where do my raw materials come from?',
        'Show incoming deliveries',
        'Show outgoing deliveries',
        'How can I add a product?',
      ];
      break;
    case 'supply-chain-ledger:procurement':
      prompts = [
        'Why is supplier information important?',
        'Show incoming deliveries',
        'View my product ledger',
        'What is Scope 3?',
      ];
      break;
    case 'supply-chain-ledger:incoming':
      prompts = [
        'What are incoming deliveries?',
        'Show outgoing deliveries',
        'Show supplier records',
        'View my carbon emissions',
      ];
      break;
    case 'supply-chain-ledger:outgoing':
      prompts = [
        'What are outgoing deliveries?',
        'Show incoming deliveries',
        'View my product ledger',
        'Open Product Traceability',
      ];
      break;
    case 'ledger':
      prompts = [
        'What is a carbon ledger?',
        'Open QR Product Passport',
        'View my product ledger',
        'View my carbon emissions',
      ];
      break;
    case 'reports':
      prompts = [
        'What is a QR Product Passport?',
        'Open Product Traceability',
        'Open Carbon Reports',
        'View my carbon emissions',
      ];
      break;
    case 'business-profile':
      prompts = [
        'How do I update my business details?',
        'What company information is stored?',
        'View my carbon emissions',
        'View my product ledger',
      ];
      break;
    default:
      prompts = [...DEFAULT_SUGGESTED_PROMPTS];
      break;
  }

  if (role === 'supplier') {
    return prompts.filter(
      (p) => !/review & validation|qr product passport|admin console/i.test(p)
    );
  }
  return prompts;
}
