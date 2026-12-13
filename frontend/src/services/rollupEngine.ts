import { calculateEmissionsIntensity, round2 } from './calculationEngine';
import type {
  Batch,
  BatchRollupResult,
  BomEdge,
  Component,
  EmissionFactor,
  Organization,
  Product,
  RollupNode,
  Submission,
} from '../types/domain';

/**
 * Selects the latest active submission for a component within a batch
 * (prefers higher revision, then most recent updatedAt).
 */
export function getLatestSubmissionForComponent(
  submissions: Submission[],
  batchId: string,
  componentId: string
): Submission | null {
  const matching = submissions
    .filter((s) => s.batchId === batchId && s.componentId === componentId)
    .sort((a, b) => {
      if (b.revision !== a.revision) return b.revision - a.revision;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  return matching[0] ?? null;
}

/**
 * Recursive BOM Roll-Up Engine.
 *
 * Traverses the Bill of Materials (BOM) tree starting from root components (parentId === null)
 * or BomEdge relationships, and recursively computes:
 *   Node Total Emissions = Own-Stage Emissions + Sum(Children Total Emissions)
 *   Emissions Intensity = Total Batch Emissions (kg CO2e) / Product Mass (kg)
 *
 * Missing submissions are marked "Pending" while still computing partial totals
 * and an explicit completeness percentage across assigned BOM nodes.
 */
export function rollupBatchEmissions(
  batch: Batch,
  product: Product,
  components: Component[],
  bomEdges: BomEdge[],
  submissions: Submission[],
  organizations: Organization[]
): BatchRollupResult {
  const batchComponents = components.filter((c) => c.batchId === batch.id);
  const orgMap = new Map(organizations.map((o) => [o.id, o]));

  // Build parent -> children map from component.parentId and fallback bomEdges
  const childrenMap = new Map<string, Component[]>();
  const childEdgeQtyMap = new Map<string, number>();

  for (const edge of bomEdges.filter((e) => e.batchId === batch.id)) {
    childEdgeQtyMap.set(edge.childComponentId, edge.quantityPerParent);
  }

  const rootComponents: Component[] = [];
  for (const comp of batchComponents) {
    if (!comp.parentId) {
      rootComponents.push(comp);
    } else {
      const list = childrenMap.get(comp.parentId) ?? [];
      list.push(comp);
      childrenMap.set(comp.parentId, list);
    }
  }

  let assignedNodesCount = 0;
  let reportedNodesCount = 0;
  let approvedNodesCount = 0;
  let qualityScoreSum = 0;
  let qualityScoreCount = 0;
  let openAnomaliesCount = 0;
  let criticalAnomaliesCount = 0;
  let pendingReviewsCount = 0;

  const stageTotals = new Map<string, number>();
  const supplierStats = new Map<
    string,
    {
      supplierOrgId: string;
      supplierName: string;
      co2eKg: number;
      qualitySum: number;
      qualityCount: number;
      anomalyCount: number;
      submissionCount: number;
      approvedCount: number;
    }
  >();
  const hotspotTotals = new Map<string, { label: string; category: string; co2eKg: number }>();

  const visited = new Set<string>();

  function buildNode(comp: Component): RollupNode {
    // Guard against accidental cycles in BOM
    if (visited.has(comp.id)) {
      return {
        component: comp,
        supplierName: 'Cycle Guard',
        latestSubmission: null,
        status: 'Pending',
        ownCo2eKg: 0,
        childrenCo2eKg: 0,
        totalCo2eKg: 0,
        contributionPct: 0,
        hasData: false,
        children: [],
      };
    }
    visited.add(comp.id);

    const childrenComps = childrenMap.get(comp.id) ?? [];
    const childNodes = childrenComps.map(buildNode);
    const childrenCo2eKg = round2(childNodes.reduce((sum, ch) => sum + ch.totalCo2eKg, 0));

    const latestSub = getLatestSubmissionForComponent(submissions, batch.id, comp.id);
    const hasSubmittedData = Boolean(
      latestSub && latestSub.status !== 'Draft' && latestSub.status !== 'Rejected'
    );
    const ownCo2eKg = hasSubmittedData && latestSub ? round2(latestSub.totalCo2eKg) : 0;

    if (comp.assignedSupplierId || comp.isManufacturerOwnStage) {
      assignedNodesCount += 1;
      if (hasSubmittedData && latestSub) {
        reportedNodesCount += 1;
        qualityScoreSum += latestSub.dataQualityScore;
        qualityScoreCount += 1;

        if (latestSub.status === 'Approved' || latestSub.status === 'Locked') {
          approvedNodesCount += 1;
        }
        if (latestSub.status === 'Submitted' || latestSub.status === 'Under Review') {
          pendingReviewsCount += 1;
        }
        if (
          latestSub.anomalyResult.flagged &&
          latestSub.status !== 'Approved' &&
          latestSub.status !== 'Locked'
        ) {
          openAnomaliesCount += latestSub.anomalyResult.flags.length;
          criticalAnomaliesCount += latestSub.anomalyResult.flags.filter(
            (f) => f.severity === 'Critical'
          ).length;
        }
      }
    }

    // Aggregate stage, supplier, and hotspots
    if (ownCo2eKg > 0 && latestSub) {
      stageTotals.set(comp.stage, round2((stageTotals.get(comp.stage) ?? 0) + ownCo2eKg));

      const orgId = comp.assignedSupplierId ?? product.manufacturerOrgId;
      const org = orgMap.get(orgId);
      const supplierName = org?.name ?? (comp.isManufacturerOwnStage ? 'Manufacturer (Own Stage)' : 'Unassigned');

      const existingSup = supplierStats.get(orgId) ?? {
        supplierOrgId: orgId,
        supplierName,
        co2eKg: 0,
        qualitySum: 0,
        qualityCount: 0,
        anomalyCount: 0,
        submissionCount: 0,
        approvedCount: 0,
      };
      existingSup.co2eKg = round2(existingSup.co2eKg + ownCo2eKg);
      existingSup.qualitySum += latestSub.dataQualityScore;
      existingSup.qualityCount += 1;
      existingSup.submissionCount += 1;
      existingSup.anomalyCount += latestSub.anomalyResult.flags.length;
      if (latestSub.status === 'Approved' || latestSub.status === 'Locked') {
        existingSup.approvedCount += 1;
      }
      supplierStats.set(orgId, existingSup);

      // Hotspots from lines + direct gas leakage
      for (const line of latestSub.lines) {
        if (line.co2eKg <= 0) continue;
        const key = line.label;
        const existingHotspot = hotspotTotals.get(key) ?? {
          label: line.label,
          category: line.factorName.split('(')[0].trim(),
          co2eKg: 0,
        };
        existingHotspot.co2eKg = round2(existingHotspot.co2eKg + line.co2eKg);
        hotspotTotals.set(key, existingHotspot);
      }

      if (latestSub.gasCo2eKg > 0) {
        const refKey = `Direct GHG / Refrigerant (${latestSub.gasBreakdown?.refrigerantType || 'GWP'})`;
        const existingGas = hotspotTotals.get(refKey) ?? {
          label: refKey,
          category: 'Direct Process & Refrigerant',
          co2eKg: 0,
        };
        existingGas.co2eKg = round2(existingGas.co2eKg + latestSub.gasCo2eKg);
        hotspotTotals.set(refKey, existingGas);
      }
    }

    const totalCo2eKg = round2(ownCo2eKg + childrenCo2eKg);
    const org = comp.assignedSupplierId ? orgMap.get(comp.assignedSupplierId) : undefined;

    return {
      component: comp,
      supplierName:
        org?.name ?? (comp.isManufacturerOwnStage ? 'Apex EV Motors (Own Stage)' : 'Unassigned'),
      latestSubmission: latestSub,
      status: latestSub ? latestSub.status : 'Pending',
      ownCo2eKg,
      childrenCo2eKg,
      totalCo2eKg,
      contributionPct: 0, // filled after root total is known
      hasData: hasSubmittedData,
      children: childNodes,
    };
  }

  const tree = rootComponents.map(buildNode);
  const totalCo2eKg = round2(tree.reduce((sum, node) => sum + node.totalCo2eKg, 0));

  function assignPercentages(node: RollupNode) {
    node.contributionPct = totalCo2eKg > 0 ? round2((node.totalCo2eKg / totalCo2eKg) * 100) : 0;
    for (const child of node.children) {
      assignPercentages(child);
    }
  }
  tree.forEach(assignPercentages);

  const intensityKgCo2ePerKg = calculateEmissionsIntensity(totalCo2eKg, product.massKg);
  const completenessPct =
    assignedNodesCount > 0 ? Math.round((reportedNodesCount / assignedNodesCount) * 100) : 0;
  const averageDataQualityScore =
    qualityScoreCount > 0 ? Math.round(qualityScoreSum / qualityScoreCount) : 0;

  const byStage = Array.from(stageTotals.entries())
    .map(([stage, co2eKg]) => ({
      stage,
      co2eKg,
      pct: totalCo2eKg > 0 ? round2((co2eKg / totalCo2eKg) * 100) : 0,
    }))
    .sort((a, b) => b.co2eKg - a.co2eKg);

  const bySupplier = Array.from(supplierStats.values())
    .map((s) => ({
      supplierOrgId: s.supplierOrgId,
      supplierName: s.supplierName,
      co2eKg: s.co2eKg,
      pct: totalCo2eKg > 0 ? round2((s.co2eKg / totalCo2eKg) * 100) : 0,
      avgQualityScore: s.qualityCount > 0 ? Math.round(s.qualitySum / s.qualityCount) : 0,
      anomalyCount: s.anomalyCount,
      submissionCount: s.submissionCount,
      approvedCount: s.approvedCount,
    }))
    .sort((a, b) => b.co2eKg - a.co2eKg);

  const hotspots = Array.from(hotspotTotals.values())
    .map((h) => ({
      ...h,
      pct: totalCo2eKg > 0 ? round2((h.co2eKg / totalCo2eKg) * 100) : 0,
    }))
    .sort((a, b) => b.co2eKg - a.co2eKg);

  return {
    batch,
    product,
    tree,
    totalCo2eKg,
    intensityKgCo2ePerKg,
    assignedNodesCount,
    reportedNodesCount,
    approvedNodesCount,
    completenessPct,
    averageDataQualityScore,
    openAnomaliesCount,
    criticalAnomaliesCount,
    pendingReviewsCount,
    byStage,
    bySupplier,
    hotspots,
  };
}

/**
 * Computes business-wide Scope 1, Scope 2, Scope 3, product-wise, supplier-wise,
 * transportation, and chronological historical emissions strictly scoped to the
 * logged-in business organization (or across all supply chains for Auditor/Admin).
 */
export function computeBusinessCarbonAnalytics(params: {
  organizationId: string;
  organizationName: string;
  role: string;
  products: Product[];
  batches: Batch[];
  components: Component[];
  bomEdges: BomEdge[];
  submissions: Submission[];
  organizations: Organization[];
  emissionFactors: EmissionFactor[];
  incomingDeliveries: import('../types/domain').IncomingDelivery[];
  outgoingDeliveries: import('../types/domain').OutgoingDelivery[];
}): import('../types/domain').BusinessCarbonAnalytics {
  const {
    organizationId,
    organizationName,
    role,
    products,
    batches,
    components,
    bomEdges,
    submissions,
    organizations,
    emissionFactors,
    incomingDeliveries,
    outgoingDeliveries,
  } = params;

  const isGlobalViewer = role === 'auditor' || role === 'admin';
  const isSupplier = role === 'supplier';

  const scopedProducts = isGlobalViewer
    ? products
    : isSupplier
      ? products.filter((p) =>
          components.some((c) => c.productId === p.id && c.assignedSupplierId === organizationId)
        )
      : products.filter((p) => p.manufacturerOrgId === organizationId);

  const scopedProductIds = new Set(scopedProducts.map((p) => p.id));
  const scopedBatches = batches.filter((b) => scopedProductIds.has(b.productId));
  const scopedBatchIds = new Set(scopedBatches.map((b) => b.id));

  const factorMap = new Map(emissionFactors.map((f) => [f.id, f]));
  const orgMap = new Map(organizations.map((o) => [o.id, o]));
  const compMap = new Map(components.map((c) => [c.id, c]));

  let scope1Kg = 0;
  let scope2Kg = 0;
  let scope3Kg = 0;
  let bomTransportKg = 0;

  const productStatsMap = new Map<
    string,
    {
      product: Product;
      batchIds: Set<string>;
      totalCo2eKg: number;
      scope1Kg: number;
      scope2Kg: number;
      scope3Kg: number;
    }
  >();

  for (const prod of scopedProducts) {
    productStatsMap.set(prod.id, {
      product: prod,
      batchIds: new Set(scopedBatches.filter((b) => b.productId === prod.id).map((b) => b.id)),
      totalCo2eKg: 0,
      scope1Kg: 0,
      scope2Kg: 0,
      scope3Kg: 0,
    });
  }

  const supplierAgg = new Map<
    string,
    { supplierOrgId: string; supplierName: string; totalCo2eKg: number; qualitySum: number; count: number }
  >();
  const transportBreakdown: import('../types/domain').BusinessCarbonAnalytics['transportBreakdown'] = [];
  const historyBuckets = new Map<
    string,
    { period: string; scope1Kg: number; scope2Kg: number; scope3Kg: number; transportKg: number }
  >();

  const addHistory = (dateStr: string, s1: number, s2: number, s3: number, tr: number) => {
    const period = (dateStr || '2026-11').slice(0, 7);
    const cur = historyBuckets.get(period) ?? {
      period,
      scope1Kg: 0,
      scope2Kg: 0,
      scope3Kg: 0,
      transportKg: 0,
    };
    cur.scope1Kg = round2(cur.scope1Kg + s1);
    cur.scope2Kg = round2(cur.scope2Kg + s2);
    cur.scope3Kg = round2(cur.scope3Kg + s3);
    cur.transportKg = round2(cur.transportKg + tr);
    historyBuckets.set(period, cur);
  };

  // Deduplicate latest submission per (batchId, componentId)
  const scopedComponents = components.filter((c) => {
    if (!scopedBatchIds.has(c.batchId)) return false;
    if (isSupplier) return c.assignedSupplierId === organizationId;
    return true;
  });

  for (const comp of scopedComponents) {
    const latest = getLatestSubmissionForComponent(submissions, comp.batchId, comp.id);
    if (!latest || latest.status === 'Draft' || latest.status === 'Rejected') continue;

    const batch = batches.find((b) => b.id === comp.batchId);
    const product = batch ? products.find((p) => p.id === batch.productId) : undefined;
    const isOwnOperation = isSupplier
      ? comp.assignedSupplierId === organizationId
      : Boolean(comp.isManufacturerOwnStage || comp.assignedSupplierId === organizationId);

    let subS1 = 0;
    let subS2 = 0;
    let subS3 = 0;
    let subTr = 0;

    for (const line of latest.lines) {
      const factor = factorMap.get(line.factorId);
      const cat = factor?.category ?? '';
      const isTransportLine =
        cat === 'Transport' ||
        comp.stage.toLowerCase().includes('transport') ||
        line.fieldKey.includes('transport');

      if (isTransportLine) {
        subTr = round2(subTr + line.co2eKg);
        subS3 = round2(subS3 + line.co2eKg);
      } else if (isOwnOperation && cat === 'Fuel') {
        subS1 = round2(subS1 + line.co2eKg);
      } else if (isOwnOperation && cat === 'Electricity') {
        subS2 = round2(subS2 + line.co2eKg);
      } else {
        subS3 = round2(subS3 + line.co2eKg);
      }
    }

    if (latest.gasCo2eKg > 0) {
      if (comp.stage.toLowerCase().includes('transport')) {
        subTr = round2(subTr + latest.gasCo2eKg);
        subS3 = round2(subS3 + latest.gasCo2eKg);
      } else if (isOwnOperation) {
        subS1 = round2(subS1 + latest.gasCo2eKg);
      } else {
        subS3 = round2(subS3 + latest.gasCo2eKg);
      }
    }

    scope1Kg = round2(scope1Kg + subS1);
    scope2Kg = round2(scope2Kg + subS2);
    scope3Kg = round2(scope3Kg + subS3);
    bomTransportKg = round2(bomTransportKg + subTr);

    if (subTr > 0) {
      transportBreakdown.push({
        source: `${comp.name} (${batch?.batchCode ?? ''})`,
        mode: comp.stage,
        direction: 'BOM Inbound',
        co2eKg: subTr,
        distanceOrTkm: `${comp.quantity} ${comp.unit}`,
      });
    }

    if (product && productStatsMap.has(product.id)) {
      const ps = productStatsMap.get(product.id)!;
      ps.totalCo2eKg = round2(ps.totalCo2eKg + subS1 + subS2 + subS3);
      ps.scope1Kg = round2(ps.scope1Kg + subS1);
      ps.scope2Kg = round2(ps.scope2Kg + subS2);
      ps.scope3Kg = round2(ps.scope3Kg + subS3);
    }

    const supId = latest.supplierOrgId;
    const supName = orgMap.get(supId)?.name ?? compMap.get(comp.id)?.assignedSupplierId ?? supId;
    const existingSup = supplierAgg.get(supId) ?? {
      supplierOrgId: supId,
      supplierName: supName,
      totalCo2eKg: 0,
      qualitySum: 0,
      count: 0,
    };
    existingSup.totalCo2eKg = round2(existingSup.totalCo2eKg + latest.totalCo2eKg);
    existingSup.qualitySum += latest.dataQualityScore;
    existingSup.count += 1;
    supplierAgg.set(supId, existingSup);

    addHistory(latest.reportingPeriodEnd || latest.submittedAt, subS1, subS2, subS3, subTr);
  }

  // Include inbound & outbound logistics deliveries scoped to the business
  const scopedIncoming = isGlobalViewer
    ? incomingDeliveries
    : incomingDeliveries.filter((d) =>
        isSupplier ? d.supplierOrgId === organizationId : d.ownerOrgId === organizationId
      );
  const scopedOutgoing = isGlobalViewer
    ? outgoingDeliveries
    : outgoingDeliveries.filter((d) =>
        isSupplier ? d.ownerOrgId === organizationId || d.customerOrgId === organizationId : d.ownerOrgId === organizationId
      );

  let inboundLogisticsKg = 0;
  for (const inc of scopedIncoming) {
    inboundLogisticsKg = round2(inboundLogisticsKg + inc.estimatedTransportCo2eKg);
    scope3Kg = round2(scope3Kg + inc.estimatedTransportCo2eKg);
    transportBreakdown.push({
      source: `${inc.itemName} (${inc.supplierName})`,
      mode: inc.transportMode,
      direction: 'Incoming Delivery',
      co2eKg: inc.estimatedTransportCo2eKg,
      distanceOrTkm: `${inc.distanceKm} km`,
    });
    addHistory(inc.deliveryDate, 0, 0, inc.estimatedTransportCo2eKg, inc.estimatedTransportCo2eKg);
  }

  let outboundLogisticsKg = 0;
  for (const out of scopedOutgoing) {
    outboundLogisticsKg = round2(outboundLogisticsKg + out.estimatedTransportCo2eKg);
    scope3Kg = round2(scope3Kg + out.estimatedTransportCo2eKg);
    transportBreakdown.push({
      source: `${out.productName} → ${out.customerName}`,
      mode: out.transportMode,
      direction: 'Outgoing Dispatch',
      co2eKg: out.estimatedTransportCo2eKg,
      distanceOrTkm: `${out.distanceKm} km`,
    });
    addHistory(out.dispatchDate, 0, 0, out.estimatedTransportCo2eKg, out.estimatedTransportCo2eKg);
  }

  const transportTotalKg = round2(bomTransportKg + inboundLogisticsKg + outboundLogisticsKg);
  const totalEmissionsKg = round2(scope1Kg + scope2Kg + scope3Kg);

  // Also ensure product batch intensities are accurate using rollupBatchEmissions
  const productFootprints = Array.from(productStatsMap.values())
    .map((ps) => {
      const prodBatches = scopedBatches.filter((b) => b.productId === ps.product.id);
      let intensitySum = 0;
      let counted = 0;
      for (const b of prodBatches) {
        const r = rollupBatchEmissions(b, ps.product, components, bomEdges, submissions, organizations);
        if (r.totalCo2eKg > 0) {
          intensitySum += r.intensityKgCo2ePerKg;
          counted += 1;
        }
      }
      return {
        productId: ps.product.id,
        productName: ps.product.name,
        sku: ps.product.sku,
        industry: ps.product.industry,
        batchCount: prodBatches.length,
        totalCo2eKg: ps.totalCo2eKg,
        avgIntensityKgPerKg: counted > 0 ? round2(intensitySum / counted) : 0,
        scope1Kg: ps.scope1Kg,
        scope2Kg: ps.scope2Kg,
        scope3Kg: ps.scope3Kg,
      };
    })
    .sort((a, b) => b.totalCo2eKg - a.totalCo2eKg);

  const supplierTotalSum = Array.from(supplierAgg.values()).reduce((s, x) => s + x.totalCo2eKg, 0);
  const supplierEmissions = Array.from(supplierAgg.values())
    .map((s) => ({
      supplierOrgId: s.supplierOrgId,
      supplierName: s.supplierName,
      totalCo2eKg: s.totalCo2eKg,
      pct: supplierTotalSum > 0 ? round2((s.totalCo2eKg / supplierTotalSum) * 100) : 0,
      avgQualityScore: s.count > 0 ? Math.round(s.qualitySum / s.count) : 0,
      submissionCount: s.count,
    }))
    .sort((a, b) => b.totalCo2eKg - a.totalCo2eKg);

  const historicalTrends = Array.from(historyBuckets.values())
    .map((h) => ({
      ...h,
      totalKg: round2(h.scope1Kg + h.scope2Kg + h.scope3Kg),
    }))
    .sort((a, b) => a.period.localeCompare(b.period));

  return {
    organizationId,
    organizationName,
    totalEmissionsKg,
    scope1Kg,
    scope2Kg,
    scope3Kg,
    transportTotalKg,
    inboundLogisticsKg,
    outboundLogisticsKg,
    bomTransportKg,
    productFootprints,
    supplierEmissions,
    transportBreakdown: transportBreakdown.sort((a, b) => b.co2eKg - a.co2eKg),
    historicalTrends,
  };
}

