import type { NavView, SupplyModuleTab } from '../context/AppContext';
import type { Role } from '../types/domain';

export type PageGuideKey =
  | 'business-home'
  | 'dashboard'
  | 'factory-overview'
  | 'bill-upload'
  | 'sensor-monitoring'
  | 'production-analysis'
  | 'products'
  | 'supplier'
  | 'review'
  | 'factory-anomalies'
  | 'scenarios'
  | 'factory-reports'
  | 'supply-ledger'
  | 'supply-inventory'
  | 'supply-procurement'
  | 'supply-incoming'
  | 'supply-outgoing'
  | 'ledger'
  | 'reports'
  | 'business-profile'
  | 'account-settings'
  | 'admin'
  | 'architecture'
  | 'login-signin'
  | 'login-register'
  | 'public-passport';

export interface PageGuideTerm {
  term: string;
  meaning: string;
}

export interface PageInfoGuide {
  key: PageGuideKey;
  title: string;
  sectionLabel: string;
  summary: string;
  whatYouCanDo: string[];
  whatYouWillFind: string[];
  howItWorks: string[];
  importantTerms: PageGuideTerm[];
  roleNotes?: Partial<Record<Role, string>>;
}

export const PAGE_INFO_GUIDES: Record<PageGuideKey, PageInfoGuide> = {
  'business-home': {
    key: 'business-home',
    title: 'Operations & Carbon Overview',
    sectionLabel: 'Home',
    summary:
      'This is your starting home screen in CapAndTrace. It brings together a quick snapshot of your company’s carbon footprint, products, suppliers, deliveries, and urgent tasks in one place so you can see how things are going at a glance.',
    whatYouCanDo: [
      'Jump straight into the Carbon Emissions module or the Supply Ledger module using the quick buttons at the top.',
      'Check alerts that need attention — such as factory spikes, flagged supplier submissions, pending reviews, or delayed deliveries — and click an alert button to open it.',
      'Review the latest verified activities recorded in your company’s audit trail.',
      'Use the left sidebar or the top-bar active batch picker to explore a specific product batch in more detail.',
    ],
    whatYouWillFind: [
      'Five headline summary cards: Total Carbon Emissions, Scope 3 Summary, Registered Products, Total Suppliers, and Deliveries In / Out.',
      'A Carbon Emissions Performance section showing the share of Scope 1, 2, and 3 emissions plus a trend chart comparing total emissions and Scope 3 emissions over time.',
      'An Alerts & Pending Reviews list showing up to five items that may need follow-up.',
      'A Recent Activities table displaying the six newest ledger events with sequence number, event type, who performed it, time, and a shortened hash fingerprint.',
    ],
    howItWorks: [
      'Scan the five summary cards across the top to check overall emissions, stock, and active deliveries.',
      'Look at the Scope breakdown bar and trend chart to see whether emissions are steady, rising, or falling.',
      'Open any item in Alerts & Pending Reviews first if you have approvals, anomalies, or delayed shipments waiting.',
      'Choose Carbon Emissions or Supply Ledger whenever you are ready to enter new data or inspect deeper details.',
    ],
    importantTerms: [
      {
        term: 'Scope 1, 2, and 3 emissions',
        meaning:
          'Three standard buckets for greenhouse gases. Scope 1 comes from fuel you burn directly (like diesel generators). Scope 2 comes from electricity you buy. Scope 3 comes from your wider supply chain, such as suppliers’ materials and delivery trucks.',
      },
      {
        term: 'CO2e (carbon dioxide equivalent)',
        meaning:
          'A single common unit (usually measured in kilograms or metric tonnes) that combines different warming gases into one easy-to-compare number.',
      },
      {
        term: 'Ledger event',
        meaning:
          'A permanent, time-stamped record created whenever important data is submitted, updated, approved, or shipped.',
      },
      {
        term: 'Hash (SHA-256)',
        meaning:
          'A unique digital fingerprint generated from a record’s contents. If even one number is changed later, the fingerprint no longer matches.',
      },
    ],
    roleNotes: {
      auditor:
        'You are viewing in read-only auditor mode across the platform so you can inspect totals, alerts, and recent ledger entries without changing operational data.',
      supplier:
        'The numbers shown here are limited to your own company’s assigned components, deliveries, and records. Other businesses’ data stays private.',
    },
  },

  dashboard: {
    key: 'dashboard',
    title: 'Carbon Emissions Dashboard',
    sectionLabel: 'Carbon Emissions',
    summary:
      'This is your main dashboard for tracking where your carbon emissions come from across direct operations, purchased electricity, suppliers, and shipping. It helps you spot which products, partners, and production steps have the biggest climate impact.',
    whatYouCanDo: [
      'Switch between related carbon tools (Factory Facilities, Production Analysis, Upload Bills, Sensors & IoT, Factory Anomalies, and Carbon Reports) using the tab bar.',
      'Click any product row in the product footprint section to make it the active product and batch for the drilldown below.',
      'Click any part inside the interactive Bill of Materials (BOM) tree to open a step-by-step calculation breakdown modal.',
      'Jump to the Supply Chain Ledger, and (for manufacturers) jump straight to Edit BOM or the Review Queue.',
    ],
    whatYouWillFind: [
      'Five headline cards: Total Carbon Emissions, Scope 1 Direct, Scope 2 Energy, Scope 3 Value Chain, and Transportation emissions (with freight leg counts).',
      'A Historical Emissions section with a Scope share bar and a stacked area chart overlaid with a transport line.',
      'A Product-Wise Carbon Footprint bar chart and clickable list, a Supplier-Wise Carbon Emissions table, and a Transportation & Logistics table (top 7 freight legs).',
      'An Active Batch Drilldown with six metrics (Batch Emissions, Carbon Intensity, BOM Completeness, Avg Data Quality out of 100, Open Anomalies, Pending Reviews), a Life-Cycle Stage bar chart, a Supplier Share donut chart, a Hotspot Ranking list, Supplier Scorecards, and the BOM Emissions Roll-Up Tree.',
    ],
    howItWorks: [
      'Review the top five cards and the historical trend chart to understand your company’s overall footprint.',
      'Compare products, suppliers, and shipping routes in the middle charts and tables to see the largest contributors.',
      'Select a product (or switch the active batch in the top bar) to inspect its Active Batch Drilldown.',
      'Open the BOM Roll-Up Tree and click a component to verify the exact formula and emission factor behind its number.',
    ],
    importantTerms: [
      {
        term: 'Carbon intensity (kg CO2e/kg)',
        meaning:
          'How much carbon is produced for each kilogram of finished product. It lets you fairly compare light and heavy items.',
      },
      {
        term: 'BOM (Bill of Materials)',
        meaning:
          'The complete recipe or parts list of a product, showing sub-parts stacked underneath the finished item.',
      },
      {
        term: 'BOM completeness',
        meaning:
          'The percentage of assigned parts in a product batch that already have emissions data reported.',
      },
      {
        term: 'Data quality score (0–100)',
        meaning:
          'A reliability score based on where the data came from (35 points), attached proof (25 points), how recent it is (20 points), and whether it passed checks (20 points).',
      },
      {
        term: 'Hotspot',
        meaning:
          'A specific part, stage, or supplier that creates a large share of a product’s total emissions and is a good place to look for reductions.',
      },
    ],
  },

  'factory-overview': {
    key: 'factory-overview',
    title: 'Factory Emission Overview',
    sectionLabel: 'Carbon Emissions',
    summary:
      'This page focuses specifically on emissions inside your physical factories — from electricity, diesel, gas, machines, and production stages. It helps plant teams spot which facility, stage, or machine uses the most energy and drives the most emissions.',
    whatYouCanDo: [
      'Register a new factory facility using the Add Factory button (name, code, regional electricity grid factor, location, and daily operating hours).',
      'Filter the entire page by a specific factory and a custom start/end date range.',
      'Click the Active Anomalies & Hotspots card to inspect flagged factory issues, or use the quick buttons to Upload Bill or Export Report.',
      'Review the latest verified emission calculations in the bottom table.',
    ],
    whatYouWillFind: [
      'A filter bar showing your chosen facility, date window, and how many matching records are included.',
      'Four primary cards: Total Factory Emissions (with month-over-month change), Scope 1/2/3 Split, Energy & Fuel Consumed (plus kg CO2e per unit), and Active Anomalies & Hotspots.',
      'Three contributor highlight cards: Highest-Emitting Stage, Highest-Emitting Machine, and Production Intensity Benchmark.',
      'Four charts: Monthly Scope 1/2/3 Trend, Emissions by Production Stage, Emissions by Energy/Fuel Source, and Machine-Level Carbon Footprint, plus a table of the latest 10 verified calculations.',
    ],
    howItWorks: [
      'Pick a facility (or keep all facilities) and choose the date range you want to inspect.',
      'Check the four top cards for total emissions, how much changed compared to the prior month, and whether any anomalies are open.',
      'Look at the three highlight cards and four charts to pinpoint your heaviest energy source, production stage, and machine.',
      'If you want to add new plant data, click Upload Bill or switch to Sensors & IoT in the tab bar.',
    ],
    importantTerms: [
      {
        term: 'Grid region factor',
        meaning:
          'A number showing how much carbon is released for each kilowatt-hour (kWh) of electricity supplied by the local power grid.',
      },
      {
        term: 'MoM (month-over-month)',
        meaning:
          'How much a number went up or down compared with the previous month, shown as a percentage.',
      },
      {
        term: 'Production intensity',
        meaning:
          'Total factory emissions divided by the number of units produced, giving emissions per unit.',
      },
      {
        term: 'Verified calculation',
        meaning:
          'A carbon total created from a confirmed bill or sensor batch and recorded in the tamper-evident ledger.',
      },
    ],
  },

  'bill-upload': {
    key: 'bill-upload',
    title: 'Upload Bills & Calculate Emissions',
    sectionLabel: 'Carbon Emissions · Data Upload',
    summary:
      'Use this page to turn utility bills and fuel invoices — such as electricity, diesel, petrol, natural gas, LPG, or water — into verified carbon emission records. It saves manual math by converting units automatically and previewing the carbon total before you save.',
    whatYouCanDo: [
      'Upload a bill file (PDF, JPG, PNG, CSV, XLSX, or XLS, up to 15 MB) so the system can read the usage figures, or choose manual entry to type them yourself.',
      'Assign the bill to a factory, department, production stage, optional machine, energy category, utility provider, and optional product line.',
      'Check and edit extracted details (invoice number, billing dates, consumption, unit, amount, and optional emission factor override) before saving.',
      'Reverse and correct a previously verified bill with a written reason — the app preserves the full audit trail instead of deleting past records.',
    ],
    whatYouWillFind: [
      'Step 1 metadata selectors, a drag-and-drop file upload box, and a manual utility bill entry link.',
      'Step 2 editable verification form with automatic unit conversion (such as MWh to kWh, gallons or kL to litres, cubic feet to cubic metres, and tonnes to kg).',
      'A duplicate-bill warning banner with a confirmation checkbox if a similar invoice has already been logged.',
      'A Live Carbon Calculation Preview showing the estimated kg CO2e before you commit it, and an Uploaded Utility Bills & Verification Audit Trail table below.',
    ],
    howItWorks: [
      'In Step 1, choose the factory, department, production stage, bill category, and optional machine or product line.',
      'Upload your invoice file (spreadsheets are parsed directly; PDFs and photos are extracted when OCR is enabled) or open manual entry.',
      'In Step 2, double-check the invoice number, dates, quantity, unit, and optional emission factor, then inspect the Live Carbon Calculation Preview.',
      'Click Verify & Commit to Carbon Ledger to record the bill permanently. If you ever spot a mistake later, use the correction option on that row to append a reversal and replacement entry.',
    ],
    importantTerms: [
      {
        term: 'OCR (optical character recognition)',
        meaning:
          'Software that reads printed text and numbers from scanned PDFs or photos of paper bills so you do not have to type everything by hand.',
      },
      {
        term: 'Emission factor',
        meaning:
          'A standard multiplier that converts a quantity of energy or fuel (like 1 kWh of electricity or 1 litre of diesel) into kilograms of CO2e.',
      },
      {
        term: 'Ledger reversal',
        meaning:
          'Fixing a confirmed record by adding a negative cancellation entry and a new corrected entry, leaving the original history intact for auditors.',
      },
      {
        term: 'Bill status',
        meaning:
          'Shows whether an uploaded bill is Verified (saved normally), Corrected (replaced by a newer revision), or Duplicate Flagged (matched an earlier invoice).',
      },
    ],
  },

  'sensor-monitoring': {
    key: 'sensor-monitoring',
    title: 'Sensor Data Monitoring',
    sectionLabel: 'Carbon Emissions · Data Upload',
    summary:
      'This page collects readings from factory meters and connected IoT sensors — like smart electricity meters, fuel flow meters, gas meters, and machine sensors. It checks incoming data for glitches, charts live usage trends, and converts valid readings into carbon emissions.',
    whatYouCanDo: [
      'Download a sample sensor CSV file to see the exact format expected for batch uploads.',
      'Upload a batch of meter readings in CSV, XLSX, or JSON format, preview valid and invalid rows, and import them to calculate emissions.',
      'Register a new sensor device right inside the upload form and link it to a factory, department, stage, and machine.',
      'Send a single test reading through the IoT REST webhook panel and switch the consumption chart between daily, weekly, and monthly views.',
    ],
    whatYouWillFind: [
      'Four summary cards: Registered Sensors, Ingested Readings (with valid count), Flagged Quality / Spikes, and Metered Energy Sum.',
      'A Batch Sensor Upload panel with sensor type selection (7 categories) and a validation preview table before importing.',
      'An IoT REST Webhook & MQTT Bridge panel displaying the /api/factory/iot/ingest endpoint, a live JSON payload example, and a test push button.',
      'A Metered Consumption Trend line chart, a Machine-Wise Metered Usage bar chart, a Registered Meter & Sensor Inventory list, and Recent Meter Readings with data-quality flags.',
    ],
    howItWorks: [
      'Download the sample CSV first if you are preparing a new meter file, or choose a sensor in the batch upload panel (or register a new one).',
      'Upload your CSV, XLSX, or JSON file and check the preview table to confirm rows are valid.',
      'Click Import & Calculate Emissions to store the readings and log their emissions.',
      'Check the charts and the Recent Meter Readings list for any flagged quality issues, or use the IoT webhook box to test sending a single live reading.',
    ],
    importantTerms: [
      {
        term: 'IoT (Internet of Things) sensor',
        meaning:
          'A physical meter or device attached to a machine or power line that measures usage automatically and can send numbers over a network.',
      },
      {
        term: 'Data quality flags',
        meaning:
          'Automatic warnings for suspicious meter readings: Negative (below zero), Gap (missing time period), Spike (sudden jump), or Stuck Constant (the exact same value repeated over and over).',
      },
      {
        term: 'Webhook (REST / MQTT)',
        meaning:
          'An automated web address that lets connected factory meters or gateways send new readings directly into CapAndTrace without manual file uploads.',
      },
      {
        term: 'Smart meter',
        meaning:
          'A digital electricity or utility meter that records detailed usage over short intervals instead of only once a month.',
      },
    ],
  },

  'production-analysis': {
    key: 'production-analysis',
    title: 'Production-wise Emission Analysis',
    sectionLabel: 'Carbon Emissions',
    summary:
      'This page breaks down factory emissions by individual production stages, departments, machines, and product lines. It also connects emissions to how many units you actually built, helping you tell the difference between higher output and lower efficiency.',
    whatYouCanDo: [
      'Add a custom production stage with a name, description, and target kg CO2e per unit.',
      'Log production volume for a stage, including date, output units, run hours, and seasonal operating mode (Normal, Peak Summer Cooling, or Winter Heating).',
      'Filter all charts and tables using seven controls: Factory, Department, Stage, Machine, Energy/Fuel, and From/To dates.',
      'Click any row in the Stage Intensity Leaderboard to open its detailed drilldown and underlying calculation formulas.',
    ],
    whatYouWillFind: [
      'A seven-control filter bar to narrow your view down to a specific site, stage, machine, fuel type, or time window.',
      'Four charts: Emissions by Production Stage (stacked Scope 1/2/3), Department & Machine Comparison, Monthly Production Emissions Trend, and Emissions by Product Line & Equipment.',
      'A Stage Intensity Leaderboard ranking stages by total emissions, output units, and kg CO2e per unit.',
      'A Stage Drilldown panel showing counts of linked calculations, utility bills, and sensor logs along with formula breakdown cards.',
    ],
    howItWorks: [
      'Set the filters at the top to pick the facility, stage, machine, fuel, and dates you want to examine.',
      'Log recent output using Log Production Volume so the system can calculate accurate emissions per unit.',
      'Compare the four charts to see which stages, departments, and product lines emit the most and how they trend over time.',
      'Click a stage in the Stage Intensity Leaderboard to inspect the exact bills, sensor logs, and formulas behind its score.',
    ],
    importantTerms: [
      {
        term: 'Production stage',
        meaning:
          'One distinct step in making a product inside your factory — for example cutting, welding, painting, curing, or final assembly.',
      },
      {
        term: 'Intensity per unit (kg CO2e/unit)',
        meaning:
          'The emissions created to make a single item in a stage. A lower number means a cleaner, more efficient process.',
      },
      {
        term: 'Target intensity',
        meaning:
          'The goal emissions per unit you set when creating a custom production stage so you can compare actual performance against your aim.',
      },
      {
        term: 'Seasonal mode',
        meaning:
          'A tag (Normal, Peak Summer Cooling, or Winter Heating) explaining whether extra heating or air-conditioning was running during that production log.',
      },
    ],
  },

  products: {
    key: 'products',
    title: 'Products, Batches & BOM Builder',
    sectionLabel: 'Carbon Emissions · BOM Emissions',
    summary:
      'This page is where you set up your products, production batches, and the Bill of Materials (BOM) tree showing every part inside a product. It also lets you assign each part to a supplier with a reporting deadline so their carbon data can roll up accurately.',
    whatYouCanDo: [
      'Create a new product using one of seven built-in industry templates (Automotive, Mining, Food & Agriculture, Electronics, Textiles, Construction, or Chemicals).',
      'Create a new production batch for an existing product, optionally cloning the BOM structure from an earlier batch to save time.',
      'Add, edit, or delete components and child sub-components in the interactive BOM tree, with automatic checks that child weights match the parent.',
      'Assign each component to a supplier, set its life-cycle stage and deadline, and inspect the industry template fields that suppliers will be asked to fill in.',
    ],
    whatYouWillFind: [
      'Product and Production Batch selectors showing the active SKU, industry template stages, and public passport token.',
      'An interactive, collapsible Bill of Materials tree listing each component’s name, material, weight, quantity, stage, assigned supplier, and deadline.',
      'Automatic parent-mass validation warnings if the weights of sub-parts do not add up properly.',
      'An Industry Template Stages & Dynamic Supplier Fields preview grid showing what data each life-cycle stage collects.',
    ],
    howItWorks: [
      'Select an existing product and batch — or click Create Product to start a new one with an industry template.',
      'If starting a repeat run, click New Batch and choose Clone BOM Structure From to copy an earlier parts tree.',
      'Use the BOM tree to add top-level parts or + Child sub-parts, entering each part’s material, weight, life-cycle stage, supplier, and deadline.',
      'Once parts are assigned, suppliers see them in the Supplier Activity Portal and submit data that flows into the Carbon Emissions Dashboard.',
    ],
    importantTerms: [
      {
        term: 'BOM (Bill of Materials)',
        meaning:
          'A branching tree of every component and sub-part needed to manufacture one unit of a finished product.',
      },
      {
        term: 'Batch',
        meaning:
          'A specific production run of a product (for example, a batch built in a given month), tracked separately so each run can have its own verified footprint.',
      },
      {
        term: 'SKU (Stock Keeping Unit)',
        meaning:
          'A short internal code used to identify a specific product model.',
      },
      {
        term: 'Mass balance',
        meaning:
          'A check confirming that the combined weight of smaller child parts matches or does not exceed the weight of the parent assembly they belong to.',
      },
      {
        term: 'Industry template',
        meaning:
          'A ready-made set of life-cycle stages and input fields tailored to a sector (like Automotive or Food & Agriculture) so suppliers report the right metrics.',
      },
    ],
    roleNotes: {
      auditor:
        'You can inspect products, batches, and BOM trees in read-only mode. Creating products or editing BOM components requires a Manufacturer or Admin account.',
      supplier:
        'You can view assigned product structure in read-only mode. Only Manufacturers and Admins can create products or edit BOM parts.',
    },
  },

  supplier: {
    key: 'supplier',
    title: 'Supplier Activity Portal',
    sectionLabel: 'Carbon Emissions · Data Upload',
    summary:
      'This is the private workspace where suppliers report the energy, materials, and process gases used to make the components assigned to them. It keeps each supplier’s figures strictly hidden from other suppliers while giving immediate feedback before submission.',
    whatYouCanDo: [
      'View all BOM components assigned to your organization, along with their batch, life-cycle stage, deadline, current status, and latest CO2e total.',
      'Open any assigned part to enter activity numbers, pick a data source tier, select versioned emission factors, and optionally report direct greenhouse gases or refrigerant leaks.',
      'Upload supporting proof files (or attach a sample invoice) and save a Draft to finish later, or submit directly to the manufacturer and ledger.',
      'Submit a corrected revision whenever a manufacturer requests a correction or you need to update an earlier non-locked submission.',
    ],
    whatYouWillFind: [
      'An Assigned BOM Components table showing status badges, anomaly severity badges (if flagged), latest CO2e, and action buttons (Submit Data, Submit Correction, or View Locked).',
      'A dynamic submission form tailored to the product’s industry template and stage, plus any Manufacturer Comment from a prior review.',
      'A Live Calculation Preview showing the running total in kg CO2e and each line’s Activity × Factor math as you type.',
      'An Immediate Validation & Anomaly Check card (shown after submitting) and a Revision History card tracking past revisions, data-quality scores, and correction reasons.',
    ],
    howItWorks: [
      'Pick an assigned component from the top table and click Submit Data (or Submit Correction if returning to a prior submission).',
      'Choose your Data Source Tier, reporting period end date, and production output, then fill in each stage activity field and verify its emission factor.',
      'Add any direct process gas or refrigerant leakage if applicable, and upload supporting documents such as utility invoices or certificates.',
      'Check the Live Calculation Preview on the right, then click Save Draft or Submit to Manufacturer & Ledger (corrections require a brief written reason).',
    ],
    importantTerms: [
      {
        term: 'Data source tier',
        meaning:
          'How the data was collected — measured primary data, a utility bill or invoice, an IoT meter, or an estimated secondary value. Measured data scores higher in reliability.',
      },
      {
        term: 'GWP (Global Warming Potential)',
        meaning:
          'A multiplier comparing how much heat another gas traps relative to carbon dioxide. For example, methane (CH4) is 28×, nitrous oxide (N2O) is 265×, and R-134a refrigerant is 1,300×.',
      },
      {
        term: 'Deprecated factor',
        meaning:
          'An older emission factor that has been replaced by a newer version. Choosing a current active factor avoids validation warnings.',
      },
      {
        term: 'Revision',
        meaning:
          'A numbered version of your submission (Revision 1, Revision 2, and so on). Sending a correction creates a new revision without erasing earlier ones.',
      },
      {
        term: 'Locked submission',
        meaning:
          'A finalized, approved record sealed by the manufacturer for audit compliance. Locked entries can still be viewed but cannot be edited.',
      },
    ],
    roleNotes: {
      manufacturer:
        'When signed in as a Manufacturer, this portal displays only BOM components assigned internally to your own organization.',
      auditor:
        'You can inspect assigned components and submission history here for assurance checks.',
    },
  },

  review: {
    key: 'review',
    title: 'Manufacturer Review Queue',
    sectionLabel: 'Carbon Emissions · Review & Validation',
    summary:
      'This is where manufacturers review, double-check, and approve carbon data submitted by suppliers before it is finalized. It highlights data-quality scores, automatic validation checks, abnormal-emissions flags, and attached proof files so nothing slips through unchecked.',
    whatYouCanDo: [
      'Filter submissions using the five tabs (All Submissions, Pending Review, Anomalies Flagged, Needs Correction, Approved / Locked) and toggle Filter to active batch only.',
      'Select any submission to inspect its Data-Quality Score, validation checks, step-by-step calculation trace, and supporting evidence files.',
      'Click Explain this flag on an abnormal-emissions warning for a clear explanation, or click Request Evidence to ask the supplier for proof.',
      'Write a reviewer comment and move a submission through the workflow using Mark Under Review, Approve, Request Correction, Reject, or Seal & Lock Record.',
    ],
    whatYouWillFind: [
      'A quick link to Factory & Sensor Anomalies, an active-batch checkbox, and five segmented filter tabs.',
      'A left-hand list of submissions showing component name, status, supplier, batch, revision number, total CO2e, anomaly severity, and data-quality score.',
      'A right-hand inspection panel showing the Data-Quality Score breakdown (Source, Evidence, Recency, Validation out of 100) and Abnormal-Emissions Flags.',
      'Validation Engine Checks, Step-by-Step Calculation Trace (including gas breakdown), Supporting Evidence list (filename, size, and SHA-256 fingerprint), and reviewer action buttons.',
    ],
    howItWorks: [
      'Choose a filter tab — such as Pending Review or Anomalies Flagged — and click a submission on the left to open it.',
      'Review the Data-Quality Score, automatic validation checks, calculation trace, and attached evidence files.',
      'If a flag appears, click Explain this flag to understand why it fired, or click Request Evidence if more documentation is needed.',
      'Enter a comment (required when requesting a correction or rejecting) and click the matching workflow button. Once approved and finalized, click Seal & Lock Record so it can no longer be altered.',
    ],
    importantTerms: [
      {
        term: 'Draft',
        meaning:
          'A supplier has started filling in data and saved it, but has not officially sent it for review yet.',
      },
      {
        term: 'Submitted',
        meaning:
          'The supplier has sent the data and it is waiting in the queue for a reviewer to open it.',
      },
      {
        term: 'Under Review',
        meaning:
          'A reviewer has picked up the submission and is actively checking the numbers and proof files.',
      },
      {
        term: 'Needs Correction',
        meaning:
          'The reviewer found an issue or missing proof and sent the submission back to the supplier with a comment asking for a new revision.',
      },
      {
        term: 'Rejected',
        meaning:
          'The submission was turned down with an explanation because the data could not be accepted as reported.',
      },
      {
        term: 'Approved',
        meaning:
          'The reviewer confirmed the numbers, checks, and evidence look accurate and accepted the submission.',
      },
      {
        term: 'Locked',
        meaning:
          'The approved submission has been permanently sealed for audits and reporting. No further edits are allowed.',
      },
      {
        term: 'Anomaly flag',
        meaning:
          'An automatic alert raised when a reported number looks unusually high, low, or inconsistent compared to benchmarks, peers, or past batches.',
      },
    ],
    roleNotes: {
      auditor:
        'You are viewing Audit Review & Anomaly Evidence in read-only mode. You can inspect calculations, flags, and evidence files, while requesting evidence, approving, rejecting, or locking records requires a Manufacturer account.',
    },
  },

  'factory-anomalies': {
    key: 'factory-anomalies',
    title: 'Factory Anomaly Detection',
    sectionLabel: 'Carbon Emissions · Review & Validation',
    summary:
      'This page gathers unusual patterns detected automatically in your factory bills, sensor readings, and machines — grouped into six categories (A–F). It helps your team spot leaks, unexpected spikes, idle equipment wasting power, or billing mistakes quickly.',
    whatYouCanDo: [
      'Filter alerts across all six anomaly categories (High Energy Consumption, Emission Spike, Abnormal Fuel Usage, Idle Machine Consumption, Sensor Anomaly, Bill Anomaly) and by status.',
      'Open the Root Cause Checklist on any anomaly card to guide your investigation.',
      'Use Assign / Add Notes to record an owner or investigation notes right on the alert.',
      'Update an alert’s progress with Acknowledge, Resolve, or Dismiss, or click Export Anomalies CSV to download the list.',
    ],
    whatYouWillFind: [
      'Four summary cards: Total Detected, Open Alerts, Investigating, and Resolved / Dismissed.',
      'Six category filter buttons plus a status dropdown (Open, Investigating, Resolved, Dismissed).',
      'Detailed anomaly cards showing severity (Critical, High, Medium, Low), expected vs observed values, percent deviation, a plain-language explanation, and a suggested action.',
      'Inline controls for notes, root-cause checklist steps, and status transitions.',
    ],
    howItWorks: [
      'Start by checking the Open Alerts count and filtering to Open (or clicking a specific category like Emission Spike or Bill Anomaly).',
      'Read the expected vs observed comparison and explanation on a card to see how far off the reading is.',
      'Click Acknowledge to move it into Investigating, use Root Cause Checklist to check likely causes, and add investigation notes.',
      'Once fixed (or confirmed harmless), click Resolve or Dismiss so the alert is closed with an audit trail.',
    ],
    importantTerms: [
      {
        term: 'Deviation (%)',
        meaning:
          'How far the actual recorded value differs from what was expected, expressed as a percentage.',
      },
      {
        term: 'Idle machine consumption',
        meaning:
          'Power or fuel used by a machine while it is not actively producing output — often an easy source of waste to cut.',
      },
      {
        term: 'Severity level',
        meaning:
          'A priority label (Critical, High, Medium, or Low) showing how urgent or large the unusual reading is.',
      },
      {
        term: 'Alert status',
        meaning:
          'Tracks handling progress: Open (new), Investigating (being looked into), Resolved (issue addressed), or Dismissed (checked and deemed a false alarm).',
      },
    ],
  },

  scenarios: {
    key: 'scenarios',
    title: 'Scenario Modeling & Material Substitution',
    sectionLabel: 'Carbon Emissions · Emission Scenarios',
    summary:
      'This is a safe “what-if” sandbox for testing ways to lower a product batch’s carbon footprint before making real-world changes. You can try switching materials, energy sources, transport modes, or suppliers and immediately see how much carbon you would save — without altering your real ledger.',
    whatYouCanDo: [
      'Click Load Preset: Recycled Steel + Solar + Rail to try a ready-made reduction scenario right away.',
      'Build your own what-if interventions by picking a BOM component and choosing an action: switch material/energy factor, switch transport mode (Road → Rail), reduce activity/waste by a percentage, or switch supplier partner.',
      'Remove individual interventions or clear all to experiment freely.',
      'Give your scenario a title and notes, click Save Scenario, and reload any saved scenario later from the list below.',
    ],
    whatYouWillFind: [
      'Four comparison cards for the active batch: Baseline Total (and intensity), Simulated Total (and intensity), Absolute Delta per batch unit, and Reduction Achieved (% plus number of interventions).',
      'A Configure What-If Interventions form alongside the active list of changes currently being simulated.',
      'A Baseline vs Simulated Component Footprint grouped bar chart and a Per-Component Delta Breakdown table.',
      'A Saved Scenarios section displaying previously stored experiments with a Load button on each.',
    ],
    howItWorks: [
      'Select the product batch you want to test using the active batch picker in the top bar.',
      'Add one or more interventions — or click Load Preset to see a worked example.',
      'Check the four top cards, the grouped bar chart, and the delta table to see which changes give the biggest carbon reduction.',
      'When you find a promising plan, enter a title and optional notes and click Save Scenario so your team can reopen it anytime.',
    ],
    importantTerms: [
      {
        term: 'Baseline',
        meaning:
          'Your current, real carbon footprint for the selected batch before applying any hypothetical changes.',
      },
      {
        term: 'Simulated total',
        meaning:
          'The estimated carbon footprint you would get if all of your chosen what-if changes were put in place.',
      },
      {
        term: 'Delta',
        meaning:
          'The difference between the baseline number and the simulated number — showing how many kilograms of CO2e are saved (or added).',
      },
      {
        term: 'Intervention',
        meaning:
          'A single hypothetical improvement you add to a scenario, such as switching from truck to rail freight or cutting material waste by 10%.',
      },
    ],
  },

  'factory-reports': {
    key: 'factory-reports',
    title: 'Download Emission Reports',
    sectionLabel: 'Carbon Emissions · Carbon Reports',
    summary:
      'Use this page to preview, export, and archive audit-ready factory carbon emission reports in PDF, Excel, or CSV format. Every downloaded report is also saved as a reproducible snapshot so you can re-download the exact same numbers later.',
    whatYouCanDo: [
      'Choose a report scope (Entire Factory, Department, Production Stage, Machine, Product, or Date Range), pick the specific target, filter by emission scope (All, Scope 1, 2, or 3), set dates, and enter an optional custom title.',
      'Flip through all five pages of the live preview before exporting.',
      'Download a 5-Page PDF, a multi-sheet Excel (.xlsx) workbook, or a raw CSV file — or click Batch PCF & QR to switch to product-batch passport reports.',
      'Re-download any previously archived snapshot from the history list in PDF, Excel, or CSV format.',
    ],
    whatYouWillFind: [
      'Six report configuration controls (Report Scope, Target Selection, Emission Scope Filter, Start Date, End Date, Custom Title).',
      'An interactive 5-Page Live Preview: Page 1 Executive Summary (with SHA-256 chain check), Page 2 Production Stages table, Page 3 Bills & Sensors table, Page 4 Anomalies list, and Page 5 Methodology & Ledger.',
      'A Saved Reproducible Report Snapshots list showing each archived report’s title, ID, timestamp, scope, and total kg CO2e.',
    ],
    howItWorks: [
      'Choose the Report Scope, specific target (for example, one factory or production stage), emission scope filter, and date range.',
      'Optionally add a Custom Title, then click through Pages 1 to 5 in the live preview to verify every section looks right.',
      'Click Download 5-Page PDF, Download Excel (.xlsx), or CSV to export the file and automatically store a snapshot.',
      'Whenever you need an identical copy of an older report, find it in Saved Reproducible Report Snapshots and click Re-Download.',
    ],
    importantTerms: [
      {
        term: 'Report snapshot',
        meaning:
          'A frozen copy of the exact data used when you generated a report, stored so future edits do not change what you exported earlier.',
      },
      {
        term: 'SHA-256 Chain Verified',
        meaning:
          'A confirmation that the linked audit-trail fingerprints inside your ledger are intact and have not been altered.',
      },
      {
        term: 'Emission scope filter',
        meaning:
          'A filter that lets you include all emissions (Scopes 1, 2, and 3) or focus the report on just one scope.',
      },
      {
        term: 'Unit conversion',
        meaning:
          'Standard math used to put all fuel and energy entries on a matching basis (for example, 1 MWh = 1,000 kWh and 1 kL = 1,000 L).',
      },
    ],
  },

  'supply-ledger': {
    key: 'supply-ledger',
    title: 'Complete Supply Ledger',
    sectionLabel: 'Supply Ledger · Ledger Overview',
    summary:
      'This tab shows a single chronological log of every supply-chain and carbon event recorded for your business — from raw material purchases and deliveries to inventory updates and carbon approvals. Each entry is linked by a SHA-256 digital fingerprint so you can prove records have not been tampered with.',
    whatYouCanDo: [
      'Switch between the five Supply Ledger tabs (A. Product Inventory, B. Raw Materials, C. Incoming Deliveries, D. Outgoing Deliveries, E. Complete Supply Ledger).',
      'Filter events by category: All Activity, Procurement & Imports, Incoming & Outgoing, Production & Inventory, or Carbon & Approvals.',
      'Search across event types, actor names, and event details using the top search box.',
      'Click Verify SHA-256 Chain to check the integrity of all linked records, and click Inspect SHA-256 Proof on any entry to view its hashes and full JSON payload.',
    ],
    whatYouWillFind: [
      'Five shared summary cards across the top: Product Inventory, Material Procurements, Incoming Deliveries, Outgoing Deliveries, and SHA-256 Ledger Events.',
      'Category filter buttons and a Verify SHA-256 Chain button (with a green verified or red failure banner after running).',
      'A chronological timeline of event cards (newest first) showing sequence number, event type, summary, actor, timestamp, and expandable SHA-256 proof.',
    ],
    howItWorks: [
      'Use the five category buttons or the search bar to find a specific type of activity or partner.',
      'Click Inspect SHA-256 Proof on any event card to view its Event Hash, Previous Hash, and exact recorded details.',
      'Click Verify SHA-256 Chain whenever you want the app to double-check that every link in the chain matches its stored fingerprint.',
      'Switch to tabs A–D when you want to view or log inventory, procurements, incoming shipments, or outgoing dispatches.',
    ],
    importantTerms: [
      {
        term: 'Hash-chained ledger',
        meaning:
          'A log where each new record includes the digital fingerprint of the record before it, forming a chain. Changing an older record breaks the chain and gets caught immediately.',
      },
      {
        term: 'Event hash & previous hash',
        meaning:
          'The Event Hash is this entry’s unique fingerprint; the Previous Hash links it back to the entry recorded right before it.',
      },
      {
        term: 'Payload',
        meaning:
          'The full set of structured details saved inside a ledger event (such as material name, quantity, status, or customer).',
      },
      {
        term: 'Sequence number (#)',
        meaning:
          'The order number given to each ledger event as it is added, starting from the earliest record.',
      },
    ],
  },

  'supply-inventory': {
    key: 'supply-inventory',
    title: 'Product Inventory',
    sectionLabel: 'Supply Ledger · Product Records',
    summary:
      'This tab lists all finished and in-progress products your business has manufactured or keeps in stock. It helps you keep track of produced quantities, remaining available stock, warehouse locations, and production status in one place.',
    whatYouCanDo: [
      'Search inventory records by product name, SKU/code, industry category, or status.',
      'Click Record Inventory Batch (Manufacturers and Admins) to add a new stock batch, optionally linked to an existing catalog product.',
      'Update any batch’s status directly from the table (In Production, Quality Check, Ready for Dispatch, Dispatched, or Depleted).',
      'Switch to the other Supply Ledger tabs to check raw materials, deliveries, or the complete ledger.',
    ],
    whatYouWillFind: [
      'The five shared Supply Ledger KPI cards at the top, including total SKUs and available units.',
      'A Product Inventory table showing Product & Unique ID, Category, Qty Produced, Available Stock, Production Date, Warehouse, and Status.',
      'An inline Update status dropdown for Manufacturers and Admins.',
    ],
    howItWorks: [
      'Review the table (or type in the search bar) to check current stock levels and warehouse locations.',
      'When a new batch is made, click Record Inventory Batch, optionally pick a catalog product to auto-fill its name and SKU, enter quantities and warehouse, and submit.',
      'As goods move through production and inspection, update the status dropdown on that row — each change is logged in the ledger.',
      'When you later dispatch units in Outgoing Deliveries, available stock is automatically deducted here.',
    ],
    importantTerms: [
      {
        term: 'SKU (Stock Keeping Unit)',
        meaning:
          'A unique code that identifies a specific product or stock batch so it is never confused with another item.',
      },
      {
        term: 'Available stock',
        meaning:
          'The number of units currently sitting in inventory and ready to be shipped, after subtracting outgoing dispatches.',
      },
      {
        term: 'Depleted',
        meaning:
          'A status indicating that all units from that inventory batch have been used or dispatched.',
      },
      {
        term: 'Automatic stock deduction',
        meaning:
          'When you dispatch a shipment in the Outgoing Deliveries tab, the shipped quantity is subtracted from available stock automatically.',
      },
    ],
    roleNotes: {
      auditor:
        'You can inspect product inventory in read-only mode. Adding batches or changing statuses requires a Manufacturer or Admin account.',
      supplier:
        'You are viewing inventory records in read-only mode. Only Manufacturers and Admins can add batches or update statuses.',
    },
  },

  'supply-procurement': {
    key: 'supply-procurement',
    title: 'Raw Materials & Supplier Records',
    sectionLabel: 'Supply Ledger · Supplier Records',
    summary:
      'This tab tracks your registered supplier partners alongside every raw material purchase and import. It keeps clear records of where materials came from, whether they were imported, and which product or BOM part they feed into.',
    whatYouCanDo: [
      'Browse the Registered Supplier Partners cards to see each partner’s industry, region, and count of procurements and deliveries.',
      'Click Open Supplier Activity Portal to jump to component-level carbon submissions.',
      'Click Log Material Procurement (Manufacturers and Admins) to record a new domestic or imported material purchase, linked to a supplier and product.',
      'Search procurement rows by material name, supplier, origin country, or linked product.',
    ],
    whatYouWillFind: [
      'The five shared Supply Ledger KPI cards, including total procurements and how many are international imports.',
      'A Registered Supplier Partners grid showing each verified supplier and its linked counts.',
      'A Raw Material Procurement & Import Sources table showing Material & Grade (with PO reference), Quantity, Supplier, Origin & Import Details, Purchase / Arrival dates, and Linked Product / BOM.',
    ],
    howItWorks: [
      'Scan the Registered Supplier Partners cards at the top to see who supplies your materials.',
      'Search or scroll the procurement table to trace a material’s grade, origin country, import details, and arrival date.',
      'To add a new purchase, click Log Material Procurement, fill in material, quantity, supplier, origin, mark whether it is imported, link a product, and save.',
      'Each saved purchase is automatically written to the SHA-256 Supply Ledger.',
    ],
    importantTerms: [
      {
        term: 'Procurement',
        meaning:
          'The process of purchasing raw materials or components from a supplier for use in manufacturing.',
      },
      {
        term: 'PO (Purchase Order) reference',
        meaning:
          'The unique order number given to a buyer-supplier purchase agreement for tracking and billing.',
      },
      {
        term: 'Origin country & import details',
        meaning:
          'Where a raw material was produced and whether it arrived domestically or via international import and customs clearance.',
      },
      {
        term: 'Linked BOM',
        meaning:
          'The specific product and part inside your Bill of Materials where that purchased raw material is used.',
      },
    ],
    roleNotes: {
      auditor:
        'You can inspect supplier partners and procurement history in read-only mode. Logging new procurements requires a Manufacturer or Admin account.',
      supplier:
        'You are viewing procurement records in read-only mode. Only Manufacturers and Admins can log new material procurements.',
    },
  },

  'supply-incoming': {
    key: 'supply-incoming',
    title: 'Incoming Deliveries',
    sectionLabel: 'Supply Ledger · Incoming Deliveries',
    summary:
      'This tab monitors raw materials and supplier shipments heading into your facility or already received. It tracks routes, carriers, delivery status, and the estimated shipping carbon emissions for each incoming trip.',
    whatYouCanDo: [
      'Search incoming deliveries by item name, supplier, tracking reference, or origin location.',
      'Click Log Incoming Delivery (Manufacturers and Admins) to record a new inbound shipment with transport mode, carrier, distance, and tracking number.',
      'Change an incoming shipment’s status inline (In Transit, Delivered, or Delayed) to keep operations and alerts up to date.',
    ],
    whatYouWillFind: [
      'The five shared Supply Ledger KPI cards, noting how many incoming deliveries are currently delayed (or whether all are on schedule).',
      'An Incoming Deliveries table showing Material / Item (with category and tracking reference), Supplier, Qty Received, Origin → Destination, Delivery Date, Transport & CO2e (mode, carrier, distance km, estimated kg CO2e), and Status.',
    ],
    howItWorks: [
      'Check the table to see which supplier shipments are In Transit, Delivered, or Delayed.',
      'When a new inbound shipment is scheduled or arrives, click Log Incoming Delivery and enter supplier, item, quantity, route, transport mode, carrier, and distance.',
      'The app automatically estimates the freight carbon emissions in kg CO2e and records the shipment in the ledger.',
      'Update the status dropdown as the shipment progresses — marking a delivery Delayed surfaces an alert on the Home screen.',
    ],
    importantTerms: [
      {
        term: 'Transport mode',
        meaning:
          'How the goods travel — Heavy Road Freight, Electric Rail Freight, Ocean + Road Container, or Cold-Chain Reefer (refrigerated). Each mode emits a different amount of carbon per kilometre.',
      },
      {
        term: 'Freight CO2e',
        meaning:
          'The estimated greenhouse gas emissions released while moving a shipment from its origin to its destination.',
      },
      {
        term: 'Cold-chain reefer',
        meaning:
          'A temperature-controlled, refrigerated truck or container used for goods that must stay chilled or frozen during transit.',
      },
      {
        term: 'Tracking reference',
        meaning:
          'A short carrier or shipment ID used to locate a specific delivery.',
      },
    ],
    roleNotes: {
      auditor:
        'You can inspect incoming deliveries and estimated freight emissions in read-only mode.',
      supplier:
        'You can view incoming deliveries in read-only mode. Only Manufacturers and Admins can log shipments or change delivery statuses.',
    },
  },

  'supply-outgoing': {
    key: 'supply-outgoing',
    title: 'Outgoing Deliveries',
    sectionLabel: 'Supply Ledger · Outgoing Deliveries',
    summary:
      'This tab tracks finished products shipped out to your customers or receiving businesses. Dispatching a shipment here automatically deducts the quantity from your Product Inventory, calculates estimated shipping emissions, and writes a permanent ledger entry.',
    whatYouCanDo: [
      'Search outgoing shipments by product name, customer name, destination, or tracking reference.',
      'Click Dispatch Product Shipment (Manufacturers and Admins, when inventory exists) to send finished stock to a customer.',
      'Update any outgoing shipment’s status inline between Pending, In Transit, and Delivered.',
    ],
    whatYouWillFind: [
      'The five shared Supply Ledger KPI cards, showing total outgoing deliveries and how many have been delivered.',
      'An Outgoing Deliveries table displaying Product & Tracking (with SKU), Qty, Customer / Receiving Business (and region), Destination, Dispatch Date, Transport & CO2e (mode, carrier, distance km, estimated kg CO2e), and Status.',
    ],
    howItWorks: [
      'Confirm you have available stock in Product Inventory (Tab A), then click Dispatch Product Shipment here.',
      'Choose the inventory batch, quantity to ship, customer name, region, destination, dispatch date, transport mode, carrier, and distance.',
      'Submit to record the dispatch — available stock is deducted automatically and a SHA-256 ledger event is appended.',
      'Update the status dropdown from Pending to In Transit and Delivered as the order reaches the customer.',
    ],
    importantTerms: [
      {
        term: 'Dispatch',
        meaning:
          'Officially sending finished products out of your warehouse or factory to a customer or receiving partner.',
      },
      {
        term: 'Stock deduction',
        meaning:
          'Reducing your remaining Available Stock in Product Inventory by the exact number of units shipped out.',
      },
      {
        term: 'Delivery status',
        meaning:
          'Shows whether an outgoing order is Pending (preparing to leave), In Transit (on the way), or Delivered (arrived at the customer).',
      },
      {
        term: 'Estimated transport CO2e',
        meaning:
          'The calculated carbon emissions for the outbound trip based on weight, distance travelled, and transport mode.',
      },
    ],
    roleNotes: {
      auditor:
        'You can inspect outgoing deliveries and transport emissions in read-only mode.',
      supplier:
        'You can view outgoing deliveries in read-only mode. Only Manufacturers and Admins can dispatch shipments or update statuses.',
    },
  },

  ledger: {
    key: 'ledger',
    title: 'Immutable Carbon Ledger Explorer',
    sectionLabel: 'Supply Ledger · Product Traceability',
    summary:
      'This page lets you inspect the full append-only cryptographic audit trail behind your carbon and supply-chain records. Every submission, correction, approval, and lock event is sealed and chained with SHA-256 hashes so you or an auditor can verify that history has never been silently altered.',
    whatYouCanDo: [
      'Toggle between All Events and Active Batch to focus on the product batch selected in the top bar.',
      'Click Verify Integrity to recompute every SHA-256 hash and check that no record has been tampered with.',
      'Copy any Event, Payload, or Previous SHA-256 hash to your clipboard with one click.',
      'Click Inspect Hashes & Payload on any event card to expand its underlying JSON data (or see a red mismatch comparison if tampering is detected).',
    ],
    whatYouWillFind: [
      'An All Events / Active Batch toggle and the Verify Integrity button.',
      'A Verification Banner showing Chain Integrity Passed (verified/total events) or Chain Integrity Failed (isolating the first broken event).',
      'A linked vertical timeline of event cards showing sequence number, event type, batch and component, actor, timestamp, three hash boxes, and an expandable proof viewer.',
    ],
    howItWorks: [
      'Choose All Events to inspect the entire chain or Active Batch to narrow down to one product run.',
      'Click Verify Integrity to have the browser recalculate every fingerprint from scratch and verify every link.',
      'If everything matches, cards show a green Valid marker; if a record was altered, it shows Broken Hash with expected vs stored hashes.',
      'Expand Inspect Hashes & Payload on any event to review the exact saved record details.',
    ],
    importantTerms: [
      {
        term: 'Immutable / append-only',
        meaning:
          'New records can only be added to the end of the log — existing entries cannot be edited or erased. Corrections create brand-new entries.',
      },
      {
        term: 'SHA-256',
        meaning:
          'A widely trusted mathematical algorithm that turns any data into a 64-character fingerprint. Even a tiny change produces a completely different fingerprint.',
      },
      {
        term: 'Payload hash',
        meaning:
          'The fingerprint of the actual content inside an event (such as reported CO2e, supplier, or status).',
      },
      {
        term: 'Previous event hash',
        meaning:
          'A link pointing to the fingerprint of the event right before it, locking the entire timeline together.',
      },
      {
        term: 'Broken hash',
        meaning:
          'A warning showing that a stored fingerprint no longer matches the current content of an event, signaling possible tampering.',
      },
    ],
    roleNotes: {
      supplier:
        'To protect partner confidentiality, events belonging to other suppliers appear with masked names and redacted payloads while still keeping the hash chain verifiable.',
    },
  },

  reports: {
    key: 'reports',
    title: 'Carbon Footprint Reports & QR Passport',
    sectionLabel: 'Supply Ledger · QR Product Passport',
    summary:
      'This page creates a complete, printable Product Carbon Footprint (PCF) declaration and a scannable public QR code for the currently selected batch. It follows ISO 14067 / GHG Protocol principles and lets buyers or regulators scan the QR code to see verified summary data without logging in.',
    whatYouCanDo: [
      'Switch the active product batch in the top bar to generate its declaration and QR passport.',
      'Download Components CSV, Ledger CSV (for that batch), or a full JSON Package containing the rollup, ledger events, and integrity check.',
      'Click Print / Save PDF to print a clean report (navigation controls are automatically hidden when printing).',
      'Click Open Public Passport to preview the exact public page someone sees when scanning the QR code.',
    ],
    whatYouWillFind: [
      'A Public Product Passport QR Code card with a scannable QR image, the /passport/ link path, and a preview button.',
      'A printable declaration header with product name, batch code, industry, SKU, declared mass, production date, generated date, and live Ledger Integrity status.',
      'Four Executive Summary cards: Total Cradle-to-Gate emissions, Intensity Factor (kg/kg), BOM Completeness (%), and Data Quality Avg (/100).',
      'Four report sections: 1. Bill of Materials & Recursive Roll-Up table, 2. Reproducible Calculation Traces, 3. Emission Hotspots, and 4. Anomaly & Ledger Summary.',
    ],
    howItWorks: [
      'Select the product batch you want to report on using the active batch dropdown in the top bar.',
      'Review the four Executive Summary cards and confirm the Ledger Integrity status reads SHA-256 Verified.',
      'Scroll through sections 1–4 of the declaration to double-check component totals, traces, hotspots, and any open flags.',
      'Export the files you need (CSV, JSON, or Print / Save PDF), or share the QR code and click Open Public Passport to inspect what external viewers see.',
    ],
    importantTerms: [
      {
        term: 'PCF (Product Carbon Footprint)',
        meaning:
          'The total greenhouse gas emissions caused by making one unit of a specific product.',
      },
      {
        term: 'Cradle-to-gate',
        meaning:
          'Emissions counted from extracting raw materials (“cradle”) through manufacturing up to the moment the finished product leaves the factory (“gate”).',
      },
      {
        term: 'ISO 14067 / GHG Protocol',
        meaning:
          'Widely recognized international standards that set consistent rules for measuring and reporting product carbon footprints.',
      },
      {
        term: 'Digital Product Passport (QR)',
        meaning:
          'A scannable public web summary attached to a product batch showing key footprint and verification facts while hiding private supplier details.',
      },
    ],
  },

  'business-profile': {
    key: 'business-profile',
    title: 'Business Profile',
    sectionLabel: 'Account',
    summary:
      'This page keeps all of your organization’s registered company information, headquarters address, account details, and live operational and carbon totals in one place. You can update editable contact details and your company logo anytime while sensitive system-managed fields stay locked.',
    whatYouCanDo: [
      'Click Edit Profile to update your company name, industry, email, contact number, website, description, and address fields, then click Save Changes or Cancel.',
      'Upload, replace, or remove your company logo (PNG, JPEG, or WebP, up to 512 KB) while in edit mode.',
      'Click any of the seven cards in Business Operations Overview to jump directly to that workspace section.',
      'Click View Carbon Dashboard to inspect full charts and breakdowns, or click Retry sync if a cached-profile notice appears.',
    ],
    whatYouWillFind: [
      'A Profile Overview card displaying your logo (or initials), company name, industry, organization type, registration ID, account status, and location.',
      'Business Information (with locked Registration ID and Date of Registration) and Business Address cards.',
      'A read-only, system-managed Business Account Details card (Account ID, login email, creation date, last login, verification status, and role/title).',
      'Seven clickable Business Operations Overview cards (Total Products, Raw Materials, Suppliers, Incoming/Outgoing Deliveries, Carbon Records, Total Emissions Recorded) and a Carbon Monitoring Summary (total kg/tonnes CO2e, Scopes 1–3, record count, and most recent entry).',
    ],
    howItWorks: [
      'Review your company info, address, and account details to make sure everything is current.',
      'If something needs updating, click Edit Profile at the top right, edit the allowed fields or upload a logo, and click Save Changes.',
      'Use the Business Operations Overview cards as quick shortcuts into products, procurements, deliveries, or carbon records.',
      'Check the Carbon Monitoring Summary at the bottom for a quick total of your Scope 1, 2, and 3 emissions and latest entry.',
    ],
    importantTerms: [
      {
        term: 'System-managed fields',
        meaning:
          'Locked details — such as your Account ID, login email, Registration ID, and registration date — kept read-only to protect account integrity and audit trails.',
      },
      {
        term: 'Account & verification status',
        meaning:
          'Shows whether your business workspace is Active and Verified (or pending review) for participating in the supply-chain ledger.',
      },
      {
        term: 'Cumulative CO2e footprint',
        meaning:
          'The combined total of all active BOM submissions and factory calculations recorded for your account across Scopes 1, 2, and 3.',
      },
      {
        term: 'Locally cached profile',
        meaning:
          'A temporary saved copy shown on screen if the live server cannot be reached; click Retry sync to refresh when connected.',
      },
    ],
  },

  'account-settings': {
    key: 'account-settings',
    title: 'Profile & Settings Menu',
    sectionLabel: 'Account & Preferences',
    summary:
      'Instead of a separate settings page, your account controls and workspace preferences live right inside the Profile & Settings menu at the bottom of the left sidebar. From here you can switch workspace accounts, open your profile or admin tools, change appearance, restart the guided tour, or sign out.',
    whatYouCanDo: [
      'Switch between available workspace accounts and roles using the Switch Workspace Account dropdown.',
      'Open Business Profile, Admin Console (Admin role only), or System Architecture.',
      'Start the step-by-step Guided Tour or switch between Light Appearance and Dark Appearance.',
      'Click Reset Demo Data to restore the sample dataset to its starting state, or click Sign Out to return to the login screen.',
    ],
    whatYouWillFind: [
      'Your signed-in name, organization name, and current role at the top of the menu.',
      'A Switch Workspace Account selector listing demo users grouped by role (Manufacturer, Supplier, Auditor, Admin).',
      'Quick action links: Business Profile, Admin Console (for Admins), System Architecture, Guided Tour, Light/Dark Appearance, Reset Demo Data, and Sign Out.',
    ],
    howItWorks: [
      'Click your name card at the bottom of the left sidebar to open the Profile & Settings menu.',
      'Pick a setting — for example toggle Light/Dark Appearance, launch the Guided Tour, or switch accounts to see another role’s view.',
      'If you tested changes or the tamper demo and want a clean slate, click Reset Demo Data.',
      'Click anywhere outside the menu to close it without changing anything.',
    ],
    importantTerms: [
      {
        term: 'Workspace role',
        meaning:
          'Your permission level in CapAndTrace (Manufacturer, Supplier, Auditor, or Admin), which controls which pages you can see and what actions you can take.',
      },
      {
        term: 'Guided Tour',
        meaning:
          'An interactive banner walkthrough that steps you across the core CapAndTrace workflow using sample data.',
      },
      {
        term: 'Reset Demo Data',
        meaning:
          'Clears temporary edits in the demo workspace and restores the original built-in products, bills, submissions, and verified ledger.',
      },
    ],
  },

  admin: {
    key: 'admin',
    title: 'Admin Console',
    sectionLabel: 'Settings',
    summary:
      'The Admin Console is the control panel for platform administrators. Across five tabs, it manages the shared rules that keep carbon calculations fair and accurate — emission factors, industry templates, anomaly thresholds, organizations and users, and the system activity log.',
    whatYouCanDo: [
      'Emission Factors tab: publish new versioned emission factors, deprecate or restore older ones, and optionally supersede an earlier factor.',
      'Industry Templates tab: inspect any industry’s stages and fields, add new custom supplier input fields, or remove existing fields.',
      'Validation & Anomaly Thresholds tab: adjust the eight numeric rules that control deviation alerts, spike checks, required evidence thresholds, and sanity ceilings.',
      'Organizations & Users tab: onboard a new Supplier, Manufacturer, or Auditor organization together with its primary user.',
      'Activity Log & Tamper Demo tab: review the system audit log and optionally simulate tampering with a stored ledger payload to test integrity detection.',
    ],
    whatYouWillFind: [
      'Five tabs at the top: Emission Factors, Industry Templates, Validation & Anomaly Thresholds, Organizations & Users, and Activity Log & Tamper Demo.',
      'The Versioned Emission Factor Library table (showing code, region, source, version, kg CO2e/unit, Active/Deprecated status) alongside a publish form.',
      'An Industry Template stage viewer and field editor, plus an eight-field threshold configuration form.',
      'An Organizations & Demo Users table, an onboarding form, the Tamper Demo card, and the System Activity Log table (timestamp, actor, action, summary).',
    ],
    howItWorks: [
      'Select the tab for the setting you want to update.',
      'When updating an emission factor, publish a new version and mark the old one deprecated so historical calculations remain reproducible.',
      'When adjusting anomaly thresholds, save your changes — they apply immediately to all new submissions.',
      'To test tamper detection, open Activity Log & Tamper Demo, click Tamper Stored Ledger Payload, then switch to Product Traceability and click Verify Integrity (use Reset Demo Data in Profile & Settings afterward to restore the clean chain).',
    ],
    importantTerms: [
      {
        term: 'Versioned emission factor',
        meaning:
          'A multiplier tagged with a version number (like v1.0 or v2.0) and source so past reports always keep the exact factor that was active at the time.',
      },
      {
        term: 'Deprecate / restore',
        meaning:
          'Retiring an outdated factor so new submissions avoid it (without deleting it from old records), or bringing it back to active status.',
      },
      {
        term: 'Anomaly threshold',
        meaning:
          'A cutoff percentage or limit that tells the system when a reported emission number is unusual enough to raise a warning or critical flag.',
      },
      {
        term: 'Tamper Demo',
        meaning:
          'A safe demonstration tool that intentionally edits a stored ledger payload in local storage without updating its SHA-256 hash so you can watch Verify Integrity catch it.',
      },
    ],
  },

  architecture: {
    key: 'architecture',
    title: 'System Architecture',
    sectionLabel: 'Settings',
    summary:
      'This read-only reference page explains how CapAndTrace is built under the hood and how its prototype modules map to a full production setup. It is especially helpful for engineers, auditors, or reviewers who want to understand where calculations, storage, and APIs fit together.',
    whatYouCanDo: [
      'Read how each prototype layer (frontend, domain services, storage, and evidence hashing) maps to a production architecture.',
      'Inspect the Service-to-REST API Contract table showing HTTP methods, planned /api/v1/* endpoints, and the matching TypeScript service functions.',
    ],
    whatYouWillFind: [
      'Four mapping cards: Frontend (React → Next.js), Services → NestJS / FastAPI, Storage → PostgreSQL + Redis, and Evidence → S3 + KMS Signing.',
      'A Service-to-REST API Contract table covering eight endpoint groups (products, BOM, submissions, rollup, workflow transitions, ledger verify, scenarios, and public passports).',
    ],
    howItWorks: [
      'Scan the four top cards for a quick picture of how the browser prototype translates to scalable cloud services.',
      'Check the API table below to see which domain engine handles each feature — such as calculation, roll-up, validation, anomaly detection, or SHA-256 verification.',
      'Because this is a documentation-only screen, nothing here changes your live data.',
    ],
    importantTerms: [
      {
        term: 'REST API endpoint',
        meaning:
          'A standardized web address (such as /api/v1/products) that lets the user interface send and receive data from a backend server.',
      },
      {
        term: 'SSR (Server-Side Rendering)',
        meaning:
          'Building a web page on the server before sending it to the browser, useful for fast, shareable public pages like QR product passports.',
      },
      {
        term: 'localStorage',
        meaning:
          'Built-in browser storage used by the prototype to remember your demo workspace data on your device between refreshes.',
      },
      {
        term: 'KMS / HSM signing',
        meaning:
          'Dedicated cloud security hardware or services that digitally sign and protect cryptographic keys in a production environment.',
      },
    ],
  },

  'login-signin': {
    key: 'login-signin',
    title: 'Business Sign In',
    sectionLabel: 'Getting Started',
    summary:
      'Welcome to CapAndTrace. This is the sign-in screen where you log into your company’s private workspace to track carbon emissions and supply-chain records. Each business sees only its own data, and you can also explore right away using built-in demo accounts or public QR passports.',
    whatYouCanDo: [
      'Sign in with a registered Business Email and Passcode using the Sign In tab.',
      'Switch to the Register Business tab to create a new Manufacturer or Supplier workspace.',
      'Pick any Registered Demo Business on the right and click Fill Credentials or Quick Sign In to try the app as a Manufacturer, Supplier, Auditor, Admin, or Public Viewer.',
      'Click Start Guided Tour for a walkthrough, toggle Light/Dark mode, or open a sample Public QR Product Passport without signing in.',
    ],
    whatYouWillFind: [
      'The top header with a Light/Dark theme toggle, this Page Guide button, and a Start Guided Tour button.',
      'A Sign In / Register Business card on the left with Business Email and Passcode fields.',
      'A Registered Demo Businesses & Roles directory on the right explaining what each role can do.',
      'Public QR Product Passport quick links (such as EV-2026-B01 and FOOD-2026-B01) at the bottom.',
    ],
    howItWorks: [
      'Enter your registered Business Email and Passcode and submit — or click Quick Sign In on any demo business card to explore instantly.',
      'Choose a role that fits what you want to see (for example, Manufacturer for the full dashboard, or Supplier for component data submission).',
      'If you are brand new to the app, click Start Guided Tour in the top right for a guided step-by-step introduction.',
    ],
    importantTerms: [
      {
        term: 'Tenant isolation',
        meaning:
          'A privacy barrier ensuring every registered business can only view and edit its own records — never another company’s private data.',
      },
      {
        term: 'Salted SHA-256 verification',
        meaning:
          'A secure way of checking your passcode by combining it with a unique random value (“salt”) and turning it into a one-way fingerprint instead of comparing plain text.',
      },
      {
        term: 'Demo account',
        meaning:
          'A pre-built sample company with realistic products, bills, and ledger history so you can explore CapAndTrace safely.',
      },
      {
        term: 'Public QR Product Passport',
        meaning:
          'A publicly viewable batch carbon summary page that anyone can open without an account or password.',
      },
    ],
  },

  'login-register': {
    key: 'login-register',
    title: 'Register Business',
    sectionLabel: 'Getting Started',
    summary:
      'Use this form to create a new business account and private workspace in CapAndTrace. Once registered, your company gets its own isolated environment tailored to your role and industry sector.',
    whatYouCanDo: [
      'Choose whether you are registering as a Manufacturer or a Supplier.',
      'Enter your Business Name, Industry Sector (7 supported industries), Region, optional Registration ID, Primary Contact Name, Business Email, and Passcode (at least 6 characters).',
      'Switch back to the Sign In tab anytime, or explore using one of the Registered Demo Businesses or the Guided Tour.',
    ],
    whatYouWillFind: [
      'A Sign In / Register Business tab switcher at the top of the card.',
      'The registration form with company details (name, role, industry, region, registration ID) and primary user login fields (contact name, email, passcode).',
      'Inline error feedback if an email is already taken or a required field is incomplete.',
      'The Registered Demo Businesses directory and Public QR Product Passport links for quick exploration.',
    ],
    howItWorks: [
      'Select the Register Business tab and enter your organization’s name, role (Manufacturer or Supplier), industry sector, and region.',
      'Optionally add your official Business Registration ID, then fill in the primary contact’s full name, business email, and a passcode of at least 6 characters.',
      'Submit the form to create your organization and sign directly into your new workspace.',
      'You can add more company details (like your address, website, phone number, and logo) later on the Business Profile page.',
    ],
    importantTerms: [
      {
        term: 'Manufacturer role',
        meaning:
          'A company that builds finished products, manages Bills of Materials, logs factory bills, reviews supplier submissions, and tracks inventory and deliveries.',
      },
      {
        term: 'Supplier role',
        meaning:
          'A partner company that supplies raw materials or parts and submits activity data and evidence for the components assigned to it.',
      },
      {
        term: 'Industry sector',
        meaning:
          'Your company’s primary field (Automotive, Electronics, Mining, Food & Agriculture, Textiles, Construction, or Chemicals), used to match default templates.',
      },
      {
        term: 'Registration ID',
        meaning:
          'Your company’s official registration or identification code (optional during sign-up and shown read-only in your Business Profile).',
      },
    ],
  },

  'public-passport': {
    key: 'public-passport',
    title: 'Public Digital Product Passport',
    sectionLabel: 'Public View',
    summary:
      'This is a public, easy-to-read carbon summary page for a single product batch — no login required. It is designed for customers, buyers, or regulators who scan a product’s QR code to check its verified carbon footprint and declared materials while keeping confidential business details private.',
    whatYouCanDo: [
      'Inspect the product’s carbon intensity, total emissions per unit, verification status, and declared material categories.',
      'Scan or share the displayed QR code linking directly to this batch’s passport URL.',
      'Click any batch code under Switch public batch at the bottom to view another available product passport.',
      'Click Back to Workspace (or Return to CapAndTrace) to go back to the main application.',
    ],
    whatYouWillFind: [
      'Product header showing industry, batch code, product name, report date, declared unit mass (kg), and QR code.',
      'Two main highlight boxes: Product Carbon Intensity (kg CO2e per kg, plus total kg CO2e per unit) and Verification Status.',
      'A Material Categories Declared list (for example, the broad material types inside the product).',
      'A privacy notice confirming that supplier identities, commercial pricing, and proprietary process settings are excluded.',
    ],
    howItWorks: [
      'Open this page by scanning a product’s QR code, clicking a public batch link on the sign-in screen, or clicking Open Public Passport from the Reports page.',
      'Check the Verification Status first to see how much of the batch’s parts have been reported and approved.',
      'Read the Product Carbon Intensity to compare emissions per kilogram against similar products.',
      'Use Switch public batch at the bottom if you want to compare another sample product.',
    ],
    importantTerms: [
      {
        term: 'Product carbon intensity (kg CO2e/kg)',
        meaning:
          'Average greenhouse gas emissions produced per kilogram of the finished product — making it easy to compare items of different sizes.',
      },
      {
        term: 'Verified',
        meaning:
          '100% of assigned BOM components have been reported and approved, with zero critical anomalies open.',
      },
      {
        term: 'Partially verified',
        meaning:
          'Some components have been reported (the exact percentage is shown), while others are still pending reporting or approval.',
      },
      {
        term: 'Unverified',
        meaning:
          'No component emissions data has been reported yet for this batch.',
      },
      {
        term: 'Traceability token',
        meaning:
          'The unique public code in the web address and QR code that points to this exact product batch without exposing private account IDs.',
      },
    ],
  },
};

const SUPPLY_TAB_GUIDE_MAP: Record<SupplyModuleTab, PageGuideKey> = {
  ledger: 'supply-ledger',
  inventory: 'supply-inventory',
  procurement: 'supply-procurement',
  incoming: 'supply-incoming',
  outgoing: 'supply-outgoing',
};

/**
 * Resolves the guide key for the page actually rendered to the user,
 * mirroring the role-based fallback routes in App.tsx.
 */
export function resolvePageGuideKey(
  activeView: NavView,
  supplyLedgerTab: SupplyModuleTab,
  role?: Role
): PageGuideKey {
  if (activeView === 'passport') return 'public-passport';
  if (activeView === 'supply-chain-ledger') {
    return SUPPLY_TAB_GUIDE_MAP[supplyLedgerTab] ?? 'supply-ledger';
  }
  if ((activeView === 'review' || activeView === 'reports') && role === 'supplier') {
    return 'supplier';
  }
  if (activeView === 'admin' && role !== 'admin') {
    return 'business-home';
  }
  return activeView;
}
