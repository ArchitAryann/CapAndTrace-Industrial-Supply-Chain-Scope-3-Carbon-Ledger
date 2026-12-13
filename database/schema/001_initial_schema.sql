-- CapAndTrace: Core Scope 3 Carbon Accounting & Ledger Schema (PostgreSQL Reference DDL)
-- Mirrors entities defined in frontend/src/types/domain.ts for relational DB deployment.

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('manufacturer', 'supplier', 'auditor')),
  region TEXT NOT NULL,
  industry_focus TEXT,
  contact_email TEXT NOT NULL,
  registration_code TEXT
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('manufacturer', 'supplier', 'auditor', 'admin', 'public')),
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  title TEXT NOT NULL,
  password_hash TEXT
);

CREATE TABLE emission_factors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  kg_co2e_per_unit NUMERIC(14, 6) NOT NULL,
  source_standard TEXT NOT NULL,
  region TEXT NOT NULL,
  version TEXT NOT NULL,
  effective_from DATE NOT NULL,
  deprecated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  industry TEXT NOT NULL,
  mass_kg NUMERIC(14, 4) NOT NULL,
  unit TEXT NOT NULL,
  description TEXT,
  manufacturer_org_id TEXT NOT NULL REFERENCES organizations(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE batches (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_code TEXT NOT NULL,
  quantity_units INTEGER NOT NULL,
  production_date DATE NOT NULL,
  status TEXT NOT NULL,
  traceability_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE components (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT NOT NULL REFERENCES batches(id),
  parent_id TEXT REFERENCES components(id),
  name TEXT NOT NULL,
  material_type TEXT NOT NULL,
  quantity NUMERIC(14, 4) NOT NULL,
  unit TEXT NOT NULL,
  mass_kg NUMERIC(14, 4) NOT NULL,
  stage TEXT NOT NULL,
  assigned_supplier_id TEXT REFERENCES organizations(id),
  deadline DATE,
  is_manufacturer_own_stage BOOLEAN DEFAULT FALSE
);

CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES batches(id),
  component_id TEXT NOT NULL REFERENCES components(id),
  supplier_org_id TEXT NOT NULL REFERENCES organizations(id),
  submitted_by_user_id TEXT NOT NULL REFERENCES users(id),
  revision INTEGER NOT NULL,
  parent_submission_id TEXT REFERENCES submissions(id),
  status TEXT NOT NULL,
  stage TEXT NOT NULL,
  data_source TEXT NOT NULL,
  total_co2e_kg NUMERIC(14, 4) NOT NULL,
  data_quality_score INTEGER NOT NULL,
  payload_json JSONB NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE ledger_events (
  event_id TEXT PRIMARY KEY,
  sequence BIGINT NOT NULL UNIQUE,
  batch_id TEXT NOT NULL,
  component_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  previous_event_hash CHAR(64) NOT NULL,
  event_hash CHAR(64) NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
