import type {
  DataQualityBreakdown,
  DataSourceType,
  EmissionFactor,
  GasBreakdown,
  SubmissionLine,
  ValidationResult,
} from '../types/domain';

/**
 * Global Warming Potential (GWP100, IPCC AR5/AR6 baseline) multipliers
 * used to convert non-CO2 greenhouse gases into carbon dioxide equivalents (kg CO2e).
 */
export const GWP_FACTORS: Record<string, number> = {
  CO2: 1,
  CH4: 28,
  N2O: 265,
  'R-134a': 1300,
  'R-410A': 2088,
  'R-404A': 3922,
  REFRIGERANT_DEFAULT: 1300,
};

/**
 * Converts direct greenhouse gas masses (kg) to kg CO2e:
 *   CO2e = (CO2 × 1) + (CH4 × 28) + (N2O × 265) + (Refrigerant × GWP_refrigerant)
 */
export function convertGasesToCo2e(gases?: GasBreakdown): {
  totalCo2eKg: number;
  breakdownText: string;
} {
  if (!gases) {
    return { totalCo2eKg: 0, breakdownText: 'No direct gas leakage reported.' };
  }

  const co2 = Math.max(0, gases.co2Kg || 0) * GWP_FACTORS.CO2;
  const ch4 = Math.max(0, gases.ch4Kg || 0) * GWP_FACTORS.CH4;
  const n2o = Math.max(0, gases.n2oKg || 0) * GWP_FACTORS.N2O;
  const refGwp =
    gases.refrigerantType && GWP_FACTORS[gases.refrigerantType]
      ? GWP_FACTORS[gases.refrigerantType]
      : GWP_FACTORS.REFRIGERANT_DEFAULT;
  const ref = Math.max(0, gases.refrigerantKg || 0) * refGwp;

  const total = round2(co2 + ch4 + n2o + ref);
  const parts: string[] = [];
  if (gases.co2Kg > 0) parts.push(`${gases.co2Kg} kg CO2 × 1 = ${round2(co2)}`);
  if (gases.ch4Kg > 0) parts.push(`${gases.ch4Kg} kg CH4 × 28 = ${round2(ch4)}`);
  if (gases.n2oKg > 0) parts.push(`${gases.n2oKg} kg N2O × 265 = ${round2(n2o)}`);
  if (gases.refrigerantKg > 0) {
    parts.push(
      `${gases.refrigerantKg} kg ${gases.refrigerantType || 'R-134a'} × ${refGwp} = ${round2(ref)}`
    );
  }

  return {
    totalCo2eKg: total,
    breakdownText: parts.length > 0 ? parts.join(' + ') : '0 kg CO2e',
  };
}

export interface ActivityLineInput {
  id?: string;
  fieldKey: string;
  label: string;
  activityValue: number;
  unit: string;
  factorId: string;
}

/**
 * Core Scope 3 activity-to-emissions formula:
 *   Emissions (kg CO2e) = Activity Data × Emission Factor (kg CO2e / unit)
 *
 * Each computed line embeds the exact factorId, factorVersion, and factorKgCo2ePerUnit
 * used at calculation time so historical submissions remain reproducible even if
 * emission factors are updated in the future.
 */
export function calculateSubmissionLines(
  inputs: ActivityLineInput[],
  factors: EmissionFactor[]
): {
  lines: SubmissionLine[];
  linesTotalCo2eKg: number;
} {
  const factorMap = new Map(factors.map((f) => [f.id, f]));
  const lines: SubmissionLine[] = [];
  let sum = 0;

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i];
    const factor = factorMap.get(input.factorId);
    const rate = factor ? factor.kgCo2ePerUnit : 0;
    const rawValue = Number.isFinite(input.activityValue) ? input.activityValue : 0;
    const co2e = round2(Math.max(0, rawValue) * rate);
    sum += co2e;

    const factorLabel = factor ? `${factor.name} (${factor.version})` : 'Unknown Factor';
    const trace = `${rawValue} ${input.unit} × ${rate} kg CO2e/${factor?.unit ?? input.unit} [${factor?.code ?? 'N/A'} ${factor?.version ?? ''}] = ${co2e.toFixed(2)} kg CO2e`;

    lines.push({
      id: input.id ?? `line-${i + 1}-${input.fieldKey}`,
      fieldKey: input.fieldKey,
      label: input.label,
      activityValue: rawValue,
      unit: input.unit,
      factorId: input.factorId,
      factorCode: factor?.code ?? 'UNKNOWN',
      factorName: factorLabel,
      factorVersion: factor?.version ?? 'v0',
      factorKgCo2ePerUnit: rate,
      co2eKg: co2e,
      calculationTrace: trace,
    });
  }

  return {
    lines,
    linesTotalCo2eKg: round2(sum),
  };
}

/**
 * Computes Emissions Intensity Factor (kg CO2e per kg of product mass):
 *   Intensity = Total Product Emissions (kg CO2e) / Product Mass (kg)
 */
export function calculateEmissionsIntensity(totalCo2eKg: number, productMassKg: number): number {
  if (!productMassKg || productMassKg <= 0) return 0;
  return round3(totalCo2eKg / productMassKg);
}

/**
 * Computes a transparent 0–100 Data Quality Score across 4 weighted criteria:
 *   1. Data Source Tier (0–35): IoT-meter (35), Measured primary (32), Utility bill (28), Estimated secondary (14)
 *   2. Evidence Verification (0–25): 25 for 2+ files, 20 for 1 file, 0 for none
 *   3. Data Recency (0–20): <=30 days (20), <=90 days (16), <=180 days (11), >180 days (6)
 *   4. Validation Integrity (0–20): 0 errors & 0 warnings (20), warnings only (12), errors present (0)
 */
export function calculateDataQualityScore(
  dataSource: DataSourceType,
  evidenceCount: number,
  reportingPeriodEnd: string,
  validationResult: ValidationResult,
  referenceDateIso: string = new Date().toISOString()
): DataQualityBreakdown {
  const sourceMax = 35;
  let sourceScore = 14;
  if (dataSource === 'IoT-meter') sourceScore = 35;
  else if (dataSource === 'Measured primary data') sourceScore = 32;
  else if (dataSource === 'Utility bill or invoice') sourceScore = 28;

  const evidenceMax = 25;
  const evidenceScore = evidenceCount >= 2 ? 25 : evidenceCount === 1 ? 20 : 0;

  const recencyMax = 20;
  const periodMs = Date.parse(reportingPeriodEnd || referenceDateIso);
  const refMs = Date.parse(referenceDateIso);
  const ageDays = Number.isNaN(periodMs) || Number.isNaN(refMs)
    ? 0
    : Math.max(0, (refMs - periodMs) / (1000 * 60 * 60 * 24));
  let recencyScore = 6;
  if (ageDays <= 30) recencyScore = 20;
  else if (ageDays <= 90) recencyScore = 16;
  else if (ageDays <= 180) recencyScore = 11;

  const validationMax = 20;
  let validationScore = 20;
  if (validationResult.errorCount > 0) validationScore = 0;
  else if (validationResult.warningCount > 0) validationScore = 12;

  const totalScore = Math.min(100, sourceScore + evidenceScore + recencyScore + validationScore);

  const rationale = `Source (${sourceScore}/${sourceMax}: ${dataSource}) + Evidence (${evidenceScore}/${evidenceMax}: ${evidenceCount} file${evidenceCount === 1 ? '' : 's'}) + Recency (${recencyScore}/${recencyMax}) + Validation (${validationScore}/${validationMax})`;

  return {
    totalScore,
    sourceScore,
    sourceMax,
    evidenceScore,
    evidenceMax,
    recencyScore,
    recencyMax,
    validationScore,
    validationMax,
    rationale,
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}
