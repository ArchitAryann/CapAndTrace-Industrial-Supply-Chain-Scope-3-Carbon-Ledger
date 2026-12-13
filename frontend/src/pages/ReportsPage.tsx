import React, { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { verifyLedgerIntegrity } from '../services/ledgerService';
import { getVisibleBatchesForUser } from '../services/repository';
import {
  downloadTextFile,
  exportComponentEmissionsCsv,
  exportLedgerEventsCsv,
  exportReportJson,
} from '../services/reportService';
import { rollupBatchEmissions } from '../services/rollupEngine';
import type { LedgerVerificationResult } from '../types/domain';

export const ReportsPage: React.FC = () => {
  const { db, currentUser, selectedBatchId, openPublicPassport, pushToast } = useApp();
  const [ledgerCheck, setLedgerCheck] = useState<LedgerVerificationResult | null>(null);

  const visibleBatches = useMemo(
    () => (db && currentUser ? getVisibleBatchesForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const batch = useMemo(
    () => visibleBatches.find((b) => b.id === selectedBatchId) ?? visibleBatches[0] ?? null,
    [visibleBatches, selectedBatchId]
  );

  const product = useMemo(
    () => (db && batch ? db.products.find((p) => p.id === batch.productId) ?? null : null),
    [db, batch]
  );

  const rollup = useMemo(() => {
    if (!db || !batch || !product) return null;
    return rollupBatchEmissions(
      batch,
      product,
      db.components,
      db.bomEdges,
      db.submissions,
      db.organizations
    );
  }, [db, batch, product]);

  useEffect(() => {
    if (!db) return;
    verifyLedgerIntegrity(db.ledgerEvents).then(setLedgerCheck);
  }, [db]);

  if (!db || !batch || !product || !rollup) return null;

  const passportUrl = `${window.location.origin}/passport/${batch.traceabilityToken}`;
  const batchSubmissions = db.submissions.filter((s) => s.batchId === batch.id);
  const anomalies = batchSubmissions.flatMap((s) =>
    s.anomalyResult.flags.map((f) => ({
      subId: s.id,
      componentName: db.components.find((c) => c.id === s.componentId)?.name ?? s.componentId,
      flag: f,
    }))
  );

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadComponentsCsv = () => {
    const csv = exportComponentEmissionsCsv(rollup);
    downloadTextFile(`${batch.batchCode}_emissions.csv`, csv, 'text/csv;charset=utf-8;');
    pushToast({ title: 'Downloaded component emissions CSV', type: 'success' });
  };

  const handleDownloadLedgerCsv = () => {
    const csv = exportLedgerEventsCsv(
      db.ledgerEvents.filter((e) => e.batchId === batch.id)
    );
    downloadTextFile(`${batch.batchCode}_ledger.csv`, csv, 'text/csv;charset=utf-8;');
    pushToast({ title: 'Downloaded ledger events CSV', type: 'success' });
  };

  const handleDownloadJson = () => {
    if (!ledgerCheck) return;
    const json = exportReportJson(rollup, db.ledgerEvents, ledgerCheck);
    downloadTextFile(`${batch.batchCode}_pcf_report.json`, json, 'application/json');
    pushToast({ title: 'Downloaded JSON carbon footprint package', type: 'success' });
  };

  return (
    <div className="space-y-6">
      {/* Controls Bar (hidden when printing) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            ISO 14067 / GHG Protocol Product Carbon Footprint
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Carbon Footprint Reports & QR Passport
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadComponentsCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Components CSV</span>
          </button>
          <button
            onClick={handleDownloadLedgerCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ledger CSV</span>
          </button>
          <button
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON Package</span>
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Public QR Passport Card */}
      <section className="no-print p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="p-3 bg-white rounded-xl border border-slate-200 shrink-0">
            <QRCodeSVG value={passportUrl} size={92} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Public Product Passport QR Code
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
              External buyers and regulators can scan this QR code to view non-confidential batch intensity, verification status, and material categories without logging in.
            </p>
            <p className="text-[11px] font-mono text-slate-500 mt-1.5 break-all">
              /passport/{batch.traceabilityToken}
            </p>
          </div>
        </div>
        <button
          onClick={() => openPublicPassport(batch.traceabilityToken)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 shrink-0 self-start sm:self-center"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Open Public Passport</span>
        </button>
      </section>

      {/* Printable HTML PCF Report */}
      <article className="p-6 sm:p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        {/* Report Header */}
        <header className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              CapAndTrace Product Carbon Footprint Declaration
            </p>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {product.name} — {batch.batchCode}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Industry: {product.industry} · SKU: {product.sku} · Declared Mass: {product.massKg} kg · Production Date: {batch.productionDate}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">Generated</p>
            <p className="text-xs font-mono tabular-nums font-medium">
              {new Date().toISOString().slice(0, 10)}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>
                Ledger Integrity:{' '}
                {ledgerCheck?.isValid ? 'SHA-256 Verified' : 'Verification Alert'}
              </span>
            </div>
          </div>
        </header>

        {/* Executive Summary */}
        <section className="print-break-avoid grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Total Cradle-to-Gate</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
              {rollup.totalCo2eKg.toFixed(2)} kg CO2e
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Intensity Factor</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
              {rollup.intensityKgCo2ePerKg.toFixed(3)} kg/kg
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">BOM Completeness</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
              {rollup.completenessPct}%
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-[11px] text-slate-500">Data Quality Avg</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
              {rollup.averageDataQualityScore}/100
            </p>
          </div>
        </section>

        {/* BOM & Emissions Table */}
        <section className="print-break-avoid space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            1. Bill of Materials & Recursive Roll-Up
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Component</th>
                  <th className="py-2 px-3 font-medium">Stage</th>
                  <th className="py-2 px-3 font-medium">Supplier</th>
                  <th className="py-2 px-3 font-medium text-right">Mass (kg)</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 pl-3 font-medium text-right">Emissions (kg CO2e)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(() => {
                  const rows: React.ReactNode[] = [];
                  const walk = (nodes: typeof rollup.tree, depth: number) => {
                    for (const n of nodes) {
                      rows.push(
                        <tr key={n.component.id}>
                          <td
                            className="py-2 pr-3 font-medium"
                            style={{ paddingLeft: `${depth * 16}px` }}
                          >
                            {n.component.name}
                          </td>
                          <td className="py-2 px-3">{n.component.stage}</td>
                          <td className="py-2 px-3">{n.supplierName}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {n.component.massKg}
                          </td>
                          <td className="py-2 px-3">{n.status}</td>
                          <td className="py-2 pl-3 text-right font-mono tabular-nums font-semibold">
                            {n.totalCo2eKg.toFixed(2)}
                          </td>
                        </tr>
                      );
                      walk(n.children, depth + 1);
                    }
                  };
                  walk(rollup.tree, 0);
                  return rows;
                })()}
              </tbody>
            </table>
          </div>
        </section>

        {/* Calculation Traces */}
        <section className="print-break-avoid space-y-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            2. Reproducible Calculation Traces (Activity × Versioned Factor)
          </h3>
          <div className="space-y-1.5 text-xs">
            {batchSubmissions.flatMap((sub) =>
              sub.lines.map((line) => (
                <div
                  key={`${sub.id}-${line.id}`}
                  className="py-1.5 px-3 rounded bg-slate-50 dark:bg-slate-800/50 font-mono text-[11px] flex flex-wrap justify-between gap-2"
                >
                  <span>
                    [{db.components.find((c) => c.id === sub.componentId)?.name}] {line.calculationTrace}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Hotspots & Anomalies */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print-break-avoid">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              3. Emission Hotspots
            </h3>
            <ul className="space-y-1.5 text-xs">
              {rollup.hotspots.slice(0, 6).map((h) => (
                <li key={h.label} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1">
                  <span>{h.label}</span>
                  <span className="font-mono tabular-nums">
                    {h.co2eKg.toFixed(1)} kg ({h.pct.toFixed(1)}%)
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              4. Anomaly & Ledger Summary
            </h3>
            {anomalies.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>No open abnormal-emissions flags on this batch.</span>
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {anomalies.map((a, i) => (
                  <li key={i} className="text-amber-800 dark:text-amber-300">
                    [{a.flag.severity}] {a.componentName}: {a.flag.title}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-slate-500 pt-2">
              Ledger Integrity:{' '}
              {ledgerCheck?.isValid
                ? `Verified (${ledgerCheck.totalEvents} hash-chained events intact)`
                : `Alert (${ledgerCheck?.brokenCount ?? 0} broken event)`}
            </p>
          </section>
        </div>
      </article>
    </div>
  );
};
