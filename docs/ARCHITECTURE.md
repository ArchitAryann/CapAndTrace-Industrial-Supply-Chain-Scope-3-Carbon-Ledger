# CapAndTrace Architecture Overview

## Layered Monorepo Layout
- **`frontend/`**: React 19 + TypeScript + Tailwind CSS v4 SPA bundled by Vite 8.
  - `src/pages/`: Role-scoped views (`BusinessDashboardSelectionPage`, `DashboardPage`, `SupplyChainLedgerPage`, `ProductsBomPage`, `SupplierPortalPage`, `ReviewQueuePage`, `ScenariosPage`, `LedgerExplorerPage`, `ReportsPage`, `AdminPage`, `PublicPassportPage`, `ArchitecturePage`).
  - `src/layouts/`: Primary navigation shell (`Layout.tsx`).
  - `src/components/`: Reusable UI components (`LoginScreen`, `BomEmissionsTree`, `StatusBadge`).
  - `src/services/`: Pure TypeScript calculation, rollup, validation, anomaly detection, workflow, reporting, SHA-256 ledger, and tenant-isolated repository engines.
- **`backend/`**: Express + TypeScript API server (`backend/src/server.ts`) running on port `3000`.
  - Exposes `/api/explain-anomaly` (server-side Gemini AI proxy with deterministic client fallback) and `/api/health`.
  - Mounts Vite dev middleware in development and serves the compiled `dist/` bundle in production.
- **`database/`**: Canonical seed data (`seeds/seed.ts`) plus PostgreSQL reference schemas (`schema/`), migrations (`migrations/`), and audit queries (`queries/`).

## Communication Flow
1. Browser SPA (`frontend/`) -> `POST /api/explain-anomaly` -> Express Router (`backend/src/routes/apiRoutes.ts`) -> Controller (`anomalyController.ts`) -> Gemini Service (`geminiService.ts`).
2. Browser SPA (`frontend/`) -> `frontend/src/services/repository.ts` -> `database/seeds/seed.ts` & `localStorage` (`capandtrace_db_v1`).
