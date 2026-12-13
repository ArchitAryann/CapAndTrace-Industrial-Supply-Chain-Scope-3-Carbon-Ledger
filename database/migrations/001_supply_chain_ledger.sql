-- Migration 001: Supply Chain Inventory, Procurement, Deliveries, and Append-Only Ledger Guardrails

CREATE TABLE product_inventory (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT REFERENCES batches(id),
  product_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity_produced NUMERIC(14, 2) NOT NULL,
  available_stock NUMERIC(14, 2) NOT NULL,
  unit TEXT NOT NULL,
  production_date DATE NOT NULL,
  warehouse_location TEXT NOT NULL,
  status TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE raw_material_procurements (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  bom_component_id TEXT REFERENCES components(id),
  material_name TEXT NOT NULL,
  material_grade TEXT NOT NULL,
  quantity NUMERIC(14, 2) NOT NULL,
  unit TEXT NOT NULL,
  supplier_org_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  origin_country TEXT NOT NULL,
  origin_location TEXT NOT NULL,
  is_imported BOOLEAN NOT NULL DEFAULT FALSE,
  import_source_details TEXT NOT NULL,
  purchase_order_ref TEXT NOT NULL,
  purchase_date DATE NOT NULL,
  arrival_date DATE NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE incoming_deliveries (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  procurement_id TEXT REFERENCES raw_material_procurements(id),
  supplier_org_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  item_category TEXT NOT NULL,
  quantity_received NUMERIC(14, 2) NOT NULL,
  unit TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  delivery_date DATE NOT NULL,
  transport_mode TEXT NOT NULL,
  carrier_name TEXT NOT NULL,
  tracking_ref TEXT NOT NULL,
  distance_km NUMERIC(12, 2) NOT NULL,
  estimated_transport_co2e_kg NUMERIC(14, 4) NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE outgoing_deliveries (
  id TEXT PRIMARY KEY,
  owner_org_id TEXT NOT NULL REFERENCES organizations(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  batch_id TEXT REFERENCES batches(id),
  inventory_id TEXT REFERENCES product_inventory(id),
  product_name TEXT NOT NULL,
  quantity NUMERIC(14, 2) NOT NULL,
  unit TEXT NOT NULL,
  customer_org_id TEXT,
  customer_name TEXT NOT NULL,
  customer_region TEXT NOT NULL,
  delivery_destination TEXT NOT NULL,
  dispatch_date DATE NOT NULL,
  transport_mode TEXT NOT NULL,
  carrier_name TEXT NOT NULL,
  tracking_ref TEXT NOT NULL,
  distance_km NUMERIC(12, 2) NOT NULL,
  estimated_transport_co2e_kg NUMERIC(14, 4) NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce append-only immutability on ledger_events in PostgreSQL deployments
CREATE OR REPLACE FUNCTION prevent_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'ledger_events is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_events_immutable
BEFORE UPDATE OR DELETE ON ledger_events
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();
