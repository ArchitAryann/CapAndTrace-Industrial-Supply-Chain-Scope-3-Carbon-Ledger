-- Analytical & Audit Reference Queries for CapAndTrace

-- 1. Business-scoped product carbon footprint summary
SELECT
  p.id AS product_id,
  p.name AS product_name,
  p.sku,
  COUNT(DISTINCT b.id) AS batch_count,
  COALESCE(SUM(s.total_co2e_kg), 0) AS total_co2e_kg
FROM products p
LEFT JOIN batches b ON b.product_id = p.id
LEFT JOIN submissions s ON s.batch_id = b.id AND s.status NOT IN ('Draft', 'Rejected')
WHERE p.manufacturer_org_id = :organization_id
GROUP BY p.id, p.name, p.sku
ORDER BY total_co2e_kg DESC;

-- 2. Verify sequential ledger chain continuity
SELECT
  sequence,
  event_id,
  event_type,
  previous_event_hash,
  event_hash,
  LAG(event_hash) OVER (ORDER BY sequence) AS expected_previous_hash
FROM ledger_events
ORDER BY sequence ASC;
