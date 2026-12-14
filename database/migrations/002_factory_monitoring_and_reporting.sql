-- Migration 002: Factory Carbon Monitoring, Bill Extraction, Sensor Telemetry, Anomaly Detection & Reporting
-- Extends 001_initial_schema.sql and 001_supply_chain_ledger.sql

CREATE TABLE factories (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  location TEXT NOT NULL,
  region TEXT NOT NULL,
  grid_factor_id TEXT REFERENCES emission_factors(id),
  industry TEXT NOT NULL,
  operating_hours_per_day NUMERIC(6, 2) NOT NULL DEFAULT 16,
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_org_id, code)
);

CREATE TABLE production_departments (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  manager_name TEXT NOT NULL,
  UNIQUE (factory_id, code)
);

CREATE TABLE production_stages (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sequence_order INTEGER NOT NULL,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  target_co2e_per_unit NUMERIC(14, 4),
  UNIQUE (factory_id, name)
);

CREATE TABLE factory_machines (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  machine_type TEXT NOT NULL,
  rated_power_kw NUMERIC(10, 2) NOT NULL DEFAULT 0,
  fuel_type TEXT NOT NULL,
  baseline_kwh_per_hour NUMERIC(10, 3) NOT NULL DEFAULT 0,
  baseline_fuel_per_hour NUMERIC(10, 3) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('Operational', 'Maintenance', 'Standby')),
  UNIQUE (factory_id, code)
);

CREATE TABLE utility_bills (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  bill_category TEXT NOT NULL,
  provider_name TEXT NOT NULL,
  bill_number TEXT NOT NULL,
  billing_date DATE NOT NULL,
  billing_period_start DATE NOT NULL,
  billing_period_end DATE NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  file_sha256 CHAR(64) NOT NULL,
  extraction_method TEXT NOT NULL,
  extraction_confidence NUMERIC(5, 2) NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL,
  measurement_type TEXT NOT NULL CHECK (measurement_type IN ('Verified Measurement', 'Estimated')),
  duplicate_warning TEXT,
  duplicate_of_bill_id TEXT REFERENCES utility_bills(id),
  uploaded_by_user_id TEXT NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE extracted_bill_data (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL UNIQUE REFERENCES utility_bills(id) ON DELETE CASCADE,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  raw_extracted_json JSONB NOT NULL,
  verified_data_json JSONB NOT NULL,
  total_consumption NUMERIC(14, 4) NOT NULL,
  consumption_unit TEXT NOT NULL,
  total_bill_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sensor_devices (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  sensor_code TEXT NOT NULL,
  name TEXT NOT NULL,
  sensor_type TEXT NOT NULL,
  default_unit TEXT NOT NULL,
  protocol TEXT NOT NULL,
  connectivity_status TEXT NOT NULL,
  last_reading_at TIMESTAMPTZ,
  expected_interval_minutes INTEGER NOT NULL DEFAULT 60,
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (owner_org_id, sensor_code)
);

CREATE TABLE sensor_readings (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  sensor_id TEXT NOT NULL REFERENCES sensor_devices(id),
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  reading_timestamp TIMESTAMPTZ NOT NULL,
  sensor_type TEXT NOT NULL,
  raw_value NUMERIC(14, 4) NOT NULL,
  raw_unit TEXT NOT NULL,
  normalized_value NUMERIC(14, 4) NOT NULL,
  normalized_unit TEXT NOT NULL,
  data_origin TEXT NOT NULL,
  quality_flag TEXT NOT NULL,
  reading_hash CHAR(64) NOT NULL,
  import_batch_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (owner_org_id, sensor_id, reading_timestamp)
);

CREATE TABLE emission_calculations (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  source_type TEXT NOT NULL CHECK (source_type IN ('Bill', 'Sensor')),
  source_record_id TEXT NOT NULL,
  source_reference TEXT NOT NULL,
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  product_id TEXT REFERENCES products(id),
  billing_or_reading_date DATE NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('Scope 1', 'Scope 2', 'Scope 3')),
  energy_category TEXT NOT NULL,
  activity_quantity NUMERIC(14, 4) NOT NULL,
  activity_unit TEXT NOT NULL,
  normalized_quantity NUMERIC(14, 4) NOT NULL,
  normalized_unit TEXT NOT NULL,
  factor_id TEXT NOT NULL REFERENCES emission_factors(id),
  factor_code TEXT NOT NULL,
  factor_name TEXT NOT NULL,
  factor_version TEXT NOT NULL,
  factor_source TEXT NOT NULL,
  factor_region TEXT NOT NULL,
  factor_kg_co2e_per_unit NUMERIC(14, 6) NOT NULL,
  co2e_kg NUMERIC(16, 4) NOT NULL,
  co2e_tonnes NUMERIC(16, 6) NOT NULL,
  measurement_quality TEXT NOT NULL CHECK (measurement_quality IN ('Verified Measurement', 'Estimated')),
  calculation_breakdown TEXT NOT NULL,
  double_count_excluded BOOLEAN NOT NULL DEFAULT FALSE,
  double_count_note TEXT,
  reversed_calculation_id TEXT REFERENCES emission_calculations(id),
  is_reversal BOOLEAN NOT NULL DEFAULT FALSE,
  ledger_event_id TEXT NOT NULL REFERENCES ledger_events(event_id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE production_records (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  product_id TEXT REFERENCES products(id),
  record_date DATE NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  quantity_produced NUMERIC(14, 2) NOT NULL,
  unit TEXT NOT NULL,
  operating_hours NUMERIC(8, 2) NOT NULL DEFAULT 0,
  seasonal_factor TEXT NOT NULL DEFAULT 'Normal',
  notes TEXT,
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE anomaly_records (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  factory_id TEXT NOT NULL REFERENCES factories(id),
  department_id TEXT NOT NULL REFERENCES production_departments(id),
  stage_id TEXT NOT NULL REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  source_type TEXT NOT NULL,
  source_ref_id TEXT NOT NULL,
  source_label TEXT NOT NULL,
  detection_date TIMESTAMPTZ NOT NULL,
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  expected_value NUMERIC(14, 4) NOT NULL,
  observed_value NUMERIC(14, 4) NOT NULL,
  unit TEXT NOT NULL,
  percentage_deviation NUMERIC(10, 2) NOT NULL,
  z_score NUMERIC(8, 3),
  production_context TEXT NOT NULL,
  explanation TEXT NOT NULL,
  suggested_action TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Open', 'Investigating', 'Resolved', 'Dismissed')),
  assigned_to TEXT,
  resolution_notes TEXT,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE generated_reports (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  title TEXT NOT NULL,
  report_scope TEXT NOT NULL,
  factory_id TEXT REFERENCES factories(id),
  department_id TEXT REFERENCES production_departments(id),
  stage_id TEXT REFERENCES production_stages(id),
  machine_id TEXT REFERENCES factory_machines(id),
  product_id TEXT REFERENCES products(id),
  emission_scope_filter TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('PDF', 'XLSX', 'CSV')),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  generated_by_user_id TEXT NOT NULL REFERENCES users(id),
  generated_by_name TEXT NOT NULL,
  total_co2e_kg NUMERIC(16, 4) NOT NULL,
  total_co2e_tonnes NUMERIC(16, 6) NOT NULL,
  scope1_kg NUMERIC(16, 4) NOT NULL,
  scope2_kg NUMERIC(16, 4) NOT NULL,
  scope3_kg NUMERIC(16, 4) NOT NULL,
  anomaly_count INTEGER NOT NULL DEFAULT 0,
  snapshot_json JSONB NOT NULL
);

-- Reporting & Deduplication Indexes
CREATE INDEX idx_utility_bills_org_period ON utility_bills (owner_org_id, factory_id, billing_period_start, billing_period_end);
CREATE INDEX idx_utility_bills_hash ON utility_bills (owner_org_id, file_sha256);
CREATE INDEX idx_sensor_readings_org_ts ON sensor_readings (owner_org_id, factory_id, sensor_id, reading_timestamp DESC);
CREATE INDEX idx_emission_calc_org_stage_date ON emission_calculations (owner_org_id, factory_id, stage_id, billing_or_reading_date);
CREATE INDEX idx_anomaly_records_org_status ON anomaly_records (owner_org_id, status, severity);
CREATE INDEX idx_generated_reports_org_date ON generated_reports (owner_org_id, generated_at DESC);
