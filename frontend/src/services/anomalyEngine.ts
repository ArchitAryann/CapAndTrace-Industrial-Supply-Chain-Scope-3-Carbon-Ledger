import type {
  AdminThresholds,
  AnomalyFlag,
  AnomalyResult,
  AnomalySeverity,
  BenchmarkRule,
  Component,
  Product,
  Submission,
} from '../types/domain';

export interface DetectAnomaliesInput {
  submission: Submission;
  component: Component;
  parentComponent?: Component | null;
  product: Product;
  batchSubmissions: Submission[];
  historicalSubmissions: Submission[];
  benchmarks: BenchmarkRule[];
  thresholds: AdminThresholds;
}

const SEVERITY_RANK: Record<AnomalySeverity, number> = {
  Info: 1,
  Warning: 2,
  Critical: 3,
};

/**
 * Pure Abnormal-Emissions Detection Engine.
 * Compares each submission against:
 *   1. Industry + stage benchmark ranges (kg CO2e per kg component mass)
 *   2. Peer suppliers on similar stage/industry
 *   3. Supplier historical trend (sudden spike or drop)
 *   4. Cross-field physical consistency:
 *      - High production output with near-zero electricity
 *      - Transport tonne-km inconsistent with diesel fuel used
 *      - Component mass > parent mass
 *
 * All messages strictly follow non-accusatory language ("needs review / please provide evidence").
 */
export function detectAnomalies(input: DetectAnomaliesInput): AnomalyResult {
  const {
    submission,
    component,
    parentComponent,
    product,
    batchSubmissions,
    historicalSubmissions,
    benchmarks,
    thresholds,
  } = input;

  const flags: AnomalyFlag[] = [];
  const effectiveMassKg = component.massKg > 0 ? component.massKg : Math.max(1, submission.productionOutputUnits);

  // 1. Category benchmark comparison
  const matchedBenchmark = findBestBenchmark(benchmarks, product.industry, component.stage, component.name);
  if (matchedBenchmark && component.massKg > 0) {
    const expectedTypical = matchedBenchmark.typicalKgCo2ePerKgComponent * effectiveMassKg;
    const expectedMin = matchedBenchmark.minKgCo2ePerKgComponent * effectiveMassKg;
    const deviationFromTypicalPct =
      expectedTypical > 0 ? ((submission.totalCo2eKg - expectedTypical) / expectedTypical) * 100 : 0;

    if (deviationFromTypicalPct <= -thresholds.criticalBelowBenchmarkPct) {
      flags.push({
        id: `anom-bench-crit-${submission.id}`,
        ruleCode: 'BENCHMARK_CRITICAL_LOW',
        title: 'Emissions significantly below industry benchmark',
        severity: 'Critical',
        explanation: `Reported emissions (${submission.totalCo2eKg.toFixed(1)} kg CO2e) are ${Math.abs(deviationFromTypicalPct).toFixed(1)}% below the ${product.industry} ${component.stage} benchmark (~${expectedTypical.toFixed(1)} kg CO2e for ${effectiveMassKg} kg). Needs review / please provide evidence such as verified mill certificates, renewable PPA contracts, or recycled-content attestations.`,
        metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
        benchmarkContext: `Typical: ${expectedTypical.toFixed(1)} kg CO2e (range ${expectedMin.toFixed(1)}–${(matchedBenchmark.maxKgCo2ePerKgComponent * effectiveMassKg).toFixed(1)} kg CO2e)`,
      });
    } else if (deviationFromTypicalPct <= -thresholds.warningBelowBenchmarkPct) {
      flags.push({
        id: `anom-bench-warn-low-${submission.id}`,
        ruleCode: 'BENCHMARK_WARNING_LOW',
        title: 'Emissions below expected category range',
        severity: 'Warning',
        explanation: `Reported emissions (${submission.totalCo2eKg.toFixed(1)} kg CO2e) are ${Math.abs(deviationFromTypicalPct).toFixed(1)}% below typical sector range. Needs review / please provide evidence confirming process efficiency or secondary material share.`,
        metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
        benchmarkContext: `Typical: ${expectedTypical.toFixed(1)} kg CO2e`,
      });
    } else if (deviationFromTypicalPct >= thresholds.highPeerDeviationPct) {
      flags.push({
        id: `anom-bench-warn-high-${submission.id}`,
        ruleCode: 'BENCHMARK_WARNING_HIGH',
        title: 'Emissions elevated above category benchmark',
        severity: 'Warning',
        explanation: `Reported emissions (${submission.totalCo2eKg.toFixed(1)} kg CO2e) are ${deviationFromTypicalPct.toFixed(1)}% above the category benchmark (~${expectedTypical.toFixed(1)} kg CO2e). Needs review / please provide evidence such as energy invoices or process loss notes.`,
        metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
        benchmarkContext: `Typical: ${expectedTypical.toFixed(1)} kg CO2e`,
      });
    } else if (deviationFromTypicalPct >= thresholds.infoDeviationPct) {
      flags.push({
        id: `anom-bench-info-${submission.id}`,
        ruleCode: 'BENCHMARK_INFO_VARIANCE',
        title: 'Moderate variance above category average',
        severity: 'Info',
        explanation: `Reported emissions are ${deviationFromTypicalPct.toFixed(1)}% above the category midpoint. Needs review / please confirm activity quantities match batch scope.`,
        metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
        benchmarkContext: `Typical: ${expectedTypical.toFixed(1)} kg CO2e`,
      });
    }
  }

  // 2. Peer supplier comparison (same stage, excluding this submission)
  const peerSubmissions = batchSubmissions.filter(
    (s) =>
      s.id !== submission.id &&
      s.stage === submission.stage &&
      s.supplierOrgId !== submission.supplierOrgId &&
      s.totalCo2eKg > 0
  );
  if (peerSubmissions.length > 0) {
    const peerAvg = peerSubmissions.reduce((a, b) => a + b.totalCo2eKg, 0) / peerSubmissions.length;
    if (peerAvg > 0) {
      const peerDiffPct = ((submission.totalCo2eKg - peerAvg) / peerAvg) * 100;
      if (peerDiffPct >= thresholds.highPeerDeviationPct && !flags.some((f) => f.ruleCode === 'BENCHMARK_WARNING_HIGH')) {
        flags.push({
          id: `anom-peer-high-${submission.id}`,
          ruleCode: 'PEER_HIGH_OUTLIER',
          title: 'Significantly higher than peer suppliers',
          severity: 'Warning',
          explanation: `Reported footprint (${submission.totalCo2eKg.toFixed(1)} kg CO2e) is ${peerDiffPct.toFixed(1)}% above peer average (${peerAvg.toFixed(1)} kg CO2e) for stage "${component.stage}". Needs review / please provide evidence verifying equipment boundary.`,
          metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
          benchmarkContext: `Peer stage avg: ${peerAvg.toFixed(1)} kg CO2e`,
        });
      }
    }
  }

  // 3. Supplier historical trend (spike/drop vs prior approved/submitted records)
  const supplierHistory = historicalSubmissions.filter(
    (s) =>
      s.id !== submission.id &&
      s.id !== submission.parentSubmissionId &&
      s.supplierOrgId === submission.supplierOrgId &&
      s.stage === submission.stage &&
      s.totalCo2eKg > 0
  );
  if (supplierHistory.length > 0) {
    const histAvg = supplierHistory.reduce((a, b) => a + b.totalCo2eKg, 0) / supplierHistory.length;
    if (histAvg > 0) {
      const changePct = ((submission.totalCo2eKg - histAvg) / histAvg) * 100;
      if (Math.abs(changePct) >= thresholds.spikeVsHistoryPct) {
        flags.push({
          id: `anom-hist-${submission.id}`,
          ruleCode: changePct > 0 ? 'HISTORICAL_SPIKE' : 'HISTORICAL_DROP',
          title: changePct > 0 ? 'Sudden spike vs supplier historical baseline' : 'Sharp drop vs supplier historical baseline',
          severity: 'Warning',
          explanation: `Current submission (${submission.totalCo2eKg.toFixed(1)} kg CO2e) differs by ${changePct > 0 ? '+' : ''}${changePct.toFixed(1)}% compared to this supplier's historical stage average (${histAvg.toFixed(1)} kg CO2e). Needs review / please provide evidence explaining operational changes.`,
          metricObserved: `${submission.totalCo2eKg.toFixed(1)} kg CO2e`,
          benchmarkContext: `Historical avg: ${histAvg.toFixed(1)} kg CO2e`,
        });
      }
    }
  }

  // 4. Cross-field rule: High production output with near-zero electricity
  const electricityLines = submission.lines.filter(
    (l) => l.unit.toLowerCase() === 'kwh' || l.fieldKey.toLowerCase().includes('electricity')
  );
  if (electricityLines.length > 0 && submission.productionOutputUnits >= 50) {
    const totalKwh = electricityLines.reduce((acc, l) => acc + l.activityValue, 0);
    const kwhPerUnit = totalKwh / submission.productionOutputUnits;
    if (kwhPerUnit < thresholds.minElectricityPerOutputKwh) {
      flags.push({
        id: `anom-elec-${submission.id}`,
        ruleCode: 'CROSSFIELD_LOW_ELECTRICITY',
        title: 'High production output with unusually low electricity',
        severity: 'Warning',
        explanation: `Electricity usage averages ${kwhPerUnit.toFixed(3)} kWh per output unit across ${submission.productionOutputUnits} ${submission.productionOutputUnit}. Needs review / please provide evidence such as utility sub-meter logs or confirm off-grid energy allocation.`,
        metricObserved: `${totalKwh} kWh / ${submission.productionOutputUnits} units`,
        benchmarkContext: `Expected >= ${thresholds.minElectricityPerOutputKwh} kWh/unit`,
      });
    }
  }

  // 5. Cross-field rule: Transport distance inconsistent with diesel fuel used (if both present)
  const tkmLine = submission.lines.find(
    (l) => l.unit.toLowerCase().includes('tonne-km') || l.fieldKey.toLowerCase().includes('tkm')
  );
  const dieselLine = submission.lines.find(
    (l) => l.fieldKey.toLowerCase().includes('diesel') && l.unit.toLowerCase() === 'l'
  );
  if (tkmLine && dieselLine && tkmLine.activityValue > 0) {
    const expectedMinDiesel = tkmLine.activityValue * thresholds.dieselExpectedPerTkmL * 0.4;
    if (dieselLine.activityValue < expectedMinDiesel) {
      flags.push({
        id: `anom-fuel-tkm-${submission.id}`,
        ruleCode: 'CROSSFIELD_TRANSPORT_FUEL',
        title: 'Transport distance inconsistent with fuel volume',
        severity: 'Warning',
        explanation: `Reported ${tkmLine.activityValue} tonne-km with only ${dieselLine.activityValue} L diesel. Needs review / please provide evidence verifying fleet load factor or electric/rail mode split.`,
        metricObserved: `${dieselLine.activityValue} L for ${tkmLine.activityValue} tkm`,
        benchmarkContext: `Expected >= ${expectedMinDiesel.toFixed(1)} L diesel`,
      });
    }
  }

  // 6. Cross-field rule: Component mass > parent mass
  if (parentComponent && parentComponent.massKg > 0 && component.massKg > parentComponent.massKg) {
    flags.push({
      id: `anom-mass-${submission.id}`,
      ruleCode: 'MASS_BALANCE_EXCEEDED',
      title: 'Component mass exceeds parent assembly mass',
      severity: 'Critical',
      explanation: `Component mass (${component.massKg} kg) is greater than parent "${parentComponent.name}" (${parentComponent.massKg} kg). Needs review / please provide evidence verifying BOM weight allocations.`,
      metricObserved: `${component.massKg} kg`,
      benchmarkContext: `Parent max: ${parentComponent.massKg} kg`,
    });
  }

  let highestSeverity: AnomalySeverity | null = null;
  for (const f of flags) {
    if (!highestSeverity || SEVERITY_RANK[f.severity] > SEVERITY_RANK[highestSeverity]) {
      highestSeverity = f.severity;
    }
  }

  return {
    flagged: flags.length > 0,
    highestSeverity,
    flags,
    checkedAt: new Date().toISOString(),
  };
}

function findBestBenchmark(
  benchmarks: BenchmarkRule[],
  industry: Product['industry'],
  stage: string,
  componentName: string
): BenchmarkRule | undefined {
  const nameLower = componentName.toLowerCase();
  const specific = benchmarks.find(
    (b) =>
      b.industry === industry &&
      b.stage.toLowerCase() === stage.toLowerCase() &&
      b.materialKeyword &&
      nameLower.includes(b.materialKeyword.toLowerCase())
  );
  if (specific) return specific;

  return benchmarks.find(
    (b) => b.industry === industry && b.stage.toLowerCase() === stage.toLowerCase() && !b.materialKeyword
  );
}

/**
 * Calls optional /api/explain-anomaly (server-side Gemini proxy) if available.
 * If no GEMINI_API_KEY is configured or server endpoint is unavailable,
 * returns a rich deterministic engineering explanation so the feature always works.
 */
export async function explainAnomaly(
  flag: AnomalyFlag,
  context: {
    componentName: string;
    industry: string;
    stage: string;
    reportedCo2eKg: number;
  }
): Promise<{ source: 'gemini' | 'deterministic'; text: string }> {
  try {
    const res = await fetch('/api/explain-anomaly', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flag,
        componentName: context.componentName,
        industry: context.industry,
        stage: context.stage,
        reportedCo2eKg: context.reportedCo2eKg,
        benchmarkRange: flag.benchmarkContext,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.available && data.explanation) {
        return { source: 'gemini', text: data.explanation };
      }
    }
  } catch {
    // Graceful fallback when running without server or offline
  }

  // Deterministic engineering guidance fallback
  const stepsByRule: Record<string, string[]> = {
    BENCHMARK_CRITICAL_LOW: [
      'Request mill test certificates or supplier-specific EPD verifying secondary/recycled input ratio.',
      'Confirm whether the reported quantity covers the full component mass allocated in the BOM.',
      'Check if grid electricity was substituted with certified renewable PPAs or I-RECs and attach proof.',
    ],
    BENCHMARK_WARNING_HIGH: [
      'Review energy meter boundaries to ensure non-batch plant overhead was not double-counted.',
      'Verify unit conversions (e.g., MWh vs kWh, tonnes vs kg) on the submitted activity lines.',
      'Attach utility invoices or process yield sheets for the reporting period.',
    ],
    PEER_HIGH_OUTLIER: [
      'Compare emission factor region and version against peer submissions in the same life-cycle stage.',
      'Confirm whether scrap/rework losses were included in the reported activity totals.',
      'Request supporting production batch logs from the supplier.',
    ],
    CROSSFIELD_LOW_ELECTRICITY: [
      'Verify whether electricity sub-metering excludes machining, curing, or furnace loads.',
      'Confirm if mechanical energy was supplied by natural gas or diesel generators instead of grid power.',
      'Upload utility bill or IoT sub-meter export covering the batch production window.',
    ],
  };

  const steps = stepsByRule[flag.ruleCode] ?? [
    'Review line-item calculation traces and confirm units match the selected emission factor.',
    'Request primary supporting documentation (invoice, meter log, or transport manifest) from the supplier.',
    'If an input error occurred, trigger "Request Correction" so an immutable correction revision is recorded.',
  ];

  const text = [
    `Assessment for ${context.componentName} (${context.stage}): ${flag.explanation}`,
    '',
    'Recommended Next Steps:',
    `1. ${steps[0]}`,
    `2. ${steps[1]}`,
    `3. ${steps[2]}`,
  ].join('\n');

  return { source: 'deterministic', text };
}
