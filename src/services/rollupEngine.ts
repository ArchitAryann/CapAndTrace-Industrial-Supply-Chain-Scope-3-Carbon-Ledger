import { calculateEmissionsIntensity, round2 } from './calculationEngine';
import type {
  Batch,
  BatchRollupResult,
  BomEdge,
  Component,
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
