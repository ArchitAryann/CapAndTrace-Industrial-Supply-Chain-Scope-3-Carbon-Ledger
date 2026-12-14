import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import {
  buildGeneratedReportRecord,
  compileFactoryReportData,
  downloadFactoryCsvReport,
  downloadFactoryExcelReport,
  downloadFactoryPdfReport,
  type CompiledFactoryReportData,
} from '../services/factoryReportService';
import {
  getVisibleDepartmentsForUser,
  getVisibleFactoriesForUser,
  getVisibleGeneratedReportsForUser,
  getVisibleMachinesForUser,
  getVisibleProductsForUser,
  getVisibleStagesForUser,
} from '../services/repository';
import type { EmissionScope, FactoryReportScope } from '../types/domain';
import type { ReportWorkbookPayload } from '../../../backend/src/services/factoryProcessingService';

const REPORT_SCOPES: FactoryReportScope[] = [
  'Entire Factory',
  'Department',
  'Production Stage',
  'Machine',
  'Product',
  'Date Range',
];

export const FactoryReportsPage: React.FC = () => {
  const { db, currentUser, setActiveView, pushToast, actions } = useApp();

  const factories = useMemo(
    () => (db && currentUser ? getVisibleFactoriesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const departments = useMemo(
    () => (db && currentUser ? getVisibleDepartmentsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const stages = useMemo(
    () => (db && currentUser ? getVisibleStagesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const machines = useMemo(
    () => (db && currentUser ? getVisibleMachinesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const products = useMemo(
    () => (db && currentUser ? getVisibleProductsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const reportHistory = useMemo(
    () => (db && currentUser ? getVisibleGeneratedReportsForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const [reportScope, setReportScope] = useState<FactoryReportScope>('Entire Factory');
  const [factoryId, setFactoryId] = useState(factories[0]?.id ?? '');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [stageId, setStageId] = useState(stages[0]?.id ?? '');
  const [machineId, setMachineId] = useState(machines[0]?.id ?? '');
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [emissionScopeFilter, setEmissionScopeFilter] = useState<'All' | EmissionScope>('All');
  const [periodStart, setPeriodStart] = useState('2026-10-01');
  const [periodEnd, setPeriodEnd] = useState('2026-12-31');
  const [customTitle, setCustomTitle] = useState('');
  const [previewPage, setPreviewPage] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [compiled, setCompiled] = useState<CompiledFactoryReportData | null>(null);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !currentUser) return;
    let active = true;
    compileFactoryReportData(db, currentUser, {
      title: customTitle,
      reportScope,
      factoryId: reportScope === 'Entire Factory' ? factoryId || factories[0]?.id : undefined,
      departmentId: reportScope === 'Department' ? departmentId || departments[0]?.id : undefined,
      stageId: reportScope === 'Production Stage' ? stageId || stages[0]?.id : undefined,
      machineId: reportScope === 'Machine' ? machineId || machines[0]?.id : undefined,
      productId: reportScope === 'Product' ? productId || products[0]?.id : undefined,
      emissionScopeFilter,
      periodStart,
      periodEnd,
      format: 'PDF',
    }).then((res) => {
      if (active) setCompiled(res);
    });
    return () => {
      active = false;
    };
  }, [
    db,
    currentUser,
    customTitle,
    reportScope,
    factoryId,
    departmentId,
    stageId,
    machineId,
    productId,
    emissionScopeFilter,
    periodStart,
    periodEnd,
    factories,
    departments,
    stages,
    machines,
    products,
  ]);

  if (!db || !currentUser) return null;

  const handleDownload = async (format: 'PDF' | 'XLSX' | 'CSV') => {
    if (!compiled) return;
    setExportingFormat(format);
    try {
      if (format === 'PDF') {
        downloadFactoryPdfReport(compiled.workbookPayload);
      } else if (format === 'CSV') {
        downloadFactoryCsvReport(compiled.workbookPayload);
      } else {
        await downloadFactoryExcelReport(compiled.workbookPayload);
      }

      const snapshotRecord = buildGeneratedReportRecord(compiled, {
        title: compiled.title,
        reportScope,
        factoryId: reportScope === 'Entire Factory' ? factoryId || factories[0]?.id : undefined,
        departmentId: reportScope === 'Department' ? departmentId || departments[0]?.id : undefined,
        stageId: reportScope === 'Production Stage' ? stageId || stages[0]?.id : undefined,
        machineId: reportScope === 'Machine' ? machineId || machines[0]?.id : undefined,
        productId: reportScope === 'Product' ? productId || products[0]?.id : undefined,
        emissionScopeFilter,
        periodStart,
        periodEnd,
        format,
      });
      await actions.saveFactoryReport(snapshotRecord);
    } catch (err) {
      pushToast({
        title: `${format} export failed`,
        message: err instanceof Error ? err.message : 'Unable to generate report.',
        type: 'error',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const handleRedownloadSnapshot = async (snapshotJson: string, format: 'PDF' | 'XLSX' | 'CSV') => {
    try {
      const payload = JSON.parse(snapshotJson) as ReportWorkbookPayload;
      if (format === 'PDF') downloadFactoryPdfReport(payload);
      else if (format === 'CSV') downloadFactoryCsvReport(payload);
      else await downloadFactoryExcelReport(payload);
    } catch (err) {
      pushToast({
        title: 'Re-download error',
        message: err instanceof Error ? err.message : 'Snapshot payload unavailable.',
        type: 'error',
      });
    }
  };

  const payload = compiled?.workbookPayload;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => setActiveView('factory-overview')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Factory Overview</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Audit-Ready Sustainability Reporting
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Download Emission Reports (PDF / Excel / CSV)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Generate reproducible, tenant-scoped 5-page PDF reports, multi-sheet Excel workbooks, or raw CSV exports backed by SHA-256 snapshots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!compiled || exportingFormat !== null}
            onClick={() => handleDownload('PDF')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white"
          >
            {exportingFormat === 'PDF' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            <span>Download 5-Page PDF</span>
          </button>
          <button
            type="button"
            disabled={!compiled || exportingFormat !== null}
            onClick={() => handleDownload('XLSX')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white"
          >
            {exportingFormat === 'XLSX' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
            <span>Download Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={!compiled || exportingFormat !== null}
            onClick={() => handleDownload('CSV')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Batch PCF &amp; QR</span>
          </button>
        </div>
      </div>

      <CarbonSubNav />

      {/* Report Configuration Controls */}
      <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Report Scope
          </label>
          <select
            value={reportScope}
            onChange={(e) => setReportScope(e.target.value as FactoryReportScope)}
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {REPORT_SCOPES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Target Selection
          </label>
          {reportScope === 'Entire Factory' && (
            <select
              value={factoryId}
              onChange={(e) => setFactoryId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {factories.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
          {reportScope === 'Department' && (
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          {reportScope === 'Production Stage' && (
            <select
              value={stageId}
              onChange={(e) => setStageId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {reportScope === 'Machine' && (
            <select
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          {reportScope === 'Product' && (
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {reportScope === 'Date Range' && (
            <div className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500">
              All Organization Facilities
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Emission Scope Filter
          </label>
          <select
            value={emissionScopeFilter}
            onChange={(e) => setEmissionScopeFilter(e.target.value as 'All' | EmissionScope)}
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="All">All Scopes (1 + 2 + 3)</option>
            <option value="Scope 1">Scope 1 Only</option>
            <option value="Scope 2">Scope 2 Only</option>
            <option value="Scope 3">Scope 3 Only</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Start Date
          </label>
          <input
            type="date"
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            End Date
          </label>
          <input
            type="date"
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Custom Title
          </label>
          <input
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Optional report title"
            className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
      </div>

      {/* Interactive 5-Page Live Preview */}
      {payload && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
            <div className="flex flex-wrap gap-1.5">
              {[
                { page: 1 as const, label: 'Page 1: Executive Summary' },
                { page: 2 as const, label: 'Page 2: Production Stages' },
                { page: 3 as const, label: 'Page 3: Bills & Sensors' },
                { page: 4 as const, label: 'Page 4: Anomalies' },
                { page: 5 as const, label: 'Page 5: Methodology & Ledger' },
              ].map((tab) => (
                <button
                  key={tab.page}
                  type="button"
                  onClick={() => setPreviewPage(tab.page)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    previewPage === tab.page
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Preview ID: {payload.reportId}
            </span>
          </div>

          <div className="p-6 space-y-5 text-xs">
            {previewPage === 1 && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{payload.title}</h2>
                    <p className="text-slate-500">
                      {payload.organizationName} · {payload.reportScopeLabel} · {payload.periodStart} to {payload.periodEnd}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {payload.summary.ledgerVerified ? 'SHA-256 Chain Verified' : 'Tamper Check Warning'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Total Emissions</span>
                    <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                      {payload.summary.totalCo2eKg.toLocaleString()} kg
                    </p>
                    <p className="text-[11px] text-emerald-600">{payload.summary.totalCo2eTonnes.toFixed(3)} t CO2e</p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Scope 1 / 2 / 3</span>
                    <p className="font-mono font-bold tabular-nums mt-0.5">
                      {payload.summary.scope1Kg.toFixed(0)} / {payload.summary.scope2Kg.toFixed(0)} / {payload.summary.scope3Kg.toFixed(0)} kg
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Verified Data Sources</span>
                    <p className="font-mono font-bold tabular-nums mt-0.5">
                      {payload.summary.billCount} Bills · {payload.summary.sensorCalculationCount} Sensor Batches
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <span className="text-slate-500">Anomalies</span>
                    <p className="font-mono font-bold tabular-nums mt-0.5">
                      {payload.summary.anomalyCount} total ({payload.summary.openAnomalyCount} open)
                    </p>
                  </div>
                </div>
              </div>
            )}

            {previewPage === 2 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">Stage</th>
                      <th className="py-2 pr-3">Department</th>
                      <th className="py-2 pr-3 text-right">Total (kg)</th>
                      <th className="py-2 pr-3 text-right">Scope 1</th>
                      <th className="py-2 pr-3 text-right">Scope 2</th>
                      <th className="py-2 pr-3 text-right">Output</th>
                      <th className="py-2 text-right">kg / Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payload.stages.map((s) => (
                      <tr key={s.stageName}>
                        <td className="py-2 pr-3 font-semibold">{s.stageName}</td>
                        <td className="py-2 pr-3">{s.departmentName}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{s.totalCo2eKg.toFixed(1)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{s.scope1Kg.toFixed(1)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{s.scope2Kg.toFixed(1)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">
                          {s.productionUnits} {s.productionUnitLabel}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{s.intensityPerUnit.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {previewPage === 3 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">Source</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Scope</th>
                      <th className="py-2 pr-3">Activity</th>
                      <th className="py-2 pr-3">Factor</th>
                      <th className="py-2 text-right">CO2e (kg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {payload.sources.map((s, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-3 font-medium">
                          {s.sourceType}: {s.sourceReference}
                        </td>
                        <td className="py-2 pr-3 font-mono">{s.date}</td>
                        <td className="py-2 pr-3">{s.energyCategory}</td>
                        <td className="py-2 pr-3">{s.scope}</td>
                        <td className="py-2 pr-3 font-mono tabular-nums">
                          {s.activityQuantity} {s.activityUnit}
                        </td>
                        <td className="py-2 pr-3 text-[11px]">
                          {s.factorValue} ({s.factorVersion})
                        </td>
                        <td className="py-2 text-right font-mono font-semibold tabular-nums">{s.co2eKg.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {previewPage === 4 && (
              <div className="space-y-2">
                {payload.anomalies.length === 0 ? (
                  <p className="text-slate-500">No anomalies recorded in this report window.</p>
                ) : (
                  payload.anomalies.map((a, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          [{a.severity}] {a.category} — {a.sourceLabel}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{a.explanation}</p>
                      </div>
                      <span className="font-mono shrink-0">{a.status}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {previewPage === 5 && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 font-mono text-[11px] space-y-1">
                  <p>Formula: Emissions (kg CO2e) = Normalized Activity × Versioned Emission Factor</p>
                  <p>Conversions: 1 MWh = 1,000 kWh | 1 kL = 1,000 L | 1 ft³ NG = 0.028317 m³ | 1 kg LPG = 1.852 L</p>
                  <p>Audit Rule: Verified records cannot be deleted; corrections append reversal + replacement hashes.</p>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                  {payload.ledgerEntries.map((l) => (
                    <div key={l.sequence} className="py-1.5 flex items-center justify-between gap-2">
                      <span>
                        #{l.sequence} · {l.eventType} · {l.actorName}
                      </span>
                      <span className="text-slate-500">{l.eventHash.slice(0, 24)}…</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Archived Report Snapshot History */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Saved Reproducible Report Snapshots ({reportHistory.length})
            </h2>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {reportHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Download any PDF, Excel, or CSV report above to archive an immutable snapshot with its SHA-256 ledger receipt.
            </div>
          ) : (
            reportHistory.map((r) => (
              <div key={r.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{r.title}</span>
                    <span className="font-mono text-[11px] text-slate-500">({r.id})</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {r.generatedAt.slice(0, 19).replace('T', ' ')} · {r.reportScope} · {r.totalCo2eKg.toLocaleString()} kg CO2e
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleRedownloadSnapshot(r.snapshotJson, 'PDF')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                  >
                    Re-Download PDF
                  </button>
                  <button
                    onClick={() => handleRedownloadSnapshot(r.snapshotJson, 'XLSX')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                  >
                    Excel
                  </button>
                  <button
                    onClick={() => handleRedownloadSnapshot(r.snapshotJson, 'CSV')}
                    className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                  >
                    CSV
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
