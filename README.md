# CapAndTrace — Industrial Supply Chain & Scope 3 Carbon Ledger

[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL Schema](https://img.shields.io/badge/PostgreSQL-Reference_DDL-4169E1?logo=postgresql&logoColor=white)](database/schema/001_initial_schema.sql)
[![Gemini API](https://img.shields.io/badge/Google_GenAI-Gemini-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)

**CapAndTrace** is a full-stack industrial carbon accounting, factory utility/sensor monitoring, and supply-chain traceability platform. It enables manufacturers, multi-tier suppliers, and independent auditors to measure, validate, trace, and report **Scope 1, Scope 2, and Scope 3** greenhouse gas emissions alongside physical material movements, backed by an append-only **SHA-256 hash-chained ledger** and scannable **QR Product Passports**.

---

## Table of Contents

1. [Project Introduction](#1-project-introduction)
2. [Key Features](#2-key-features)
3. [Technology Stack](#3-technology-stack)
4. [System Architecture](#4-system-architecture)
5. [Application Workflow](#5-application-workflow)
6. [Database Design](#6-database-design)
7. [Installation and Setup](#7-installation-and-setup)
8. [Project Folder Structure](#8-project-folder-structure)
9. [API Documentation](#9-api-documentation)
10. [Screenshots and Application Preview](#10-screenshots-and-application-preview)
11. [Future Enhancements](#11-future-enhancements)
12. [Project Advantages and Impact](#12-project-advantages-and-impact)
13. [Contributing and License](#13-contributing-and-license)

---

## 1. Project Introduction

### What CapAndTrace Solves
Industrial manufacturers frequently face fragmented carbon reporting: factory utility bills sit in accounting silos, sub-meter readings are stored in disconnected spreadsheets, supplier emissions rely on coarse spend-based averages, and material provenance lives in separate ERP or logistics tools. Because **Scope 3** upstream and downstream supply-chain emissions account for the majority of an industrial product's life-cycle footprint, missing component-level evidence or unverified supplier numbers undermines regulatory reporting (such as ISO 14067 Product Carbon Footprints and EU Digital Product Passports).

CapAndTrace unifies **carbon accounting** and **supply-chain custody** in a single platform:
- Converts supplier activity data, factory utility bills, and IoT/CSV sensor readings into **kg CO2e** using versioned emission factors and IPCC AR5/AR6 Global Warming Potential (GWP100) multipliers.
- Rolls component emissions recursively up through multi-tier **Bills of Materials (BOMs)** to compute batch totals and product carbon intensity (`kg CO2e / kg`).
- Flags abnormal submissions, duplicate bills, and machine/stage consumption spikes before data is locked.
- Links every carbon calculation, approval transition, procurement order, inventory update, and shipment dispatch into a tamper-evident **SHA-256 hash-chained ledger**.

### Target Users
- **Manufacturers**: Track multi-factory Scope 1/2/3 footprints, manage BOM hierarchies, procure raw materials, monitor inventory, review supplier submissions, run reduction scenarios, and publish QR Product Passports.
- **Tier-1 & Tier-2 Suppliers / Logistics Providers**: Access strictly tenant-isolated component assignments, submit primary activity data with SHA-256 hashed evidence attachments, and resolve correction requests.
- **Independent Auditors**: Inspect read-only calculation traces, factor versions, anomaly evidence, and cryptographic ledger chain integrity across batches and facilities.
- **Platform Administrators**: Maintain versioned emission factors, configure industry templates and anomaly thresholds, onboard organizations, and verify ledger tamper resilience.
- **Public / Downstream Buyers**: Scan QR Product Passports at `/passport/:token` to view non-confidential batch carbon intensity, material makeup, and verification status without signing in.

---

## 2. Key Features

CapAndTrace organizes all operational workflows under two primary navigation domains—**Carbon Emissions** and **Supply Ledger**—plus a **Profile & Settings** governance menu.

### A. Carbon Emission Monitoring

- **Scope 1, Scope 2, and Scope 3 Accounting**:
  - Classifies direct stationary/mobile fuel combustion (`Diesel`, `Petrol`, `Natural Gas`, `LPG`, `Other Fuel`) as **Scope 1**, purchased grid electricity (`Electricity`) as **Scope 2**, and upstream BOM components, raw-material procurement, logistics freight, and `Water` / indirect inputs as **Scope 3**.
  - Converts non-CO2 greenhouse gases using IPCC GWP100 factors (`CO2 = 1`, `CH4 = 28`, `N2O = 265`, `R-134a = 1300`, `R-410A = 2088`, `R-404A = 3922`).
- **Recursive BOM Emissions Roll-Up**:
  - Computes component-to-product footprints recursively across parent/child BOM edges (`rollupBatchEmissions` in `frontend/src/services/rollupEngine.ts`), computing batch `totalCo2eKg`, `intensityKgCo2ePerKg`, completion percentage, data quality score, stage breakdown, supplier contribution, and emission hotspots.
- **Factory Utility Bill Upload & Automated Extraction (`UploadBillsPage`)**:
  - Supports **PDF, JPG, JPEG, PNG, CSV, and XLSX** uploads (up to 15 MB) assigned to specific factories, departments, production stages, and machines.
  - Tabular **CSV/XLSX** bills are parsed server-side via `ExcelJS`. **PDF and image** bills use server-side **Gemini multimodal structured extraction** (`gemini-4-hydrogen`) when `GEMINI_API_KEY` is configured, falling back gracefully to manual verification when offline or unconfigured.
  - Performs SHA-256 file hashing, period/invoice duplicate detection, automatic unit normalization (`MWh`/`Wh` to `kWh`, `kL`/`gal` to `L`, `ft³`/`CCF`/`MMBtu` to `m³`, `L` to `kg` for LPG), double-counting prevention, and non-destructive reversal/correction ledger entries.
- **Industrial Sensor Data Ingestion & Monitoring (`SensorMonitoringPage`)**:
  - Parses batch **CSV, XLSX, and JSON** sensor telemetry files, validates timestamps and numeric values, detects reading gaps or quality anomalies, avoids double-counting against utility bills, and exposes a REST IoT ingestion endpoint (`POST /api/factory/iot/ingest`) with device API key validation and a built-in sandbox tester.
- **Production-Wise Intensity & Anomaly Detection (`ProductionAnalysisPage`, `ReviewQueuePage`, `FactoryAnomaliesPage`)**:
  - Tracks production output alongside stage-level emissions to compute emission intensity per unit produced.
  - Automated anomaly engines evaluate supplier submissions against industry benchmarks, peer averages, historical trends, and cross-field physics (e.g., high output with zero electricity, freight tonne-km vs. fuel mismatch, child mass exceeding parent mass) and factory bills/sensors for spikes, duplicates, and idle consumption.
  - Optional AI-assisted plain-language anomaly explanation via `POST /api/explain-anomaly` (`@google/genai`), with deterministic client fallback.
- **What-If Emission Scenarios & Reporting (`ScenariosPage`, `FactoryReportsPage`, `ReportsPage`)**:
  - Non-destructively clones batch data to simulate switching materials (e.g., virgin to recycled steel), switching electricity grids to solar PPAs, changing freight modes, or swapping suppliers.
  - Exports **PDF** reports (`jsPDF` + `jsPDF-autotable`), multi-sheet **XLSX** workbooks (`ExcelJS` via `POST /api/factory/reports/xlsx`), **CSV** source logs, and public **QR Product Passports** (`qrcode.react`).

**Data-to-Dashboard Workflow:**
```text
Utility Bill (PDF/Img/CSV/XLSX) or Sensor File (CSV/XLSX/JSON) or Supplier Form
   └─▶ Parsing / Gemini OCR + Unit Normalization + Duplicate & Validation Checks
          └─▶ Versioned Emission Factor Lookup (kg CO2e = Activity × Factor)
                 └─▶ Anomaly Engine + Approval State Machine (Draft -> Submitted -> Approved -> Locked)
                        └─▶ Canonical SHA-256 Ledger Append -> Recursive BOM Roll-Up -> Dashboards & Reports
```

---

### B. Supply Chain Management and Product Ledger

- **Product Inventory Tracking (`Product Records`)**:
  - Tracks manufactured product stock across statuses (`In Production`, `Quality Check`, `Ready for Dispatch`, `Dispatched`, `Depleted`), warehouse locations, production dates, batch links, and available quantities (`recordProductInventory`, `updateInventoryStockOrStatus`).
- **Raw Material Sourcing & Import Origins (`Supplier Records`)**:
  - Records raw material procurements (`rawMaterialProcurements`) linked to products, BOM components, supplier organizations, material grades, purchase order references, domestic vs. imported flags, origin country/city, and import customs/source details.
- **Supplier Directory & Multi-Tenant Isolation**:
  - Enforces strict organization-scoped filtering (`getVisible*ForUser` in `frontend/src/services/repository.ts`) so each business and supplier only accesses its own products, assigned components, deliveries, and factory facilities (with cross-org read-only visibility reserved for `auditor` and `admin`).
- **Incoming & Outgoing Deliveries (`Incoming Deliveries`, `Outgoing Deliveries`)**:
  - Logs inbound raw material shipments from suppliers and outbound finished-product dispatches to customers with carrier details, tracking references, transport modes (`Heavy Road Freight`, `Electric Rail Freight`, `Ocean + Road Container`, `Cold-Chain Reefer`), route distances (`km`), status updates (`In Transit`, `Delivered`, `Delayed`), and transport CO2e estimates.
- **End-to-End Traceability & Cryptographic Ledger (`Ledger Overview`, `Product Traceability`, `QR Product Passport`)**:
  - Every supply-chain and carbon action appends a sequenced `LedgerEvent` containing a canonical SHA-256 `payloadHash`, `previousEventHash`, and `eventHash` computed via the Web Crypto API.
  - Live integrity verification (`verifyLedgerIntegrity`) re-hashes every block from genesis (`0000...0000`) to detect tampering (demonstrable in the Admin Console).

---

### Implemented vs. Planned Feature Matrix

| Capability | Current Status | Notes from Codebase |
| :--- | :--- | :--- |
| Multi-tenant Business Sign-In, Registration & Salted SHA-256 Auth | **Implemented** | `LoginScreen.tsx`, `repository.ts` (`salt:sha256(salt:secret)`) |
| Role-Based Access (`manufacturer`, `supplier`, `auditor`, `admin`, `public`) | **Implemented** | Scoped repository queries & route guards in `App.tsx` |
| Scope 1, 2, 3 Calculations + IPCC GWP100 Gas Conversions | **Implemented** | `calculationEngine.ts` & `factoryCalculationEngine.ts` |
| Recursive BOM Roll-Up & What-If Scenario Simulator | **Implemented** | `rollupEngine.ts` & `reportService.ts` |
| Utility Bill Upload (CSV/XLSX parser + Gemini OCR for PDF/JPG/PNG) | **Implemented** | `factoryProcessingService.ts` + `UploadBillsPage.tsx` |
| Batch Sensor Upload (CSV/XLSX/JSON) + REST IoT Webhook (`/api/factory/iot/ingest`) | **Implemented** | `factoryController.ts` + `SensorMonitoringPage.tsx` |
| Automated Anomaly Detection + Optional Gemini Explanation | **Implemented** | `anomalyEngine.ts`, `factoryAnomalyEngine.ts`, `geminiService.ts` |
| Append-Only Web Crypto SHA-256 Hash-Chained Ledger & Tamper Check | **Implemented** | `ledgerService.ts` + `LedgerExplorerPage.tsx` |
| Supply Chain Inventory, Procurement/Imports & Incoming/Outgoing Deliveries | **Implemented** | `SupplyChainLedgerPage.tsx` + `repository.ts` |
| PDF, Multi-Sheet XLSX, CSV Exports & Public QR Product Passports (`/passport/:token`) | **Implemented** | `factoryReportService.ts`, `PublicPassportPage.tsx`, `qrcode.react` |
| Client-Side In-Memory + `localStorage` Persistence (`capandtrace_db_v1`) | **Implemented (Active Store)** | Hydrated from `database/seeds/seed.ts` & `factorySeed.ts` |
| PostgreSQL Relational Persistence (`pg` / Drizzle / Prisma DB Connection) | **Reference DDL Only (Planned)** | SQL schemas, migrations, and triggers exist in `database/`, not wired to Node runtime |
| Live MQTT Broker Subscriber (`MQTT_BROKER_URL`) | **Config Stub Only (Planned)** | `env.ts` reads `MQTT_BROKER_URL` and `/api/factory/iot/ingest` reports status; no active MQTT client |

---

## 3. Technology Stack

All technologies listed below are verified directly in `package.json`, `frontend/package.json`, `backend/package.json`, and the source directories.

| Layer | Technology | Version | Purpose in CapAndTrace |
| :--- | :--- | :--- | :--- |
| **Frontend** | **React** & **React DOM** | `^19.0.1` | Component-based SPA views, context-driven state (`AppContext`), and role-scoped routing |
| | **TypeScript** | `^7.0.2` | Strict static typing across domain models (`frontend/src/types/domain.ts`) and calculation engines |
| | **Tailwind CSS** (`@tailwindcss/vite`) | `^4.3.3` | Responsive utility-first styling, light/dark theming, and print stylesheets (`frontend/src/styles/index.css`) |
| | **Recharts** | `^3.11.1` | Area charts, bar charts, pie/distribution charts, and trend analytics across dashboards |
| | **Lucide React** | `^0.546.0` | Consistent UI iconography across sidebar sections, cards, and status indicators |
| | **Motion** | `^12.23.24` | Smooth UI transitions and interactive view motion |
| | **jsPDF** & **jsPDF-AutoTable** | `^4.2.1` / `^5.0.9` | Client-side structured PDF emission report generation |
| | **qrcode.react** | `^4.2.0` | Generating scannable SVG QR codes for public batch Product Passports |
| | **Web Crypto API** (`crypto.subtle`) | Browser Native | Computing SHA-256 digests for ledger event chaining, file integrity, and credential verification |
| **Backend** | **Node.js** & **Express** | `^4.21.2` | HTTP API server (`backend/src/server.ts`), Vite dev middleware host, and static SPA delivery |
| | **ExcelJS** | `^4.4.0` | Parsing uploaded `.xlsx` utility bills/sensor files and generating 5-sheet `.xlsx` audit workbooks |
| | **dotenv** | `^17.2.3` | Loading environment variables (`PORT`, `GEMINI_API_KEY`, `IOT_INGEST_KEY`, `MQTT_BROKER_URL`) |
| | **Node `crypto`** | Node Native | Timing-safe IoT API key checks and SHA-256 hashing for uploaded bills and sensor telemetry |
| **Database** | **In-Memory + `localStorage`** | Browser Native | Active runtime persistence (`capandtrace_db_v1`) seeded from `database/seeds/` |
| | **PostgreSQL DDL** (Reference) | SQL | Relational schemas, migrations, indexes, and append-only `ledger_events` trigger in `database/` |
| **AI / Integrations** | **Google GenAI SDK (`@google/genai`)** | `^3.6.1` | Server-side proxy using `gemini-4-hydrogen` for PDF/image bill OCR and anomaly explanations |
| **Dev Tools** | **Vite** & **`@vitejs/plugin-react`** | `^8.3.0` / `^6.1.1` | Fast SPA bundling, dev middleware integration, and asset copying (`dist/`) |
| | **tsx** | `^4.21.0` | Running TypeScript backend entry point (`backend/src/server.ts`) directly |
| | **Autoprefixer** | `^10.4.21` | CSS vendor prefixing support |

---

## 4. System Architecture

### Architectural Overview
1. **Frontend Architecture (`frontend/`)**:
   - Single-Page Application built with React 19, Vite 8, and Tailwind CSS v4.
   - `AppContext` (`frontend/src/context/AppContext.tsx`) manages authentication, active organization scope, selected batch, theme state, toast notifications, URL query history synchronization (`?view=...&tab=...` and `/passport/:token`), and database mutations.
   - Pure domain engines under `frontend/src/services/` (`calculationEngine`, `factoryCalculationEngine`, `rollupEngine`, `validationEngine`, `anomalyEngine`, `factoryAnomalyEngine`, `ledgerService`, `workflowService`, `reportService`, `factoryReportService`, `repository`) isolate business math and cryptographic hashing from UI components so the repository layer can later swap to REST endpoints.
2. **Backend Architecture (`backend/`)**:
   - `backend/src/server.ts` starts an Express server on port `3000` (with a `20mb` JSON body limit for base64 document uploads).
   - Mounts `/api/*` routes via `apiRoutes.ts`, delegates to controllers (`healthController`, `anomalyController`, `factoryController`), and invokes services (`geminiService`, `factoryProcessingService`).
   - In development (`NODE_ENV !== 'production'`), Express mounts Vite in middleware mode; in production, it serves the compiled `dist/` bundle with SPA fallback routing.
3. **Database Architecture (`database/`)**:
   - Runtime persistence currently executes client-side via `frontend/src/services/repository.ts`, hydrating from `database/seeds/seed.ts` and `database/seeds/factorySeed.ts` into `localStorage`.
   - Complete PostgreSQL DDL (`001_initial_schema.sql`, `001_supply_chain_ledger.sql`, `002_factory_monitoring_and_reporting.sql`) and analytical queries (`scope3_and_ledger_queries.sql`) are included as production-ready relational blueprints, including the `trg_ledger_events_immutable` trigger preventing `UPDATE`/`DELETE` on `ledger_events`.
4. **Communication & Data Processing Flow**:
   - UI views invoke pure client engines for BOM roll-up, validation, anomaly checks, and SHA-256 ledger chaining, calling `/api/*` endpoints when server-side document OCR, sensor file parsing, Excel workbook generation, IoT webhook ingestion, or Gemini anomaly explanations are needed.

### Mermaid Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + TypeScript + Vite 8 + Tailwind CSS v4)"]
        UI["Pages & Components\n(Dashboard, UploadBills, Sensors,\nSupplyLedger, BOM, Passport)"]
        CTX["AppContext\n(Session, Tenant Scope, URL History)"]
        ENG["Domain Engines\n(Calculation, BOM Rollup, Validation,\nAnomaly Detection, Report Export)"]
        WEBCRYPTO["Web Crypto API\n(SHA-256 Hashing & Auth Digests)"]
        REPO["Repository Service\n(frontend/src/services/repository.ts)"]
        LS[("Browser localStorage\ncapandtrace_db_v1")]

        UI --> CTX
        CTX --> ENG
        CTX --> REPO
        ENG --> WEBCRYPTO
        REPO <--> LS
    end

    subgraph Server["Backend Server (Express + TypeScript on Port 3000)"]
        ROUTER["Express Router (/api)"]
        HEALTH["healthController\nGET /api/health"]
        ANOM["anomalyController\nPOST /api/explain-anomaly"]
        FAC["factoryController\n/api/factory/*"]
        GEM["geminiService\n(@google/genai: gemini-4-hydrogen)"]
        PROC["factoryProcessingService\n(ExcelJS, CSV/JSON Parser, SHA-256)"]
        VITE["Vite Dev Middleware /\nStatic dist/ Server"]

        ROUTER --> HEALTH
        ROUTER --> ANOM
        ROUTER --> FAC
        ANOM --> GEM
        FAC --> PROC
        FAC --> GEM
    end

    subgraph External["External Services & Seed / Blueprint Layer"]
        GEMINI["Google Gemini API\n(OCR & Anomaly Explanation)"]
        IOT["IoT Gateways / Scanners\n(REST Webhook & QR Scan)"]
        SEEDS["Seed Data\n(database/seeds/seed.ts & factorySeed.ts)"]
        PGDDL[("PostgreSQL Reference DDL\n(database/schema & migrations)")]
    end

    Client -- "JSON / Blob over HTTP (/api/*)" --> ROUTER
    Client -- "SPA HTML/JS/CSS" --> VITE
    SEEDS -. "Initial Hydration" .-> REPO
    GEM -- "HTTPS (GEMINI_API_KEY)" --> GEMINI
    IOT -- "POST /api/factory/iot/ingest\n(x-iot-device-key)" --> FAC
    REPO -. "Mirrors Schema" .- PGDDL
```

---

## 5. Application Workflow

1. **Business Sign-In or Account Registration (`LoginScreen.tsx`)**:
   - Users sign in with business email and passcode (verified against salted SHA-256 hashes), use one-click demo accounts across `Manufacturer`, `Supplier`, `Auditor`, and `Admin` roles, or register a new manufacturer/supplier organization.
2. **Executive Home Overview (`BusinessDashboardSelectionPage.tsx`)**:
   - After login, businesses land on the executive overview summarizing Total Carbon Emissions, Scope 3 emissions, Registered Products, Active Suppliers, Incoming/Outgoing delivery counts, recent emissions trends, pending alerts/reviews, and recent ledger events.
3. **Navigating Between Two Primary Modules (`Layout.tsx`)**:
   - **Carbon Emissions**: Expandable sidebar menu providing *Carbon Overview*, *Data Upload*, *BOM Emissions*, *Review & Validation*, *Emission Scenarios*, and *Carbon Reports*.
   - **Supply Ledger**: Expandable sidebar menu providing *Ledger Overview*, *Product Records*, *Supplier Records*, *Incoming Deliveries*, *Outgoing Deliveries*, *Product Traceability*, and *QR Product Passport*.
4. **Recording or Uploading Carbon Data**:
   - Manufacturers upload factory utility bills (`UploadBillsPage.tsx`), ingest CSV/XLSX/JSON sensor telemetry or test live IoT webhook payloads (`SensorMonitoringPage.tsx`), and log stage production output (`ProductionAnalysisPage.tsx`).
   - Suppliers access their isolated portal (`SupplierPortalPage.tsx`) to submit component-level activity lines, direct gas emissions, and hashed evidence certificates.
5. **Calculation, Validation & Anomaly Review**:
   - Engines validate required template fields, normalize units, apply versioned emission factors (`Activity × Factor`), flag anomalies (duplicate bills, spikes, benchmark deviations, physics mismatches), and enforce the approval state machine (`Draft -> Submitted -> Under Review -> Approved -> Locked`).
   - Every committed action appends a SHA-256 hash-chained block to `ledgerEvents`.
6. **Viewing Analytics, Scenarios & Reports**:
   - Users explore product-wise, stage-wise, machine-wise, and supplier-wise charts (`DashboardPage.tsx`, `FactoryOverviewPage.tsx`), compare reduction scenarios (`ScenariosPage.tsx`), and download PDF/XLSX/CSV reports (`FactoryReportsPage.tsx`, `ReportsPage.tsx`).
7. **Managing Products, Raw Materials & Deliveries (`SupplyChainLedgerPage.tsx`)**:
   - Manufacturers register finished product stock (`Product Records`), record domestic/imported raw material sourcing (`Supplier Records`), log inbound material receipts (`Incoming Deliveries`), and dispatch customer orders (`Outgoing Deliveries`) with estimated freight CO2e.
8. **Tracing Lineage & Public QR Passports (`LedgerExplorerPage.tsx`, `PublicPassportPage.tsx`)**:
   - Auditors and buyers inspect the full cryptographic ledger chain, verify hashes from genesis, and open public batch passports via `/passport/:token` or QR code scan.

---

## 6. Database Design

While active runtime storage uses `localStorage` (`capandtrace_db_v1`) hydrated from `database/seeds/seed.ts`, the relational data model is formally defined in `database/schema/001_initial_schema.sql`, `database/migrations/001_supply_chain_ledger.sql`, and `database/migrations/002_factory_monitoring_and_reporting.sql`.

### Major Tables and Relationships

| Domain | Table | Primary Key | Key Foreign Keys & Purpose |
| :--- | :--- | :--- | :--- |
| **Tenancy & Auth** | `organizations` | `id` | Multi-tenant companies (`manufacturer`, `supplier`, `auditor`), region, industry focus |
| | `users` | `id` | `organization_id -> organizations(id)`; role-scoped users with `password_hash` |
| **Core Carbon & BOM** | `emission_factors` | `id` | Versioned factors (`code`, `unit`, `kg_co2e_per_unit`, `version`, `deprecated`) |
| | `products` | `id` | `manufacturer_org_id -> organizations(id)`; SKU, mass, industry |
| | `batches` | `id` | `product_id -> products(id)`; production batch & unique `traceability_token` |
| | `components` | `id` | `product_id`, `batch_id`, `parent_id -> components(id)`, `assigned_supplier_id -> organizations(id)` |
| | `submissions` | `id` | `batch_id`, `component_id`, `supplier_org_id`, `submitted_by_user_id`, `parent_submission_id` |
| **Supply Chain** | `product_inventory` | `id` | `owner_org_id`, `product_id`, `batch_id`; finished goods stock & warehouse status |
| | `raw_material_procurements` | `id` | `owner_org_id`, `product_id`, `bom_component_id`; sourcing & import origin |
| | `incoming_deliveries` | `id` | `owner_org_id`, `procurement_id -> raw_material_procurements(id)`; inbound freight & CO2e |
| | `outgoing_deliveries` | `id` | `owner_org_id`, `product_id`, `batch_id`, `inventory_id`; outbound dispatch & CO2e |
| **Factory Monitoring** | `factories` | `id` | `owner_org_id`, `grid_factor_id -> emission_factors(id)` |
| | `production_departments` | `id` | `owner_org_id`, `factory_id -> factories(id)` |
| | `production_stages` | `id` | `owner_org_id`, `factory_id -> factories(id)`; target intensity per unit |
| | `factory_machines` | `id` | `factory_id`, `department_id`, `stage_id`; rated kW & baseline consumption |
| | `utility_bills` | `id` | `factory_id`, `department_id`, `stage_id`, `machine_id`, `uploaded_by_user_id`; SHA-256 & duplicate links |
| | `extracted_bill_data` | `id` | `bill_id -> utility_bills(id)` (1:1); raw OCR vs. verified consumption JSON |
| | `sensor_devices` | `id` | `factory_id`, `department_id`, `stage_id`, `machine_id`; unique `(owner_org_id, sensor_code)` |
| | `sensor_readings` | `id` | `sensor_id -> sensor_devices(id)`; normalized values & `reading_hash` |
| | `emission_calculations` | `id` | Links `Bill` or `Sensor` to `factor_id`, `product_id`, `ledger_event_id`, and `reversed_calculation_id` |
| | `production_records` | `id` | `factory_id`, `department_id`, `stage_id`, `machine_id`, `product_id`; output volume for intensity |
| | `anomaly_records` | `id` | `factory_id`, `stage_id`, `machine_id`; bill/sensor anomaly tracking & resolution |
| | `generated_reports` | `id` | `owner_org_id`, `generated_by_user_id`, optional factory/stage/product scope & `snapshot_json` |
| **Immutable Audit** | `ledger_events` | `event_id` | Sequential `sequence`, `payload_hash`, `previous_event_hash`, `event_hash`; protected by `trg_ledger_events_immutable` |

### Mermaid Entity-Relationship Diagram

```mermaid
erDiagram
    organizations ||--o{ users : employs
    organizations ||--o{ products : manufactures
    organizations ||--o{ factories : operates
    organizations ||--o{ raw_material_procurements : owns

    products ||--o{ batches : produces
    products ||--o{ components : defines
    products ||--o{ product_inventory : stocks
    products ||--o{ outgoing_deliveries : dispatches

    batches ||--o{ components : instantiates
    batches ||--o{ submissions : collects
    components ||--o{ components : "parent_id (BOM)"
    components ||--o{ submissions : receives
    components ||--o{ raw_material_procurements : sources

    raw_material_procurements ||--o{ incoming_deliveries : fulfills
    product_inventory ||--o{ outgoing_deliveries : ships

    factories ||--o{ production_departments : contains
    factories ||--o{ production_stages : defines
    factories ||--o{ factory_machines : houses
    factories ||--o{ utility_bills : logs
    factories ||--o{ sensor_devices : monitors
    factories ||--o{ emission_calculations : computes

    production_stages ||--o{ factory_machines : assigns
    production_stages ||--o{ production_records : records
    utility_bills ||--|| extracted_bill_data : extracts
    sensor_devices ||--o{ sensor_readings : emits
    emission_factors ||--o{ emission_calculations : rates
    emission_calculations ||--o| ledger_events : "commits hash"
```

---

## 7. Installation and Setup

### Prerequisites
- **Node.js** `>= 20` (developed with Node `v22` / `@types/node ^22.14.0`)
- **npm** (or **Bun**; `bun.lock` is present in the repo, and `package.json` defines standard `npm` scripts)
- Optional: **Google Gemini API Key** for PDF/image bill OCR and AI anomaly explanations

### 1. Clone the Repository
```bash
git clone https://github.com/ArchitAryann/CapAndTrace-Industrial-Supply-Chain-Scope-3-Carbon-Ledger.git
cd CapAndTrace-Industrial-Supply-Chain-Scope-3-Carbon-Ledger
```

### 2. Install Dependencies
```bash
npm install
```
*(Root `package.json` manages all shared dependencies for `frontend/` and `backend/`.)*

### 3. Configure Environment Variables
Create a `.env` file at the repository root based on `.env.example`:

```env
# GEMINI_API_KEY: Optional for server-side Gemini AI anomaly explanations and PDF/image utility bill OCR.
# Without this key, tabular CSV/XLSX parsing, all carbon calculations, BOM roll-up, and the ledger work normally.
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: Public/hosted URL of the app if deployed behind a domain.
APP_URL="http://localhost:3000"

# IOT_INGEST_KEY: Optional shared secret checked via x-iot-device-key header on POST /api/factory/iot/ingest.
IOT_INGEST_KEY="OPTIONAL_IOT_WEBHOOK_KEY"

# MQTT_BROKER_URL: Optional MQTT broker URI placeholder reported by IoT ingest responses.
MQTT_BROKER_URL=""
```

> **Security Note:** Never commit `.env` or real API keys. `.gitignore` excludes `.env*` files except `.env.example`.

### 4. Database Initialization
No external database server is required to run the application locally:
- On first startup in the browser, `frontend/src/services/repository.ts` automatically hydrates `localStorage` (`capandtrace_db_v1`) from `database/seeds/seed.ts` and `database/seeds/factorySeed.ts`.
- Use the **Reset Demo Data** option inside **Profile & Settings** (or on the login screen) at any time to restore the initial seeded dataset.
- If provisioning an external PostgreSQL database using the reference schema, execute the SQL scripts in order:
  1. `database/schema/001_initial_schema.sql`
  2. `database/migrations/001_supply_chain_ledger.sql`
  3. `database/migrations/002_factory_monitoring_and_reporting.sql`

### 5. Run the Application Locally

**Development Mode (Backend API + Vite Dev Middleware on Port 3000):**
```bash
npm run dev
```
- **Application & API URL:** `http://localhost:3000`
- **Health Check:** `http://localhost:3000/api/health`

*(Note: `frontend/package.json` also contains a standalone `vite --port 3000` script for frontend-only UI preview, while root `npm run dev` runs both Express `/api/*` routes and Vite together on port `3000`.)*

**Type-Checking & Production Build:**
```bash
npm run lint    # Runs tsc --noEmit on both frontend/tsconfig.json and backend/tsconfig.json
npm run build   # Compiles frontend/ into dist/
npm start       # Serves dist/ and /api/* via Express in NODE_ENV=production
```

### Demo Accounts (Pre-Seeded)
You can sign in via the Login screen credentials or quick demo switcher:

| Role | Name | Email | Passcode | Organization |
| :--- | :--- | :--- | :--- | :--- |
| Manufacturer | Elena Rostova | `elena.rostova@apexev.io` | `apex2026` | Apex EV Motors |
| Manufacturer | Vikas Mehta | `vikas.mehta@novagrid.in` | `novagrid2026` | NovaGrid Electronics |
| Supplier | Rajesh Sharma | `r.sharma@steelcore.com` | `steel2026` | SteelCore Ltd |
| Supplier | Meera Nair | `m.nair@paintpro.co` | `paint2026` | PaintPro Coatings |
| Supplier | Vikram Patel | `v.patel@fastmovelogistics.in` | `fleet2026` | FastMove Logistics |
| Supplier | Arjun Deshmukh | `a.deshmukh@abcmining.com` | `mining2026` | ABC Mining |
| Auditor | Dr. Clara Lindqvist | `clara@vericarbon.org` | `audit2026` | VeriCarbon Assurance |
| Admin | Marcus Vance | `admin@capandtrace.io` | `admin2026` | Apex EV Motors / Platform Admin |

---

## 8. Project Folder Structure

```text
CapAndTrace/
├── .env.example                            # Environment variable template
├── .gitignore                              # Git ignore rules
├── metadata.json                           # App metadata & capabilities manifest
├── package.json                            # Root scripts (dev, build, start, lint) and dependencies
├── tsconfig.json                           # Root TypeScript references
├── README.md                               # Root project documentation
│
├── backend/                                # Express + TypeScript backend server
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── config/
│       │   └── env.ts                      # Environment & monorepo path resolution
│       ├── controllers/
│       │   ├── anomalyController.ts        # POST /api/explain-anomaly handler
│       │   ├── factoryController.ts        # Bill OCR, sensor parse, XLSX export & IoT ingest handlers
│       │   └── healthController.ts         # GET /api/health handler
│       ├── middleware/
│       │   └── errorHandler.ts             # Express global error handler
│       ├── routes/
│       │   └── apiRoutes.ts                # /api route definitions
│       ├── services/
│       │   ├── factoryProcessingService.ts # ExcelJS, CSV/JSON parsers, Gemini OCR, SHA-256 hashing
│       │   └── geminiService.ts            # @google/genai anomaly explanation client
│       └── server.ts                       # Express app + Vite dev middleware / static dist server
│
├── frontend/                               # React 19 + TypeScript + Vite 8 + Tailwind CSS v4 SPA
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx                         # Auth gate, public passport route & view switchboard
│       ├── main.tsx                        # React root mount
│       ├── components/
│       │   ├── BomEmissionsTree.tsx        # Recursive interactive BOM emissions breakdown tree
│       │   ├── CarbonSubNav.tsx            # Sub-navigation bar across factory & carbon monitoring views
│       │   ├── LoginScreen.tsx             # Business sign-in, registration & role demo switcher
│       │   └── StatusBadge.tsx             # Workflow & anomaly severity badges
│       ├── context/
│       │   └── AppContext.tsx              # Auth state, tenant queries, URL history sync & actions
│       ├── layouts/
│       │   └── Layout.tsx                  # Two-section collapsible sidebar (Carbon Emissions & Supply Ledger)
│       ├── pages/
│       │   ├── BusinessDashboardSelectionPage.tsx # Executive Home Overview (KPIs, trends, alerts, activity)
│       │   ├── DashboardPage.tsx           # Carbon Overview (Scope 1/2/3, product, supplier & transport charts)
│       │   ├── FactoryOverviewPage.tsx     # Multi-factory facility, department, stage & machine breakdown
│       │   ├── UploadBillsPage.tsx         # Utility bill upload, OCR/tabular extraction & duplicate check
│       │   ├── SensorMonitoringPage.tsx    # Batch sensor upload (CSV/XLSX/JSON) & IoT webhook tester
│       │   ├── ProductionAnalysisPage.tsx  # Stage production volume & carbon intensity analysis
│       │   ├── FactoryAnomaliesPage.tsx    # Bill & sensor anomaly investigation workflow
│       │   ├── FactoryReportsPage.tsx      # Filtered PDF, XLSX & CSV factory emission reports
│       │   ├── ProductsBomPage.tsx         # Product & batch creation plus BOM tree management
│       │   ├── ReviewQueuePage.tsx         # Submission verification, approval state machine & ledger lock
│       │   ├── ScenariosPage.tsx           # Non-destructive What-If decarbonization simulator
│       │   ├── SupplierPortalPage.tsx      # Supplier-isolated component assignments & data submission
│       │   ├── SupplyChainLedgerPage.tsx   # Inventory, procurements/imports, incoming/outgoing & ledger log
│       │   ├── LedgerExplorerPage.tsx      # Full SHA-256 hash-chain inspector & verification tool
│       │   ├── ReportsPage.tsx             # Batch PCF summary & QR Product Passport generator
│       │   ├── PublicPassportPage.tsx      # Unauthenticated public passport view (/passport/:token)
│       │   ├── AdminPage.tsx               # Factor versioning, templates, thresholds & tamper demo
│       │   └── ArchitecturePage.tsx        # In-app interactive technical architecture overview
│       ├── services/
│       │   ├── calculationEngine.ts        # Activity × factor, GWP100 conversion & data quality scoring
│       │   ├── factoryCalculationEngine.ts # Unit normalization, scope mapping & bill/sensor CO2e math
│       │   ├── rollupEngine.ts             # Recursive BOM roll-up & business-wide analytics
│       │   ├── validationEngine.ts         # Template field, unit, mass & factor deprecation checks
│       │   ├── anomalyEngine.ts            # Benchmark, peer, historical & physics anomaly rules
│       │   ├── factoryAnomalyEngine.ts     # Bill duplicate, period, spike & sensor gap anomaly detection
│       │   ├── ledgerService.ts            # Canonical Web Crypto SHA-256 chaining & integrity checks
│       │   ├── workflowService.ts          # Enforced submission approval state transitions & audit logs
│       │   ├── reportService.ts            # What-If scenario simulation engine
│       │   ├── factoryReportService.ts     # PDF (jsPDF) & workbook payload compiler
│       │   └── repository.ts               # Multi-tenant store, localStorage persistence & ledger hooks
│       ├── styles/
│       │   └── index.css                   # Tailwind v4 configuration & print styles
│       └── types/
│           └── domain.ts                   # Complete TypeScript interfaces for all entities
│
├── database/                               # Reference schemas, migrations, seeds & audit queries
│   ├── README.md
│   ├── schema/
│   │   └── 001_initial_schema.sql          # Core organizations, users, factors, BOM & ledger DDL
│   ├── migrations/
│   │   ├── 001_supply_chain_ledger.sql     # Inventory, procurement, deliveries & append-only trigger
│   │   └── 002_factory_monitoring_and_reporting.sql # Factories, bills, sensors, anomalies & reports DDL
│   ├── seeds/
│   │   ├── seed.ts                         # Demo orgs, users, factors, EV/Electronics/Food BOMs & ledger
│   │   └── factorySeed.ts                  # Demo factories, bills, sensor readings, anomalies & reports
│   └── queries/
│       └── scope3_and_ledger_queries.sql   # Scope 3 aggregation & hash-chain continuity SQL queries
│
└── docs/
    └── ARCHITECTURE.md                     # Architecture notes
```

---

## 9. API Documentation

All API endpoints are served under `/api` by `backend/src/routes/apiRoutes.ts`. Currently, endpoints are stateless processing and AI/telemetry gateways (user authentication and multi-tenant data filtering run in the frontend repository layer).

| Method | Endpoint | Purpose | Auth / Key |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Service health and runtime environment check | None |
| `POST` | `/api/explain-anomaly` | AI-assisted non-accusatory anomaly explanation & 3 verification steps | Server `GEMINI_API_KEY` |
| `POST` | `/api/factory/bills/extract` | Extract utility bill fields from CSV/XLSX (ExcelJS) or PDF/JPG/PNG (Gemini OCR) | Server `GEMINI_API_KEY` for PDF/images |
| `POST` | `/api/factory/sensors/parse` | Parse and validate CSV, XLSX, or JSON sensor telemetry uploads | None |
| `POST` | `/api/factory/reports/xlsx` | Generate and download a 5-sheet `.xlsx` emission audit workbook | None |
| `POST` | `/api/factory/iot/ingest` | Ingest single IoT meter reading and return SHA-256 `readingHash` | `x-iot-device-key` (`IOT_INGEST_KEY`) or `sandboxTest: true` |

### Endpoint Details

#### 1. `GET /api/health`
- **Response (`200 OK`)**:
```json
{
  "status": "ok",
  "service": "capandtrace-backend",
  "environment": "development",
  "timestamp": "2026-12-14T09:00:00.000Z"
}
```

#### 2. `POST /api/explain-anomaly`
- **Request Body**:
```json
{
  "flag": {
    "title": "Emissions significantly below industry benchmark",
    "severity": "Critical",
    "explanation": "Reported emissions are below typical sector range..."
  },
  "componentName": "Steel Subframe Assembly",
  "industry": "Automotive",
  "stage": "Manufacturing",
  "reportedCo2eKg": 120.5,
  "benchmarkRange": "180–260 kg CO2e"
}
```
- **Response (`200 OK`)**:
  - When `GEMINI_API_KEY` is configured: `{ "available": true, "explanation": "..." }`
  - When unconfigured: `{ "available": false, "reason": "GEMINI_API_KEY not configured in environment." }`
  - `400 Bad Request` if `flag.title` is missing.

#### 3. `POST /api/factory/bills/extract`
- **Request Body** (JSON with base64 file content, max decoded size **15 MB**; allowed extensions: `pdf`, `jpg`, `jpeg`, `png`, `csv`, `xlsx`, `xls`):
```json
{
  "fileName": "electricity_nov_2026.xlsx",
  "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "base64Content": "<base64-encoded-file>",
  "hintCategory": "Electricity",
  "hintProvider": "BESCOM"
}
```
- **Response (`200 OK`)**:
```json
{
  "available": true,
  "fallbackManualRequired": false,
  "extractionMethod": "tabular-parser",
  "confidence": 0.92,
  "fileSha256": "<64-char-sha256>",
  "fileSizeBytes": 18432,
  "extracted": {
    "billNumber": "INV-2026-1109",
    "providerName": "BESCOM",
    "billingDate": "2026-11-30",
    "billingPeriodStart": "2026-11-01",
    "billingPeriodEnd": "2026-11-30",
    "totalConsumption": 14500,
    "consumptionUnit": "kWh",
    "totalBillAmount": 124500,
    "currency": "INR",
    "energyCategory": "Electricity",
    "rawNotes": "..."
  }
}
```
- Legacy `.xls` or PDF/image files when `GEMINI_API_KEY` is unset return `available: false, fallbackManualRequired: true` alongside the verified `fileSha256`.

#### 4. `POST /api/factory/sensors/parse`
- **Request Body** (allowed extensions: `csv`, `xlsx`, `json`, max **15 MB**):
```json
{
  "fileName": "line_a_meters.csv",
  "base64Content": "<base64-encoded-file>"
}
```
- **Response (`200 OK`)**:
```json
{
  "fileName": "line_a_meters.csv",
  "fileSizeBytes": 2048,
  "fileSha256": "<64-char-sha256>",
  "totalRows": 24,
  "validCount": 24,
  "errorCount": 0,
  "rows": [
    {
      "rowNumber": 2,
      "timestamp": "2026-11-15T08:00:00.000Z",
      "sensorCode": "ELEC-LINE-A1",
      "sensorType": "Electricity Smart Meter",
      "value": 312.4,
      "unit": "kWh"
    }
  ]
}
```

#### 5. `POST /api/factory/reports/xlsx`
- **Request Body**: `ReportWorkbookPayload` containing `reportId`, `title`, `organizationName`, `summary`, `stages`, `sources`, `anomalies`, and `ledgerEntries`.
- **Response (`200 OK`)**: Binary `.xlsx` file (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) with 5 formatted worksheets: `Executive Summary`, `Production Stages`, `Emission Sources`, `Anomalies`, and `Methodology & Ledger`.

#### 6. `POST /api/factory/iot/ingest`
- **Headers**: `x-iot-device-key: <IOT_INGEST_KEY>` (when `IOT_INGEST_KEY` is configured in `.env`). If `IOT_INGEST_KEY` is unset, requests require `"sandboxTest": true` in the JSON body; otherwise returns `403`.
- **Request Body**:
```json
{
  "sensorCode": "ELEC-LINE-A1",
  "sensorType": "Electricity Smart Meter",
  "timestamp": "2026-12-01T10:30:00Z",
  "value": 148.6,
  "unit": "kWh",
  "factoryId": "fac-apex-blore",
  "sandboxTest": true
}
```
- **Response (`202 Accepted`)**:
```json
{
  "accepted": true,
  "protocol": "REST-IoT-v1",
  "mqttBridgeConfigured": false,
  "reading": {
    "sensorCode": "ELEC-LINE-A1",
    "sensorType": "Electricity Smart Meter",
    "timestamp": "2026-12-01T10:30:00.000Z",
    "value": 148.6,
    "unit": "kWh",
    "factoryId": "fac-apex-blore",
    "readingHash": "<64-char-sha256>"
  }
}
```

---

## 10. Screenshots and Application Preview

Replace the placeholder paths below with captured screenshots stored in `docs/screenshots/` or `frontend/public/assets/`.

| View | Description | Preview |
| :--- | :--- | :--- |
| **Login & Business Registration** | Multi-tenant sign-in, organization registration, and role switcher | ![Login and Registration](docs/screenshots/01-login-registration.png) |
| **Business Dashboard Home** | Executive KPI strip, Scope 1/2/3 trends, alerts, and recent ledger events | ![Business Dashboard](docs/screenshots/02-business-dashboard.png) |
| **Carbon Monitoring Dashboard** | Scope breakdowns, product/supplier/transport footprints, and BOM rollup | ![Carbon Overview](docs/screenshots/03-carbon-overview.png) |
| **Carbon Data Upload Interface** | Utility bill extraction (`UploadBillsPage`) & batch sensor ingestion (`SensorMonitoringPage`) | ![Data Upload](docs/screenshots/04-data-upload.png) |
| **Emission Analytics & Scenarios** | Stage-wise production intensity, anomaly investigation, and What-If scenarios | ![Emission Analytics](docs/screenshots/05-emission-analytics.png) |
| **Product & Supply Chain Ledger** | Product inventory, raw material procurement, and SHA-256 event trace | ![Product Ledger](docs/screenshots/06-product-ledger.png) |
| **Supply Chain Traceability & QR Passport** | Hash-chain verification explorer and public `/passport/:token` view | ![Supply Chain Tracking](docs/screenshots/07-traceability-passport.png) |
| **Delivery Management** | Incoming material shipments and outgoing customer dispatches with freight CO2e | ![Delivery Management](docs/screenshots/08-delivery-management.png) |

---

## 11. Future Enhancements

The following enhancements represent planned next-phase work and are **not** currently implemented in production:

- **PostgreSQL & Server-Side Persistence**: Wire `backend/` to a live PostgreSQL instance using the existing schemas and triggers in `database/`, replacing browser `localStorage` with server-enforced JWT/session auth and multi-user synchronization.
- **Live MQTT / OPC-UA IoT Streaming**: Implement an active MQTT broker subscriber (`MQTT_BROKER_URL`) and streaming ingestion queue to ingest continuous sub-meter telemetry without manual batch uploads or REST polling.
- **Automated Carbon Forecasting & AI Predictions**: Add time-series forecasting models over historical production and emission calculations to project Scope 1/2/3 trajectories against reduction targets.
- **Automated Supplier Sustainability Scoring**: Compute composite supplier scorecards combining primary-data ratio, verification timeliness, anomaly frequency, and year-over-year emission intensity trends.
- **External Emission Factor Registry Sync**: Integrate scheduled imports from authoritative factor APIs (e.g., DEFRA, EPA, ecoinvent, India CEA) with automated version deprecation alerts.
- **Regulatory Compliance Templates & ERP Connectors**: Add automated export packs formatted for EU CBAM, EU Battery/Digital Product Passport schemas, and GHG Protocol / ISO 14064-1 filings alongside SAP/ERP webhook sync.
- **Optional Public Blockchain Anchoring**: Periodically anchor the latest CapAndTrace SHA-256 Merkle/chain root hash to a public or consortium distributed ledger for external non-repudiation.

---

## 12. Project Advantages and Impact

- **Unified Carbon + Custody Traceability**: Connecting physical inventory, raw-material import origins, incoming/outgoing freight, and BOM carbon accounting eliminates reconciliation gaps between sustainability teams and supply-chain operations.
- **Hotspot Identification Across Tiers**: Recursive BOM roll-up and stage/machine production analysis highlight exact components, utility sources, transport corridors, and sub-tier suppliers driving the largest CO2e share.
- **Audit-Grade Data Quality & Tamper Detection**: Versioned emission factors embedded per calculation line, automated anomaly rules, duplicate bill checks, and SHA-256 hash chaining ensure every reported number is reproducible and verifiable.
- **Applicable Across Heavy & Discrete Manufacturing**: Pre-configured industry templates and multi-unit normalization support **Automotive**, **Electronics**, **Mining**, **Food & Agriculture**, **Textiles**, **Construction**, and **Chemicals** supply chains.

---

## 13. Contributing and License

### Contributing Guidelines
1. Fork the repository and create a feature branch from `main` (e.g., `git checkout -b feat/your-feature`).
2. Keep frontend UI/services under `frontend/src/`, Express endpoints/controllers under `backend/src/`, and relational DDL/seeds under `database/`.
3. Run type-checking and production build verification before opening a pull request:
   ```bash
   npm run lint
   npm run build
   ```
4. Document any new environment variables in `.env.example` without committing secrets, and open a pull request with a clear summary of changes and verification steps.

### License
No `LICENSE` file is currently specified in this repository. All rights remain with the repository author unless a license is explicitly added.
