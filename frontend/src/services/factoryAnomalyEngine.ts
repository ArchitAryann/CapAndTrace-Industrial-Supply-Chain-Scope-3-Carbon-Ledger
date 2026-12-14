import type {
  FactoryAnomalyCategory,
  FactoryAnomalyRecord,
  FactoryAnomalySeverity,
  FactoryBillCategory,
  FactoryEmissionCalculation,
  FactoryMachine,
  FactoryProductionRecord,
  SensorDevice,
  SensorReadingQualityFlag,
  SensorReadingRecord,
  UtilityBillRecord,
} from '../types/domain';
import { round2 } from './calculationEngine';

function meanAndStdDev(values: number[]): { mean: number; stdDev: number } {
  if (values.length === 0) return { mean: 0, stdDev: 0 };
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

function daysBetween(startIso: string, endIso: string): number {
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  if (Number.isNaN(s) || Number.isNaN(e)) return 30;
  return Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
}

function severityFromPct(absPct: number): FactoryAnomalySeverity {
  if (absPct >= 120) return 'Critical';
  if (absPct >= 65) return 'High';
  if (absPct >= 30) return 'Medium';
  return 'Low';
}

function makeAnomaly(
  params: Omit<FactoryAnomalyRecord, 'id' | 'status'>
): FactoryAnomalyRecord {
  return {
    ...params,
    id: `fanom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    status: 'Open',
  };
}

/**
 * Evaluates Categories A-D & F on utility bills + production context.
 */
export function evaluateBillAnomalies(params: {
  bill: UtilityBillRecord;
  calculation: FactoryEmissionCalculation;
  existingBills: UtilityBillRecord[];
  existingCalculations: FactoryEmissionCalculation[];
  sensorReadings: SensorReadingRecord[];
  machines: FactoryMachine[];
  productionRecords: FactoryProductionRecord[];
  stageName: string;
}): FactoryAnomalyRecord[] {
  const { bill, calculation, existingBills, existingCalculations, sensorReadings, machines, productionRecords, stageName } = params;
  const anomalies: FactoryAnomalyRecord[] = [];
  const qty = bill.verifiedData.totalConsumption;
  const orgBills = existingBills.filter((b) => b.ownerOrgId === bill.ownerOrgId && b.id !== bill.id);

  // F1: Duplicate bill detection
  const duplicateMatch = orgBills.find(
    (b) =>
      b.fileSha256 === bill.fileSha256 ||
      (b.billNumber &&
        bill.billNumber &&
        b.billNumber.trim().toLowerCase() === bill.billNumber.trim().toLowerCase() &&
        b.providerName.trim().toLowerCase() === bill.providerName.trim().toLowerCase()) ||
      (b.factoryId === bill.factoryId &&
        b.stageId === bill.stageId &&
        b.billCategory === bill.billCategory &&
        b.billingPeriodStart === bill.billingPeriodStart &&
        b.billingPeriodEnd === bill.billingPeriodEnd)
  );

  if (duplicateMatch) {
    anomalies.push(
      makeAnomaly({
        ownerOrgId: bill.ownerOrgId,
        factoryId: bill.factoryId,
        departmentId: bill.departmentId,
        stageId: bill.stageId,
        machineId: bill.machineId,
        sourceType: 'Bill',
        sourceRefId: bill.id,
        sourceLabel: `${bill.billCategory} Bill ${bill.billNumber || bill.fileName}`,
        detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
        category: 'Bill Anomaly',
        severity: 'High',
        expectedValue: duplicateMatch.verifiedData.totalConsumption,
        observedValue: qty,
        unit: bill.verifiedData.consumptionUnit,
        percentageDeviation: 100,
        productionContext: `Duplicate of bill ${duplicateMatch.billNumber || duplicateMatch.id} (${duplicateMatch.billingPeriodStart} to ${duplicateMatch.billingPeriodEnd})`,
        explanation: `Potential duplicate utility bill detected. Matches existing bill ${duplicateMatch.billNumber || duplicateMatch.id} by invoice number, file SHA-256, or overlapping stage billing period.`,
        suggestedAction: 'Confirm whether this is a supplemental meter invoice or reverse the duplicate entry in Upload Bills.',
      })
    );
  }

  // F2: Unusually long or short billing period
  const periodDays = daysBetween(bill.billingPeriodStart, bill.billingPeriodEnd);
  if (periodDays > 45 || periodDays < 15) {
    const devPct = round2(((periodDays - 30) / 30) * 100);
    anomalies.push(
      makeAnomaly({
        ownerOrgId: bill.ownerOrgId,
        factoryId: bill.factoryId,
        departmentId: bill.departmentId,
        stageId: bill.stageId,
        machineId: bill.machineId,
        sourceType: 'Bill',
        sourceRefId: bill.id,
        sourceLabel: `${bill.billCategory} Bill ${bill.billNumber || bill.fileName}`,
        detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
        category: 'Bill Anomaly',
        severity: 'Medium',
        expectedValue: 30,
        observedValue: periodDays,
        unit: 'days',
        percentageDeviation: devPct,
        productionContext: `Billing period spans ${bill.billingPeriodStart} to ${bill.billingPeriodEnd} (${periodDays} days)`,
        explanation: `Billing window length (${periodDays} days) deviates significantly from the standard ~30-day utility cycle, which can distort monthly emission intensity trends.`,
        suggestedAction: 'Verify billing start/end dates on the source document and prorate if multi-month consolidated.',
      })
    );
  }

  // F3 & B/C: Spike vs historical bills of same category
  const histSameCategory = orgBills.filter(
    (b) => b.factoryId === bill.factoryId && b.billCategory === bill.billCategory
  );
  if (histSameCategory.length >= 2) {
    const histVals = histSameCategory.map((b) => b.verifiedData.totalConsumption);
    const { mean, stdDev } = meanAndStdDev(histVals);
    if (mean > 0) {
      const pctDev = round2(((qty - mean) / mean) * 100);
      const z = stdDev > 0 ? round2((qty - mean) / stdDev) : undefined;
      if (pctDev >= 40 || (z !== undefined && z >= 2.0)) {
        const isFuel = ['Diesel', 'Petrol', 'Natural Gas', 'LPG', 'Other Fuel'].includes(bill.billCategory);
        anomalies.push(
          makeAnomaly({
            ownerOrgId: bill.ownerOrgId,
            factoryId: bill.factoryId,
            departmentId: bill.departmentId,
            stageId: bill.stageId,
            machineId: bill.machineId,
            sourceType: 'Bill',
            sourceRefId: bill.id,
            sourceLabel: `${bill.billCategory} Bill ${bill.billNumber || bill.fileName}`,
            detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
            category: isFuel ? 'Abnormal Fuel Usage' : 'Bill Anomaly',
            severity: severityFromPct(pctDev),
            expectedValue: round2(mean),
            observedValue: qty,
            unit: bill.verifiedData.consumptionUnit,
            percentageDeviation: pctDev,
            zScore: z,
            productionContext: `Stage: ${stageName} · Historical ${bill.billCategory} avg: ${round2(mean)} ${bill.verifiedData.consumptionUnit}`,
            explanation: `${bill.billCategory} consumption (${qty} ${bill.verifiedData.consumptionUnit}) is +${pctDev}% above facility historical mean (${round2(mean)} ${bill.verifiedData.consumptionUnit})${z !== undefined ? ` (Z-score ${z})` : ''}.`,
            suggestedAction: isFuel
              ? 'Inspect generator/boiler combustion efficiency, fuel log reconciliations, and possible tank leakage.'
              : 'Verify meter multiplier/tariff slab and reconcile with stage production volume.',
          })
        );
      }
    }
  }

  // F4: Discrepancy between utility bill and metered sensor readings (>20% variance)
  const matchingReadings = sensorReadings.filter(
    (r) =>
      r.ownerOrgId === bill.ownerOrgId &&
      r.factoryId === bill.factoryId &&
      r.stageId === bill.stageId &&
      r.qualityFlag !== 'Invalid Negative' &&
      r.timestamp.slice(0, 10) >= bill.billingPeriodStart &&
      r.timestamp.slice(0, 10) <= bill.billingPeriodEnd &&
      ((bill.billCategory === 'Electricity' && r.normalizedUnit === 'kWh') ||
        (bill.billCategory === 'Diesel' && r.normalizedUnit === 'L') ||
        (bill.billCategory === 'Natural Gas' && r.normalizedUnit === 'm3'))
  );

  if (matchingReadings.length >= 2) {
    const sensorSum = round2(matchingReadings.reduce((s, r) => s + r.normalizedValue, 0));
    if (sensorSum > 0 && calculation.normalizedQuantity > 0) {
      const diffPct = round2(((calculation.normalizedQuantity - sensorSum) / sensorSum) * 100);
      if (Math.abs(diffPct) > 20) {
        anomalies.push(
          makeAnomaly({
            ownerOrgId: bill.ownerOrgId,
            factoryId: bill.factoryId,
            departmentId: bill.departmentId,
            stageId: bill.stageId,
            machineId: bill.machineId,
            sourceType: 'Bill',
            sourceRefId: bill.id,
            sourceLabel: `Bill vs Sensor Variance · ${bill.billNumber || stageName}`,
            detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
            category: 'Bill Anomaly',
            severity: Math.abs(diffPct) > 45 ? 'High' : 'Medium',
            expectedValue: sensorSum,
            observedValue: calculation.normalizedQuantity,
            unit: calculation.normalizedUnit,
            percentageDeviation: diffPct,
            productionContext: `${matchingReadings.length} metered sensor readings totaled ${sensorSum} ${calculation.normalizedUnit} during ${bill.billingPeriodStart}–${bill.billingPeriodEnd}`,
            explanation: `Utility bill (${calculation.normalizedQuantity} ${calculation.normalizedUnit}) differs by ${diffPct > 0 ? '+' : ''}${diffPct}% from sub-meter sensor logs (${sensorSum} ${calculation.normalizedUnit}) in the same stage period.`,
            suggestedAction: 'Audit unmetered auxiliary loads, CT/PT meter calibration, or overlapping stage boundaries.',
          })
        );
      }
    }
  }

  // B & D: Production-normalized stage emission spike & Idle period check
  const periodProd = productionRecords.filter(
    (p) =>
      p.ownerOrgId === bill.ownerOrgId &&
      p.factoryId === bill.factoryId &&
      p.stageId === bill.stageId &&
      p.recordDate >= bill.billingPeriodStart &&
      p.recordDate <= bill.billingPeriodEnd
  );
  const totalUnits = periodProd.reduce((s, p) => s + p.quantityProduced, 0);
  const seasonal = periodProd[0]?.seasonalFactor ?? 'Normal';
  const seasonalAllowance = seasonal === 'Peak Summer Cooling' ? 1.15 : seasonal === 'Winter Heating' ? 1.12 : 1.0;

  if (periodProd.length > 0 && totalUnits === 0 && calculation.co2eKg > 15) {
    anomalies.push(
      makeAnomaly({
        ownerOrgId: bill.ownerOrgId,
        factoryId: bill.factoryId,
        departmentId: bill.departmentId,
        stageId: bill.stageId,
        machineId: bill.machineId,
        sourceType: 'Stage',
        sourceRefId: bill.id,
        sourceLabel: `${stageName} · Zero-Output Consumption`,
        detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
        category: 'Idle Machine Consumption',
        severity: calculation.co2eKg > 200 ? 'High' : 'Medium',
        expectedValue: 0,
        observedValue: calculation.co2eKg,
        unit: 'kg CO2e',
        percentageDeviation: 100,
        productionContext: `Production logs show 0 units produced in ${stageName} during ${bill.billingPeriodStart}–${bill.billingPeriodEnd}`,
        explanation: `${calculation.co2eKg.toFixed(1)} kg CO2e recorded from ${bill.billCategory} while stage output was zero.`,
        suggestedAction: 'Check standby HVAC/compressor schedules and verify automated shutdown relays during idle shifts.',
      })
    );
  } else if (totalUnits > 0) {
    const currentIntensity = calculation.co2eKg / totalUnits;
    const prevCalcs = existingCalculations.filter(
      (c) => c.ownerOrgId === bill.ownerOrgId && c.stageId === bill.stageId && !c.isReversal && c.id !== calculation.id
    );
    if (prevCalcs.length >= 1) {
      const avgStageCo2 = prevCalcs.reduce((s, c) => s + c.co2eKg, 0) / prevCalcs.length;
      const adjustedBaseline = avgStageCo2 * seasonalAllowance;
      if (calculation.co2eKg > adjustedBaseline * 1.35) {
        const pct = round2(((calculation.co2eKg - adjustedBaseline) / adjustedBaseline) * 100);
        anomalies.push(
          makeAnomaly({
            ownerOrgId: bill.ownerOrgId,
            factoryId: bill.factoryId,
            departmentId: bill.departmentId,
            stageId: bill.stageId,
            machineId: bill.machineId,
            sourceType: 'Stage',
            sourceRefId: calculation.id,
            sourceLabel: `${stageName} Emission Spike`,
            detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
            category: 'Emission Spike',
            severity: severityFromPct(pct),
            expectedValue: round2(adjustedBaseline),
            observedValue: calculation.co2eKg,
            unit: 'kg CO2e',
            percentageDeviation: pct,
            productionContext: `Output: ${totalUnits} units (${round2(currentIntensity)} kg CO2e/unit) · Seasonal profile: ${seasonal}`,
            explanation: `Even after adjusting for ${seasonal} seasonal variance, ${stageName} emissions (${calculation.co2eKg.toFixed(1)} kg CO2e) exceed historical baseline (${round2(adjustedBaseline)} kg CO2e) by +${pct}%.`,
            suggestedAction: 'Review machine thermal efficiency, scrap/rework rates, and shift operating hours.',
          })
        );
      }
    }
  }

  // A: Machine baseline check if machineId specified
  if (bill.machineId) {
    const machine = machines.find((m) => m.id === bill.machineId);
    if (machine && bill.billCategory === 'Electricity' && machine.baselineKwhPerHour > 0) {
      const expectedHours = Math.max(8, periodProd.reduce((s, p) => s + p.operatingHours, 0) || periodDays * 16);
      const expectedKwh = round2(machine.baselineKwhPerHour * expectedHours);
      if (calculation.normalizedQuantity > expectedKwh * 1.35) {
        const pct = round2(((calculation.normalizedQuantity - expectedKwh) / expectedKwh) * 100);
        anomalies.push(
          makeAnomaly({
            ownerOrgId: bill.ownerOrgId,
            factoryId: bill.factoryId,
            departmentId: bill.departmentId,
            stageId: bill.stageId,
            machineId: machine.id,
            sourceType: 'Machine',
            sourceRefId: machine.id,
            sourceLabel: `${machine.name} (${machine.code})`,
            detectionDate: bill.billingDate || new Date().toISOString().slice(0, 10),
            category: 'High Energy Consumption',
            severity: severityFromPct(pct),
            expectedValue: expectedKwh,
            observedValue: calculation.normalizedQuantity,
            unit: 'kWh',
            percentageDeviation: pct,
            productionContext: `Baseline ${machine.baselineKwhPerHour} kWh/hr × ${expectedHours} hrs = ${expectedKwh} kWh`,
            explanation: `${machine.name} consumed ${calculation.normalizedQuantity} kWh, exceeding rated baseline (${expectedKwh} kWh) by +${pct}%.`,
            suggestedAction: 'Inspect motor bearings, power factor correction, and unlogged overtime runs.',
          })
        );
      }
    }
  }

  return anomalies;
}

/**
 * Evaluates Sensor Batch quality + Categories A, D, E.
 */
export function evaluateSensorBatchAnomalies(params: {
  ownerOrgId: string;
  device: SensorDevice;
  readings: SensorReadingRecord[];
  historicalReadings: SensorReadingRecord[];
  machine?: FactoryMachine;
  productionRecords: FactoryProductionRecord[];
  stageName: string;
}): {
  flaggedReadings: SensorReadingRecord[];
  anomalies: FactoryAnomalyRecord[];
} {
  const { ownerOrgId, device, readings, historicalReadings, machine, productionRecords, stageName } = params;
  const anomalies: FactoryAnomalyRecord[] = [];
  const sorted = [...readings].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const validHistory = historicalReadings
    .filter((r) => r.sensorId === device.id && r.normalizedValue >= 0 && r.qualityFlag !== 'Invalid Negative')
    .map((r) => r.normalizedValue);
  const batchPositive = sorted.filter((r) => r.normalizedValue >= 0).map((r) => r.normalizedValue);
  const refSeries = [...validHistory, ...batchPositive];
  const { mean, stdDev } = meanAndStdDev(refSeries);

  const flaggedReadings: SensorReadingRecord[] = [];
  let stuckRun = 1;

  for (let i = 0; i < sorted.length; i += 1) {
    const r = { ...sorted[i] };
    const dateStr = r.timestamp.slice(0, 10);

    // E1: Negative reading
    if (r.rawValue < 0 || r.normalizedValue < 0) {
      r.qualityFlag = 'Invalid Negative';
      anomalies.push(
        makeAnomaly({
          ownerOrgId,
          factoryId: device.factoryId,
          departmentId: device.departmentId,
          stageId: device.stageId,
          machineId: device.machineId,
          sourceType: 'Sensor',
          sourceRefId: r.id,
          sourceLabel: `${device.sensorCode} (${device.name})`,
          detectionDate: dateStr,
          category: 'Sensor Anomaly',
          severity: 'High',
          expectedValue: round2(Math.max(0, mean)),
          observedValue: r.rawValue,
          unit: r.rawUnit,
          percentageDeviation: -100,
          productionContext: `Timestamp ${r.timestamp} · Stage: ${stageName}`,
          explanation: `Negative meter reading (${r.rawValue} ${r.rawUnit}) detected. Physically impossible for cumulative/interval utility consumption; excluded from CO2e calculation.`,
          suggestedAction: 'Inspect CT polarity reversal, meter rollover, or telemetry scaling offset.',
        })
      );
      flaggedReadings.push(r);
      continue;
    }

    // E2: Stuck constant reading (>= 4 consecutive identical positive values)
    if (i > 0 && r.normalizedValue === sorted[i - 1].normalizedValue && r.normalizedValue > 0) {
      stuckRun += 1;
      if (stuckRun === 4) {
        r.qualityFlag = 'Stuck Constant';
        anomalies.push(
          makeAnomaly({
            ownerOrgId,
            factoryId: device.factoryId,
            departmentId: device.departmentId,
            stageId: device.stageId,
            machineId: device.machineId,
            sourceType: 'Sensor',
            sourceRefId: r.id,
            sourceLabel: `${device.sensorCode} (${device.name})`,
            detectionDate: dateStr,
            category: 'Sensor Anomaly',
            severity: 'Medium',
            expectedValue: round2(mean),
            observedValue: r.normalizedValue,
            unit: r.normalizedUnit,
            percentageDeviation: 0,
            productionContext: `4+ identical consecutive values of ${r.normalizedValue} ${r.normalizedUnit}`,
            explanation: `Sensor ${device.sensorCode} reported repeated identical non-zero values (${r.normalizedValue} ${r.normalizedUnit}), indicating a frozen PLC register or cached telemetry frame.`,
            suggestedAction: 'Restart edge gateway polling loop and verify live Modbus/MQTT register updates.',
          })
        );
      }
    } else {
      stuckRun = 1;
    }

    // E3: Missing reading gap / Irregular interval
    if (i > 0) {
      const diffMinutes = (Date.parse(r.timestamp) - Date.parse(sorted[i - 1].timestamp)) / (1000 * 60);
      const expectedMin = device.expectedIntervalMinutes || 60;
      if (diffMinutes > expectedMin * 2.5) {
        r.qualityFlag = 'Missing Gap';
        anomalies.push(
          makeAnomaly({
            ownerOrgId,
            factoryId: device.factoryId,
            departmentId: device.departmentId,
            stageId: device.stageId,
            machineId: device.machineId,
            sourceType: 'Sensor',
            sourceRefId: r.id,
            sourceLabel: `${device.sensorCode} Telemetry Gap`,
            detectionDate: dateStr,
            category: 'Sensor Anomaly',
            severity: diffMinutes > expectedMin * 6 ? 'High' : 'Low',
            expectedValue: expectedMin,
            observedValue: round2(diffMinutes),
            unit: 'min',
            percentageDeviation: round2(((diffMinutes - expectedMin) / expectedMin) * 100),
            productionContext: `Gap from ${sorted[i - 1].timestamp} to ${r.timestamp}`,
            explanation: `Missing telemetry window of ${Math.round(diffMinutes)} minutes (expected every ${expectedMin} minutes).`,
            suggestedAction: 'Backfill missing interval logs from local PLC buffer or utility AMR portal.',
          })
        );
      } else if (Math.abs(diffMinutes - expectedMin) > expectedMin * 0.55) {
        r.qualityFlag = 'Irregular Interval';
      }
    }

    // E4 + A: Sudden spike (Z-score >= 2.2 or > 2.2x machine hourly baseline)
    const zScore = stdDev > 0 ? round2((r.normalizedValue - mean) / stdDev) : 0;
    const baselineRef =
      machine && machine.baselineKwhPerHour > 0 && r.normalizedUnit === 'kWh'
        ? machine.baselineKwhPerHour
        : mean;

    if (baselineRef > 0 && (r.normalizedValue > baselineRef * 2.1 || (refSeries.length >= 4 && zScore >= 2.2))) {
      r.qualityFlag = 'Spike';
      const pct = round2(((r.normalizedValue - baselineRef) / baselineRef) * 100);
      anomalies.push(
        makeAnomaly({
          ownerOrgId,
          factoryId: device.factoryId,
          departmentId: device.departmentId,
          stageId: device.stageId,
          machineId: device.machineId,
          sourceType: machine ? 'Machine' : 'Sensor',
          sourceRefId: r.id,
          sourceLabel: machine ? `${machine.name} (${device.sensorCode})` : `${device.sensorCode}`,
          detectionDate: dateStr,
          category: machine ? 'High Energy Consumption' : 'Sensor Anomaly',
          severity: severityFromPct(pct),
          expectedValue: round2(baselineRef),
          observedValue: r.normalizedValue,
          unit: r.normalizedUnit,
          percentageDeviation: pct,
          zScore,
          productionContext: `Timestamp ${r.timestamp} · Stage: ${stageName}`,
          explanation: `Consumption spike (${r.normalizedValue} ${r.normalizedUnit}) is +${pct}% above baseline (${round2(baselineRef)} ${r.normalizedUnit}, Z-score ${zScore}).`,
          suggestedAction: 'Inspect equipment load surge, startup inrush, or abnormal mechanical friction.',
        })
      );
    }

    // D: Idle machine consumption when production = 0 on that date
    const prodOnDate = productionRecords.filter(
      (p) =>
        p.ownerOrgId === ownerOrgId &&
        p.factoryId === device.factoryId &&
        p.stageId === device.stageId &&
        p.recordDate === dateStr
    );
    if (
      prodOnDate.length > 0 &&
      prodOnDate.every((p) => p.quantityProduced === 0) &&
      r.normalizedValue > 5
    ) {
      anomalies.push(
        makeAnomaly({
          ownerOrgId,
          factoryId: device.factoryId,
          departmentId: device.departmentId,
          stageId: device.stageId,
          machineId: device.machineId,
          sourceType: 'Machine',
          sourceRefId: r.id,
          sourceLabel: `${machine?.name ?? device.sensorCode} Idle Load`,
          detectionDate: dateStr,
          category: 'Idle Machine Consumption',
          severity: r.normalizedValue > 30 ? 'High' : 'Medium',
          expectedValue: 0,
          observedValue: r.normalizedValue,
          unit: r.normalizedUnit,
          percentageDeviation: 100,
          productionContext: `Zero units produced on ${dateStr} in ${stageName}`,
          explanation: `Metered draw of ${r.normalizedValue} ${r.normalizedUnit} recorded while ${stageName} production output was 0.`,
          suggestedAction: 'Enable automatic idle power-down or verify standby heaters/chillers are off during non-production shifts.',
        })
      );
    }

    if (!r.qualityFlag) {
      r.qualityFlag = 'Valid' as SensorReadingQualityFlag;
    }
    flaggedReadings.push(r);
  }

  return { flaggedReadings, anomalies };
}

export function getAnomalyCategorySummary(anomalies: FactoryAnomalyRecord[]): Record<FactoryAnomalyCategory, number> {
  const counts: Record<FactoryAnomalyCategory, number> = {
    'High Energy Consumption': 0,
    'Emission Spike': 0,
    'Abnormal Fuel Usage': 0,
    'Idle Machine Consumption': 0,
    'Sensor Anomaly': 0,
    'Bill Anomaly': 0,
  };
  for (const a of anomalies) {
    counts[a.category] = (counts[a.category] || 0) + 1;
  }
  return counts;
}
