# CapAndTrace Database Layer

This directory contains the data seed, relational reference schemas, migrations, and audit queries for **CapAndTrace**.

## Current Persistence Architecture
- **Active Runtime Store**: Client-side in-memory database hydrated from `database/seeds/seed.ts` and persisted in `localStorage` (`capandtrace_db_v1`) via `frontend/src/services/repository.ts`.
- **Cryptographic Integrity**: Every submission, approval, inventory update, material procurement/import, incoming receipt, and outgoing dispatch appends a canonical Web Crypto SHA-256 hash-chained event to `ledgerEvents`.
- **Credential Verification**: Demo and newly registered business accounts verify passcodes against salted SHA-256 digests (`salt:sha256(salt:secret)`).

## Directory Contents
- `seeds/seed.ts`: Pre-seeded organizations (`Apex EV Motors`, `NovaGrid Electronics`, Tier-1/Tier-2 suppliers, Auditor, Admin), industry templates, emission factors, EV & Food & Electronics BOMs, supply chain records, and initial ledger events.
- `schema/001_initial_schema.sql`: PostgreSQL DDL mirroring the TypeScript domain model (`frontend/src/types/domain.ts`).
- `migrations/001_supply_chain_ledger.sql`: Supply chain inventory/procurement/delivery tables plus an append-only database trigger preventing `UPDATE`/`DELETE` on `ledger_events`.
- `migrations/002_factory_monitoring_and_reporting.sql`: Factory facilities, departments, production stages, machines, utility bills & extracted bill data, sensor devices & readings, emission calculations, production records, anomaly records, generated report snapshots, and reporting/deduplication indexes.
- `queries/scope3_and_ledger_queries.sql`: Reference SQL queries for product footprint aggregation and hash-chain continuity inspection.
