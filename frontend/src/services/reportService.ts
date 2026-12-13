import {
  calculateEmissionsIntensity,
  calculateSubmissionLines,
  round2,
} from './calculationEngine';
import { rollupBatchEmissions } from './rollupEngine';
import type {
  Batch,
  BatchRollupResult,
  BomEdge,
  Component,
  EmissionFactor,
  LedgerEvent,
  LedgerVerificationResult,
  Organization,
  Product,
  Scenario,
  ScenarioAdjustment,
  Submission,
} from '../types/domain';

export interface ComponentDelta {
  componentId: string;
  componentName: string;
  baselineCo2eKg: number;
  simulatedCo2eKg: number;
  deltaCo2eKg: number;
  deltaPct: number;
}

export interface ScenarioSimulationOutput {
  baselineRollup: BatchRollupResult;
  simulatedRollup: BatchRollupResult;
  baselineTotalCo2eKg: number;
  simulatedTotalCo2eKg: number;
  baselineIntensity: number;
  simulatedIntensity: number;
  deltaCo2eKg: number;
  reductionPct: number;
  componentDeltas: ComponentDelta[];
}

/**
 * Pure What-If Scenario Simulator.
 * Clones the batch's submissions in memory, applies the user's scenario adjustments
 * (e.g., virgin -> recycled steel, grid -> renewable electricity, road -> rail freight,
 * waste reduction %, or supplier switch), recalculates CO2e lines, and re-runs the
 * recursive BOM roll-up engine.
 */
export function simulateScenario(params: {
  batch: Batch;
  product: Product;
  components: Component[];
  bomEdges: BomEdge[];
  submissions: Submission[];
  organizations: Organization[];
  factors: EmissionFactor[];
  adjustments: ScenarioAdjustment[];
}): ScenarioSimulationOutput {
  const {
    batch,
    product,
    components,
    bomEdges,
    submissions,
    organizations,
    factors,
    adjustments,
  } = params;

  const baselineRollup = rollupBatchEmissions(
    batch,
    product,
    components,
    bomEdges,
    submissions,
    organizations
  );

  // Deep-clone submissions and components for non-destructive simulation
  const simComponents: Component[] = components.map((c) => ({ ...c }));
  const simSubmissions: Submission[] = submissions.map((s) => ({
    ...s,
    lines: s.lines.map((l) => ({ ...l })),
  }));

  for (const adj of adjustments) {
    if (adj.adjustmentType === 'switch_supplier' && adj.newSupplierOrgId) {
      for (const c of simComponents) {
        if (c.id === adj.componentId) {
          c.assignedSupplierId = adj.newSupplierOrgId;
        }
      }
      for (const s of simSubmissions) {
        if (s.batchId === batch.id && s.componentId === adj.componentId) {
          s.supplierOrgId = adj.newSupplierOrgId;
        }
      }
      continue;
    }

    // Find latest submission for target component in this batch
    const matchingSubs = simSubmissions
      .filter((s) => s.batchId === batch.id && s.componentId === adj.componentId)
      .sort((a, b) => b.revision - a.revision);
    const targetSub = matchingSubs[0];
    if (!targetSub) continue;

    if (
      (adj.adjustmentType === 'switch_factor' || adj.adjustmentType === 'switch_transport') &&
      adj.newFactorId
    ) {
      const updatedInputs = targetSub.lines.map((line) => {
        const shouldSwap =
          !adj.targetLineFieldKey ||
          line.fieldKey === adj.targetLineFieldKey ||
          (adj.adjustmentType === 'switch_transport' &&
            line.unit.toLowerCase().includes('tonne-km'));

        return {
          id: line.id,
          fieldKey: line.fieldKey,
          label: line.label,
          activityValue: line.activityValue,
          unit: line.unit,
          factorId: shouldSwap ? adj.newFactorId! : line.factorId,
        };
      });

      const recalc = calculateSubmissionLines(updatedInputs, factors);
      targetSub.lines = recalc.lines;
      targetSub.totalCo2eKg = round2(recalc.linesTotalCo2eKg + targetSub.gasCo2eKg);
    } else if (adj.adjustmentType === 'reduce_waste' && adj.reductionPct !== undefined) {
      const pct = Math.max(0, Math.min(100, adj.reductionPct));
      const multiplier = 1 - pct / 100;
      const updatedInputs = targetSub.lines.map((line) => {
        const isTarget =
          !adj.targetLineFieldKey ||
          line.fieldKey === adj.targetLineFieldKey ||
          line.fieldKey.toLowerCase().includes('waste');
        return {
          id: line.id,
          fieldKey: line.fieldKey,
          label: line.label,
          activityValue: isTarget ? round2(line.activityValue * multiplier) : line.activityValue,
          unit: line.unit,
          factorId: line.factorId,
        };
      });

      const recalc = calculateSubmissionLines(updatedInputs, factors);
      targetSub.lines = recalc.lines;
      targetSub.totalCo2eKg = round2(recalc.linesTotalCo2eKg + targetSub.gasCo2eKg);
    }
  }

  const simulatedRollup = rollupBatchEmissions(
    batch,
    product,
    simComponents,
    bomEdges,
    simSubmissions,
    organizations
  );

  const baselineTotalCo2eKg = baselineRollup.totalCo2eKg;
  const simulatedTotalCo2eKg = simulatedRollup.totalCo2eKg;
  const deltaCo2eKg = round2(simulatedTotalCo2eKg - baselineTotalCo2eKg);
  const reductionPct =
    baselineTotalCo2eKg > 0
      ? round2(((baselineTotalCo2eKg - simulatedTotalCo2eKg) / baselineTotalCo2eKg) * 100)
      : 0;

  const baselineIntensity = calculateEmissionsIntensity(baselineTotalCo2eKg, product.massKg);
  const simulatedIntensity = calculateEmissionsIntensity(simulatedTotalCo2eKg, product.massKg);

  // Per-component delta comparison
  const batchComponents = components.filter((c) => c.batchId === batch.id);
  const componentDeltas: ComponentDelta[] = batchComponents.map((comp) => {
    const baseSub = submissions
      .filter((s) => s.batchId === batch.id && s.componentId === comp.id && s.status !== 'Draft' && s.status !== 'Rejected')
      .sort((a, b) => b.revision - a.revision)[0];
    const simSub = simSubmissions
      .filter((s) => s.batchId === batch.id && s.componentId === comp.id && s.status !== 'Draft' && s.status !== 'Rejected')
      .sort((a, b) => b.revision - a.revision)[0];

    const baseVal = baseSub ? baseSub.totalCo2eKg : 0;
    const simVal = simSub ? simSub.totalCo2eKg : 0;
    const delta = round2(simVal - baseVal);
    const pct = baseVal > 0 ? round2((delta / baseVal) * 100) : 0;

    return {
      componentId: comp.id,
      componentName: comp.name,
      baselineCo2eKg: baseVal,
      simulatedCo2eKg: simVal,
      deltaCo2eKg: delta,
      deltaPct: pct,
    };
  });

  return {
    baselineRollup,
    simulatedRollup,
    baselineTotalCo2eKg,
    simulatedTotalCo2eKg,
    baselineIntensity,
    simulatedIntensity,
    deltaCo2eKg,
    reductionPct,
    componentDeltas,
  };
}

export function buildSavedScenario(params: {
  name: string;
  notes: string;
  userId: string;
  sim: ScenarioSimulationOutput;
  adjustments: ScenarioAdjustment[];
}): Scenario {
  return {
    id: `scen-${Date.now()}`,
    name: params.name,
    batchId: params.sim.baselineRollup.batch.id,
    productId: params.sim.baselineRollup.product.id,
    createdByUserId: params.userId,
    createdAt: new Date().toISOString(),
    notes: params.notes,
    adjustments: params.adjustments,
    baselineTotalCo2eKg: params.sim.baselineTotalCo2eKg,
    simulatedTotalCo2eKg: params.sim.simulatedTotalCo2eKg,
    baselineIntensity: params.sim.baselineIntensity,
    simulatedIntensity: params.sim.simulatedIntensity,
    reductionPct: params.sim.reductionPct,
  };
}

export function exportComponentEmissionsCsv(rollup: BatchRollupResult): string {
  const header = [
    'Batch Code',
    'Product',
    'Component',
    'Material Type',
    'Stage',
    'Supplier',
    'Mass (kg)',
    'Status',
    'Own Emissions (kg CO2e)',
    'Rolled-up Total (kg CO2e)',
    'Share (%)',
    'Data Quality Score',
  ];

  const rows: string[][] = [];
  function walk(nodes: BatchRollupResult['tree'], depth: number) {
    for (const node of nodes) {
      const indent = '  '.repeat(depth);
      rows.push([
        rollup.batch.batchCode,
        rollup.product.name,
        `${indent}${node.component.name}`,
        node.component.materialType,
        node.component.stage,
        node.supplierName,
        String(node.component.massKg),
        node.status,
        node.ownCo2eKg.toFixed(2),
        node.totalCo2eKg.toFixed(2),
        node.contributionPct.toFixed(2),
        node.latestSubmission ? String(node.latestSubmission.dataQualityScore) : 'N/A',
      ]);
      walk(node.children, depth + 1);
    }
  }
  walk(rollup.tree, 0);

  return [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export function exportLedgerEventsCsv(events: LedgerEvent[]): string {
  const header = [
    'Sequence',
    'Event ID',
    'Event Type',
    'Batch ID',
    'Component ID',
    'Supplier ID',
    'Actor',
    'Created At',
    'Payload Hash (SHA-256)',
    'Previous Event Hash',
    'Event Hash (SHA-256)',
  ];

  const rows = [...events]
    .sort((a, b) => a.sequence - b.sequence)
    .map((e) => [
      String(e.sequence),
      e.eventId,
      e.eventType,
      e.batchId,
      e.componentId,
      e.supplierId,
      e.actorName,
      e.createdAt,
      e.payloadHash,
      e.previousEventHash,
      e.eventHash,
    ]);

  return [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
}

export function exportReportJson(
  rollup: BatchRollupResult,
  ledgerEvents: LedgerEvent[],
  verification: LedgerVerificationResult
): string {
  return JSON.stringify(
    {
      schema: 'capandtrace.pcf.v1',
      generatedAt: new Date().toISOString(),
      product: rollup.product,
      batch: rollup.batch,
      summary: {
        totalCo2eKg: rollup.totalCo2eKg,
        intensityKgCo2ePerKg: rollup.intensityKgCo2ePerKg,
        completenessPct: rollup.completenessPct,
        averageDataQualityScore: rollup.averageDataQualityScore,
        openAnomaliesCount: rollup.openAnomaliesCount,
      },
      byStage: rollup.byStage,
      bySupplier: rollup.bySupplier,
      hotspots: rollup.hotspots,
      bomEmissionsTree: rollup.tree,
      ledgerIntegrity: {
        isValid: verification.isValid,
        totalEvents: verification.totalEvents,
        verifiedAt: verification.verifiedAt,
        events: ledgerEvents.filter((e) => e.batchId === rollup.batch.id),
      },
    },
    null,
    2
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
