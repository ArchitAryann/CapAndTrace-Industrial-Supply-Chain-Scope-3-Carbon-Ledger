import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CapAndTraceDatabase,
  EmissionScope,
  FactoryAnomalyRecord,
  FactoryEmissionCalculation,
  FactoryReportScope,
  GeneratedFactoryReport,
  User,
} from '../types/domain';
import type { ReportWorkbookPayload } from '../../../backend/src/services/factoryProcessingService';
import { round2 } from './calculationEngine';
import { verifyLedgerIntegrity } from './ledgerService';

export interface ReportFilterRequest {
  title: string;
  reportScope: FactoryReportScope;
  factoryId?: string;
  departmentId?: string;
  stageId?: string;
  machineId?: string;
  productId?: string;
  emissionScopeFilter: 'All' | EmissionScope;
  periodStart: string;
  periodEnd: string;
  format: 'PDF' | 'XLSX' | 'CSV';
}

export interface CompiledFactoryReportData {
  reportId: string;
  title: string;
  organizationId: string;
  organizationName: string;
  reportScope: FactoryReportScope;
  reportScopeLabel: string;
  emissionScopeFilter: 'All' | EmissionScope;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  generatedByUserId: string;
  generatedByName: string;
  totalCo2eKg: number;
  totalCo2eTonnes: number;
  scope1Kg: number;
  scope2Kg: number;
  scope3Kg: number;
  billCount: number;
  sensorCalculationCount: number;
  anomalyCount: number;
  openAnomalyCount: number;
  ledgerVerified: boolean;
  calculations: FactoryEmissionCalculation[];
  anomalies: FactoryAnomalyRecord[];
  workbookPayload: ReportWorkbookPayload;
}

export async function compileFactoryReportData(
  db: CapAndTraceDatabase,
  actor: User,
  req: ReportFilterRequest
): Promise<CompiledFactoryReportData> {
  const ownerOrgId = actor.organizationId;
  const org = db.organizations.find((o) => o.id === ownerOrgId);
  const orgName = org?.name ?? actor.name;

  const isVisibleOrg = (itemOrgId: string) =>
    actor.role === 'admin' || actor.role === 'auditor' ? true : itemOrgId === ownerOrgId;

  const activeCalcs = db.factoryCalculations.filter((c) => {
    if (!isVisibleOrg(c.ownerOrgId)) return false;
    if (c.isReversal || c.reversedCalculationId || c.doubleCountExcluded) return false;
    if (req.periodStart && c.billingOrReadingDate < req.periodStart) return false;
    if (req.periodEnd && c.billingOrReadingDate > req.periodEnd) return false;
    if (req.emissionScopeFilter !== 'All' && c.scope !== req.emissionScopeFilter) return false;

    if (req.reportScope === 'Entire Factory' && req.factoryId && c.factoryId !== req.factoryId) return false;
    if (req.reportScope === 'Department' && req.departmentId && c.departmentId !== req.departmentId) return false;
    if (req.reportScope === 'Production Stage' && req.stageId && c.stageId !== req.stageId) return false;
    if (req.reportScope === 'Machine' && req.machineId && c.machineId !== req.machineId) return false;
    if (req.reportScope === 'Product' && req.productId && c.productId !== req.productId) return false;
    return true;
  });

  const matchingAnomalies = db.factoryAnomalies.filter((a) => {
    if (!isVisibleOrg(a.ownerOrgId)) return false;
    if (req.periodStart && a.detectionDate < req.periodStart) return false;
    if (req.periodEnd && a.detectionDate > req.periodEnd) return false;
    if (req.reportScope === 'Entire Factory' && req.factoryId && a.factoryId !== req.factoryId) return false;
    if (req.reportScope === 'Department' && req.departmentId && a.departmentId !== req.departmentId) return false;
    if (req.reportScope === 'Production Stage' && req.stageId && a.stageId !== req.stageId) return false;
    if (req.reportScope === 'Machine' && req.machineId && a.machineId !== req.machineId) return false;
    return true;
  });

  const matchingProd = db.factoryProductionRecords.filter((p) => {
    if (!isVisibleOrg(p.ownerOrgId)) return false;
    if (req.periodStart && p.recordDate < req.periodStart) return false;
    if (req.periodEnd && p.recordDate > req.periodEnd) return false;
    if (req.reportScope === 'Entire Factory' && req.factoryId && p.factoryId !== req.factoryId) return false;
    if (req.reportScope === 'Department' && req.departmentId && p.departmentId !== req.departmentId) return false;
    if (req.reportScope === 'Production Stage' && req.stageId && p.stageId !== req.stageId) return false;
    if (req.reportScope === 'Machine' && req.machineId && p.machineId !== req.machineId) return false;
    if (req.reportScope === 'Product' && req.productId && p.productId !== req.productId) return false;
    return true;
  });

  const scope1Kg = round2(activeCalcs.filter((c) => c.scope === 'Scope 1').reduce((s, c) => s + c.co2eKg, 0));
  const scope2Kg = round2(activeCalcs.filter((c) => c.scope === 'Scope 2').reduce((s, c) => s + c.co2eKg, 0));
  const scope3Kg = round2(activeCalcs.filter((c) => c.scope === 'Scope 3').reduce((s, c) => s + c.co2eKg, 0));
  const totalCo2eKg = round2(scope1Kg + scope2Kg + scope3Kg);
  const totalCo2eTonnes = Number((totalCo2eKg / 1000).toFixed(4));

  const billIds = new Set(activeCalcs.filter((c) => c.sourceType === 'Bill').map((c) => c.sourceRecordId));
  const sensorCalcCount = activeCalcs.filter((c) => c.sourceType === 'Sensor').length;

  const factoryMap = new Map(db.factories.map((f) => [f.id, f.name]));
  const deptMap = new Map(db.productionDepartments.map((d) => [d.id, d.name]));
  const stageMap = new Map(db.productionStages.map((s) => [s.id, s.name]));
  const machineMap = new Map(db.factoryMachines.map((m) => [m.id, m.name]));
  const productMap = new Map(db.products.map((p) => [p.id, p.name]));

  let reportScopeLabel = 'Entire Factory Scope';
  if (req.reportScope === 'Entire Factory' && req.factoryId) {
    reportScopeLabel = `Factory: ${factoryMap.get(req.factoryId) ?? req.factoryId}`;
  } else if (req.reportScope === 'Department' && req.departmentId) {
    reportScopeLabel = `Department: ${deptMap.get(req.departmentId) ?? req.departmentId}`;
  } else if (req.reportScope === 'Production Stage' && req.stageId) {
    reportScopeLabel = `Stage: ${stageMap.get(req.stageId) ?? req.stageId}`;
  } else if (req.reportScope === 'Machine' && req.machineId) {
    reportScopeLabel = `Machine: ${machineMap.get(req.machineId) ?? req.machineId}`;
  } else if (req.reportScope === 'Product' && req.productId) {
    reportScopeLabel = `Product: ${productMap.get(req.productId) ?? req.productId}`;
  } else if (req.reportScope === 'Date Range') {
    reportScopeLabel = `Date Range (${req.periodStart} to ${req.periodEnd})`;
  }

  // Stage aggregation
  const stageBuckets = new Map<
    string,
    {
      stageName: string;
      departmentName: string;
      totalCo2eKg: number;
      scope1Kg: number;
      scope2Kg: number;
      scope3Kg: number;
      productionUnits: number;
      unitLabel: string;
    }
  >();

  for (const c of activeCalcs) {
    const key = c.stageId;
    const existing = stageBuckets.get(key) ?? {
      stageName: stageMap.get(c.stageId) ?? c.stageId,
      departmentName: deptMap.get(c.departmentId) ?? c.departmentId,
      totalCo2eKg: 0,
      scope1Kg: 0,
      scope2Kg: 0,
      scope3Kg: 0,
      productionUnits: 0,
      unitLabel: 'unit',
    };
    existing.totalCo2eKg = round2(existing.totalCo2eKg + c.co2eKg);
    if (c.scope === 'Scope 1') existing.scope1Kg = round2(existing.scope1Kg + c.co2eKg);
    if (c.scope === 'Scope 2') existing.scope2Kg = round2(existing.scope2Kg + c.co2eKg);
    if (c.scope === 'Scope 3') existing.scope3Kg = round2(existing.scope3Kg + c.co2eKg);
    stageBuckets.set(key, existing);
  }

  for (const p of matchingProd) {
    const bucket = stageBuckets.get(p.stageId);
    if (bucket) {
      bucket.productionUnits += p.quantityProduced;
      bucket.unitLabel = p.unit || bucket.unitLabel;
    }
  }

  const stages = Array.from(stageBuckets.values()).map((s) => ({
    stageName: s.stageName,
    departmentName: s.departmentName,
    totalCo2eKg: s.totalCo2eKg,
    scope1Kg: s.scope1Kg,
    scope2Kg: s.scope2Kg,
    scope3Kg: s.scope3Kg,
    productionUnits: s.productionUnits,
    productionUnitLabel: s.unitLabel,
    intensityPerUnit: s.productionUnits > 0 ? Number((s.totalCo2eKg / s.productionUnits).toFixed(3)) : 0,
  }));

  const ledgerCheck = await verifyLedgerIntegrity(db.ledgerEvents);
  const orgLedgerEvents = db.ledgerEvents
    .filter((e) => isVisibleOrg(e.supplierId))
    .sort((a, b) => a.sequence - b.sequence)
    .slice(-25);

  const now = new Date().toISOString();
  const reportId = `RPT-${now.slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const workbookPayload: ReportWorkbookPayload = {
    reportId,
    title: req.title.trim() || `Factory Carbon Emissions Report (${reportScopeLabel})`,
    organizationName: orgName,
    reportScopeLabel,
    emissionScopeFilter: req.emissionScopeFilter,
    periodStart: req.periodStart,
    periodEnd: req.periodEnd,
    generatedAt: now,
    generatedByName: actor.name,
    summary: {
      totalCo2eKg,
      totalCo2eTonnes,
      scope1Kg,
      scope2Kg,
      scope3Kg,
      billCount: billIds.size,
      sensorCalculationCount: sensorCalcCount,
      anomalyCount: matchingAnomalies.length,
      openAnomalyCount: matchingAnomalies.filter((a) => a.status === 'Open' || a.status === 'Investigating').length,
      ledgerVerified: ledgerCheck.isValid,
    },
    stages,
    sources: activeCalcs.map((c) => ({
      sourceType: c.sourceType,
      sourceReference: c.sourceReference,
      date: c.billingOrReadingDate,
      factoryName: factoryMap.get(c.factoryId) ?? c.factoryId,
      departmentName: deptMap.get(c.departmentId) ?? c.departmentId,
      stageName: stageMap.get(c.stageId) ?? c.stageId,
      machineName: c.machineId ? machineMap.get(c.machineId) ?? c.machineId : 'Stage-level',
      energyCategory: c.energyCategory,
      scope: c.scope,
      activityQuantity: c.normalizedQuantity,
      activityUnit: c.normalizedUnit,
      factorName: c.factorName,
      factorValue: c.factorKgCo2ePerUnit,
      factorVersion: c.factorVersion,
      co2eKg: c.co2eKg,
      measurementQuality: c.measurementQuality,
      breakdown: c.calculationBreakdown,
    })),
    anomalies: matchingAnomalies.map((a) => ({
      detectionDate: a.detectionDate,
      category: a.category,
      severity: a.severity,
      status: a.status,
      sourceLabel: a.sourceLabel,
      expectedValue: a.expectedValue,
      observedValue: a.observedValue,
      unit: a.unit,
      percentageDeviation: a.percentageDeviation,
      explanation: a.explanation,
    })),
    ledgerEntries: orgLedgerEvents.map((e) => ({
      sequence: e.sequence,
      eventType: e.eventType,
      createdAt: e.createdAt,
      actorName: e.actorName,
      eventHash: e.eventHash,
      previousEventHash: e.previousEventHash,
    })),
  };

  return {
    reportId,
    title: workbookPayload.title,
    organizationId: ownerOrgId,
    organizationName: orgName,
    reportScope: req.reportScope,
    reportScopeLabel,
    emissionScopeFilter: req.emissionScopeFilter,
    periodStart: req.periodStart,
    periodEnd: req.periodEnd,
    generatedAt: now,
    generatedByUserId: actor.id,
    generatedByName: actor.name,
    totalCo2eKg,
    totalCo2eTonnes,
    scope1Kg,
    scope2Kg,
    scope3Kg,
    billCount: billIds.size,
    sensorCalculationCount: sensorCalcCount,
    anomalyCount: matchingAnomalies.length,
    openAnomalyCount: workbookPayload.summary.openAnomalyCount,
    ledgerVerified: ledgerCheck.isValid,
    calculations: activeCalcs,
    anomalies: matchingAnomalies,
    workbookPayload,
  };
}

export function buildGeneratedReportRecord(
  compiled: CompiledFactoryReportData,
  req: ReportFilterRequest
): GeneratedFactoryReport {
  return {
    id: compiled.reportId,
    ownerOrgId: compiled.organizationId,
    title: compiled.title,
    reportScope: req.reportScope,
    factoryId: req.factoryId,
    departmentId: req.departmentId,
    stageId: req.stageId,
    machineId: req.machineId,
    productId: req.productId,
    emissionScopeFilter: req.emissionScopeFilter,
    periodStart: compiled.periodStart,
    periodEnd: compiled.periodEnd,
    format: req.format,
    generatedAt: compiled.generatedAt,
    generatedByUserId: compiled.generatedByUserId,
    generatedByName: compiled.generatedByName,
    totalCo2eKg: compiled.totalCo2eKg,
    totalCo2eTonnes: compiled.totalCo2eTonnes,
    scope1Kg: compiled.scope1Kg,
    scope2Kg: compiled.scope2Kg,
    scope3Kg: compiled.scope3Kg,
    anomalyCount: compiled.anomalyCount,
    snapshotJson: JSON.stringify(compiled.workbookPayload),
  };
}

export function downloadFactoryPdfReport(payload: ReportWorkbookPayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const teal: [number, number, number] = [15, 118, 110];
  const slate: [number, number, number] = [30, 41, 59];

  // PAGE 1: Executive Summary
  doc.setFillColor(...teal);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('CapAndTrace · Industrial Carbon Emission Report', 40, 38);
  doc.setFontSize(10);
  doc.text(`${payload.title}  |  Report ID: ${payload.reportId}`, 40, 60);

  doc.setTextColor(...slate);
  doc.setFontSize(13);
  doc.text('1. Executive Summary', 40, 118);

  autoTable(doc, {
    startY: 132,
    head: [['Report Attribute', 'Verified Value']],
    body: [
      ['Organization', payload.organizationName],
      ['Reporting Scope', payload.reportScopeLabel],
      ['Emission Scope Filter', payload.emissionScopeFilter],
      ['Reporting Period', `${payload.periodStart} to ${payload.periodEnd}`],
      ['Generated Timestamp (UTC)', payload.generatedAt],
      ['Prepared By', payload.generatedByName],
      ['Total Carbon Footprint', `${payload.summary.totalCo2eKg.toLocaleString()} kg CO2e (${payload.summary.totalCo2eTonnes.toFixed(3)} t)`],
      ['Scope 1 (Direct Fuel Combustion)', `${payload.summary.scope1Kg.toLocaleString()} kg CO2e`],
      ['Scope 2 (Purchased Electricity)', `${payload.summary.scope2Kg.toLocaleString()} kg CO2e`],
      ['Scope 3 (Utilities / Water Supply)', `${payload.summary.scope3Kg.toLocaleString()} kg CO2e`],
      ['Verified Utility Bills / Sensor Entries', `${payload.summary.billCount} bills / ${payload.summary.sensorCalculationCount} sensor records`],
      ['Anomalies Detected (Open)', `${payload.summary.anomalyCount} total (${payload.summary.openAnomalyCount} open)`],
      ['SHA-256 Ledger Integrity', payload.summary.ledgerVerified ? 'VERIFIED INTACT' : 'TAMPER DETECTED'],
    ],
    headStyles: { fillColor: teal },
    styles: { fontSize: 9, cellPadding: 6 },
  });

  // PAGE 2: Production Stage Emissions
  doc.addPage();
  doc.setFontSize(13);
  doc.setTextColor(...slate);
  doc.text('2. Production Stage & Department Breakdown', 40, 44);
  autoTable(doc, {
    startY: 58,
    head: [['Stage', 'Department', 'Total (kg)', 'Scope 1', 'Scope 2', 'Scope 3', 'Output', 'kg / Unit']],
    body: payload.stages.length > 0
      ? payload.stages.map((s) => [
          s.stageName,
          s.departmentName,
          s.totalCo2eKg.toFixed(1),
          s.scope1Kg.toFixed(1),
          s.scope2Kg.toFixed(1),
          s.scope3Kg.toFixed(1),
          `${s.productionUnits} ${s.productionUnitLabel}`,
          s.intensityPerUnit.toFixed(2),
        ])
      : [['No stage emissions recorded in selected filter window', '-', '0', '0', '0', '0', '0', '0']],
    headStyles: { fillColor: teal },
    styles: { fontSize: 8.5, cellPadding: 5 },
  });

  // PAGE 3: Bill & Sensor Emission Sources
  doc.addPage();
  doc.setFontSize(13);
  doc.setTextColor(...slate);
  doc.text('3. Verified Utility Bills & Metered Sensor Sources', 40, 44);
  autoTable(doc, {
    startY: 58,
    head: [['Type', 'Reference', 'Date', 'Stage', 'Category', 'Scope', 'Activity', 'Factor', 'CO2e (kg)']],
    body: payload.sources.length > 0
      ? payload.sources.map((src) => [
          src.sourceType,
          src.sourceReference,
          src.date,
          src.stageName,
          src.energyCategory,
          src.scope,
          `${src.activityQuantity} ${src.activityUnit}`,
          `${src.factorValue} (${src.factorVersion})`,
          src.co2eKg.toFixed(2),
        ])
      : [['-', 'No emission source records in selected window', '-', '-', '-', '-', '-', '-', '0']],
    headStyles: { fillColor: teal },
    styles: { fontSize: 8, cellPadding: 4 },
  });

  // PAGE 4: Anomaly & Compliance Summary
  doc.addPage();
  doc.setFontSize(13);
  doc.setTextColor(...slate);
  doc.text('4. Anomaly Detection & Compliance Summary', 40, 44);
  autoTable(doc, {
    startY: 58,
    head: [['Date', 'Category', 'Severity', 'Status', 'Source', 'Dev %', 'Summary']],
    body: payload.anomalies.length > 0
      ? payload.anomalies.map((a) => [
          a.detectionDate,
          a.category,
          a.severity,
          a.status,
          a.sourceLabel,
          `${a.percentageDeviation > 0 ? '+' : ''}${a.percentageDeviation}%`,
          a.explanation.slice(0, 120),
        ])
      : [['-', 'No anomalies flagged during selected window', '-', '-', '-', '-', '-']],
    headStyles: { fillColor: teal },
    styles: { fontSize: 8, cellPadding: 4 },
  });

  // PAGE 5: Methodology & SHA-256 Ledger Audit Trail
  doc.addPage();
  doc.setFontSize(13);
  doc.setTextColor(...slate);
  doc.text('5. Methodology & SHA-256 Carbon Ledger Trail', 40, 44);
  doc.setFontSize(9);
  doc.text(
    [
      'Core Formula: Emissions (kg CO2e) = Normalized Activity Quantity × Versioned Emission Factor',
      'Unit Normalization: 1 MWh = 1,000 kWh | 1 kL = 1,000 L | 1 ft³ NG = 0.028317 m³ | 1 kg LPG = 1.852 L',
      'Double-Counting Rule: Metered sensor calculations overlapping a verified utility bill in the same',
      'stage, energy category, and billing period are flagged & excluded from net Scope totals.',
      'Reversal Policy: Verified calculations cannot be overwritten; corrections append a reversal record.',
    ],
    40,
    64
  );

  autoTable(doc, {
    startY: 138,
    head: [['Seq #', 'Event Type', 'Timestamp', 'Actor', 'Event SHA-256 Hash (Prefix)']],
    body: payload.ledgerEntries.map((l) => [
      String(l.sequence),
      l.eventType,
      l.createdAt.slice(0, 19),
      l.actorName,
      l.eventHash.slice(0, 32) + '...',
    ]),
    headStyles: { fillColor: teal },
    styles: { fontSize: 8, cellPadding: 4 },
  });

  doc.save(`CapAndTrace_${payload.reportId}.pdf`);
}

export function downloadFactoryCsvReport(payload: ReportWorkbookPayload): void {
  const esc = (val: unknown) => {
    const str = String(val ?? '');
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };

  const lines: string[] = [
    ['Report ID', payload.reportId].map(esc).join(','),
    ['Title', payload.title].map(esc).join(','),
    ['Organization', payload.organizationName].map(esc).join(','),
    ['Scope', payload.reportScopeLabel].map(esc).join(','),
    ['Period', `${payload.periodStart} to ${payload.periodEnd}`].map(esc).join(','),
    ['Total CO2e (kg)', payload.summary.totalCo2eKg].map(esc).join(','),
    ['Scope 1 (kg)', payload.summary.scope1Kg].map(esc).join(','),
    ['Scope 2 (kg)', payload.summary.scope2Kg].map(esc).join(','),
    ['Scope 3 (kg)', payload.summary.scope3Kg].map(esc).join(','),
    '',
    [
      'Source Type',
      'Reference',
      'Date',
      'Factory',
      'Department',
      'Stage',
      'Machine',
      'Energy Category',
      'Scope',
      'Activity Qty',
      'Unit',
      'Emission Factor',
      'Factor Value',
      'Version',
      'CO2e (kg)',
      'Quality',
      'Formula Breakdown',
    ].join(','),
    ...payload.sources.map((s) =>
      [
        s.sourceType,
        s.sourceReference,
        s.date,
        s.factoryName,
        s.departmentName,
        s.stageName,
        s.machineName,
        s.energyCategory,
        s.scope,
        s.activityQuantity,
        s.activityUnit,
        s.factorName,
        s.factorValue,
        s.factorVersion,
        s.co2eKg,
        s.measurementQuality,
        s.breakdown,
      ]
        .map(esc)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CapAndTrace_${payload.reportId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadFactoryExcelReport(payload: ReportWorkbookPayload): Promise<void> {
  const res = await fetch('/api/factory/reports/xlsx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Excel export failed.' }));
    throw new Error(err.error || 'Excel export failed.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CapAndTrace_${payload.reportId}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
