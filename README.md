# CapAndTrace — Industrial Supply Chain Scope 3 Carbon Ledger

Full-stack Scope 3 carbon accounting, recursive Bill of Materials (BOM) roll-up, anomaly detection, and Product & Supply Chain Ledger backed by a Web Crypto SHA-256 hash-chained audit trail.

## Project Structure

```text
CapAndTrace/
├── frontend/                 # React 19 + TypeScript + Vite + Tailwind CSS SPA
│   ├── public/assets/        # Static public assets
│   ├── src/
│   │   ├── components/       # LoginScreen, BomEmissionsTree, StatusBadge
│   │   ├── layouts/          # Primary workspace shell & navigation (Layout.tsx)
│   │   ├── pages/            # Business Hub, Carbon Dashboard, Supply Chain Ledger, BOM, Review, Scenarios, Reports, Admin, Public QR Passport
│   │   ├── context/          # AppContext session & state orchestration
│   │   ├── services/         # Calculation, Rollup, Validation, Anomaly, Ledger, Workflow, Report & Repository engines
│   │   ├── styles/           # Global Tailwind v4 & print CSS
│   │   └── types/            # Shared TypeScript domain interfaces
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── backend/                  # Express + TypeScript API server (port 3000)
│   ├── src/
│   │   ├── config/           # Environment & path resolution (env.ts)
│   │   ├── controllers/      # Request handlers (anomalyController.ts, healthController.ts)
│   │   ├── middleware/       # Error handling middleware
│   │   ├── routes/           # Express router (/api/explain-anomaly, /api/health)
│   │   ├── services/         # Server-side @google/genai anomaly explanation proxy
│   │   └── server.ts         # Express entry point (API + Vite dev middleware / static dist)
│   ├── package.json
│   └── tsconfig.json
│
├── database/                 # Seeds, reference schemas, migrations & audit queries
│   ├── schema/               # Core relational DDL (001_initial_schema.sql)
│   ├── migrations/           # Supply chain & immutable ledger trigger DDL
│   ├── seeds/                # Demo organizations, BOMs, supply chain records & ledger seed (seed.ts)
│   ├── queries/              # Analytical Scope 3 & ledger integrity SQL queries
│   └── README.md
│
├── docs/                     # Architecture & API documentation
├── .env.example
├── .gitignore
├── package.json
└── tsconfig.json
```

## Scripts (Project Root)

- `npm run dev`: Starts the Express backend (`backend/src/server.ts`) with Vite dev middleware serving `frontend/` on port `3000`.
- `npm run build`: Builds the production frontend bundle into `dist/` via `frontend/vite.config.ts`.
- `npm start`: Starts the production Express server serving `dist/` and `/api/*`.
- `npm run lint`: Type-checks both `frontend/tsconfig.json` and `backend/tsconfig.json`.
