import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Factory,
  Info,
  Layers,
  ShieldCheck,
  TrendingDown,
  Truck,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getVisibleBatchesForUser } from '../services/repository';
import { computeBusinessCarbonAnalytics, rollupBatchEmissions } from '../services/rollupEngine';
import { BomEmissionsTree } from '../components/BomEmissionsTree';
import { CarbonSubNav } from '../components/CarbonSubNav';
import type { RollupNode } from '../types/domain';

const CHART_COLORS = ['#059669', '#0d9488', '#0284c7', '#4f46e5', '#d97706', '#64748b'];

export const DashboardPage: React.FC = () => {
  const {
    db,
    selectedBatchId,
    setSelectedBatchId,
    setSelectedProductId,
    setActiveView,
    currentUser,
  } = useApp();
  const [traceNode, setTraceNode] = useState<RollupNode | null>(null);

  const visibleBatches = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleBatchesForUser(db, currentUser);
  }, [db, currentUser]);

  const analytics = useMemo(() => {
    if (!db || !currentUser) return null;
    const orgName =
      db.organizations.find((o) => o.id === currentUser.organizationId)?.name ?? 'Business';
    return computeBusinessCarbonAnalytics({
      organizationId: currentUser.organizationId,
      organizationName: orgName,
      role: currentUser.role,
      products: db.products,
      batches: db.batches,
      components: db.components,
      bomEdges: db.bomEdges,
      submissions: db.submissions,
      organizations: db.organizations,
      emissionFactors: db.emissionFactors,
      incomingDeliveries: db.incomingDeliveries,
      outgoingDeliveries: db.outgoingDeliveries,
    });
  }, [db, currentUser]);

  const rollup = useMemo(() => {
    if (!db) return null;
    const batch =
      visibleBatches.find((b) => b.id === selectedBatchId) ??
      visibleBatches[0] ??
      db.batches[0];
    if (!batch) return null;
    const product = db.products.find((p) => p.id === batch.productId);
    if (!product) return null;
    return rollupBatchEmissions(
      batch,
      product,
      db.components,
      db.bomEdges,
      db.submissions,
      db.organizations
    );
  }, [db, visibleBatches, selectedBatchId]);

  if (!db || !currentUser || !analytics) return null;

  const org = db.organizations.find((o) => o.id === currentUser.organizationId);
  const scopeTotal =
    analytics.scope1Kg + analytics.scope2Kg + analytics.scope3Kg || 1;
  const scope1Pct = (analytics.scope1Kg / scopeTotal) * 100;
  const scope2Pct = (analytics.scope2Kg / scopeTotal) * 100;
  const scope3Pct = (analytics.scope3Kg / scopeTotal) * 100;

  return (
    <div className="space-y-6">
      {/* Business Carbon Emissions Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => setActiveView('business-home')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Business Hub</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {org?.name ?? 'Business'} · Carbon Emissions Dashboard
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Carbon Emissions Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Monitor, analyse and track Scope 1, Scope 2, Scope 3, product-wise, supplier-wise, and transportation emissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setActiveView('supply-chain-ledger')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            Supply Chain Ledger
          </button>
          {currentUser.role === 'manufacturer' && (
            <>
              <button
                onClick={() => setActiveView('products')}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                Edit BOM
              </button>
              {rollup && (
                <button
                  onClick={() => setActiveView('review')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
                >
                  <span>Review Queue ({rollup.pendingReviewsCount})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <CarbonSubNav />

      {/* Business-Wide Scope 1 / 2 / 3 & Transport KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Carbon Emissions</span>
            <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
            {analytics.totalEmissionsKg.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            kg CO2e · {analytics.productFootprints.length} products
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Scope 1 (Direct)</span>
            <Factory className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1.5">
            {analytics.scope1Kg.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {scope1Pct.toFixed(1)}% · Fuels &amp; gas
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Scope 2 (Energy)</span>
            <Zap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-1.5">
            {analytics.scope2Kg.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {scope2Pct.toFixed(1)}% · Grid electricity
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Scope 3 (Value Chain)</span>
            <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
            {analytics.scope3Kg.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {scope3Pct.toFixed(1)}% · Upstream &amp; freight
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Transportation</span>
            <Truck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-1.5">
            {analytics.transportTotalKg.toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {analytics.transportBreakdown.length} freight legs
          </p>
        </div>
      </section>

      {/* Scope Share Bar + Historical Trends + Product-Wise Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Historical Emissions Data &amp; Trends
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chronological Scope 1, Scope 2, Scope 3, and freight emissions across production &amp; delivery cycles
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
              <span className="text-amber-700 dark:text-amber-400">S1 {scope1Pct.toFixed(0)}%</span>
              <span className="text-sky-700 dark:text-sky-400">S2 {scope2Pct.toFixed(0)}%</span>
              <span className="text-emerald-700 dark:text-emerald-400">S3 {scope3Pct.toFixed(0)}%</span>
            </div>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div className="bg-amber-500 h-full" style={{ width: `${scope1Pct}%` }} title={`Scope 1: ${scope1Pct.toFixed(1)}%`} />
            <div className="bg-sky-500 h-full" style={{ width: `${scope2Pct}%` }} title={`Scope 2: ${scope2Pct.toFixed(1)}%`} />
            <div className="bg-emerald-600 h-full" style={{ width: `${scope3Pct}%` }} title={`Scope 3: ${scope3Pct.toFixed(1)}%`} />
          </div>

          {analytics.historicalTrends.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No historical trend periods recorded yet.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.historicalTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val, name) => [`${Number(val).toFixed(1)} kg CO2e`, String(name)]}
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area type="monotone" dataKey="scope3Kg" name="Scope 3" stackId="1" stroke="#059669" fill="#059669" fillOpacity={0.35} />
                  <Area type="monotone" dataKey="scope2Kg" name="Scope 2" stackId="1" stroke="#0284c7" fill="#0284c7" fillOpacity={0.35} />
                  <Area type="monotone" dataKey="scope1Kg" name="Scope 1" stackId="1" stroke="#d97706" fill="#d97706" fillOpacity={0.35} />
                  <Area type="monotone" dataKey="transportKg" name="Transport" stroke="#4f46e5" fill="none" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Product-Wise Carbon Footprint */}
        <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Product-Wise Carbon Footprint
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click a product row below to inspect its active batch BOM breakdown
            </p>
          </div>

          {analytics.productFootprints.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No product emissions recorded for this business yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.productFootprints.map((p) => ({
                      name: p.productName.length > 18 ? p.productName.slice(0, 18) + '…' : p.productName,
                      co2eKg: p.totalCo2eKg,
                    }))}
                    margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                    <Tooltip
                      formatter={(val) => [`${Number(val).toFixed(1)} kg CO2e`, 'Total Footprint']}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="co2eKg" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                {analytics.productFootprints.map((pf) => {
                  const firstBatch = visibleBatches.find((b) => b.productId === pf.productId);
                  return (
                    <button
                      key={pf.productId}
                      type="button"
                      onClick={() => {
                        setSelectedProductId(pf.productId);
                        if (firstBatch) setSelectedBatchId(firstBatch.id);
                      }}
                      className="w-full text-left py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1.5 rounded transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {pf.productName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {pf.sku} · {pf.batchCount} batch(es) · {pf.avgIntensityKgPerKg.toFixed(2)} kg/kg
                        </p>
                      </div>
                      <span className="text-xs font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        {pf.totalCo2eKg.toFixed(1)} kg
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Business-Wide Supplier Emissions & Transportation Emissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-0.5">
            Supplier-Wise Carbon Emissions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Aggregated emissions contribution across supply chain partners
          </p>
          {analytics.supplierEmissions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No supplier emissions recorded yet.</p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Partner</th>
                  <th className="py-2 px-3 font-medium text-right">Records</th>
                  <th className="py-2 px-3 font-medium text-right">Emissions</th>
                  <th className="py-2 pl-3 font-medium text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.supplierEmissions.map((s) => (
                  <tr key={s.supplierOrgId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                      {s.supplierName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {s.submissionCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      {s.totalCo2eKg.toFixed(1)} kg
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {s.pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-0.5">
            Transportation &amp; Logistics Emissions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Combined freight footprint from BOM inbound transport, incoming material deliveries, and outgoing dispatches
          </p>
          {analytics.transportBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No transportation legs recorded yet.</p>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">Leg / Reference</th>
                  <th className="py-2 px-3 font-medium">Stream</th>
                  <th className="py-2 px-3 font-medium">Mode</th>
                  <th className="py-2 pl-3 font-medium text-right">CO2e</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.transportBreakdown.slice(0, 7).map((t, idx) => (
                  <tr key={`${t.direction}-${t.source}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white max-w-[180px] truncate">
                      {t.source}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {t.direction}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {t.mode}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {t.co2eKg.toFixed(1)} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {/* Existing Active Batch Detailed Scope 3 Roll-Up Section */}
      {!rollup ? (
        <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="text-sm text-slate-500">
            No product batch selected for detailed BOM roll-up. Create a product in Products &amp; BOM to begin.
          </p>
        </div>
      ) : (
        <div className="space-y-6 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Active Batch Drilldown · {rollup.product.industry} · Batch {rollup.batch.batchCode} · Mass {rollup.product.massKg} kg
              </p>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
                {rollup.product.name} — Batch Scope 3 Breakdown
              </h2>
            </div>
          </div>

          {/* Batch KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Batch Emissions</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {rollup.totalCo2eKg.toFixed(1)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                kg CO2e / {rollup.product.unit}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Carbon Intensity</p>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {rollup.intensityKgCo2ePerKg.toFixed(3)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                kg CO2e / kg product
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">BOM Completeness</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {rollup.completenessPct}%
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {rollup.reportedNodesCount} of {rollup.assignedNodesCount} nodes
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg Data Quality</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {rollup.averageDataQualityScore}/100
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Source + Evidence
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Open Anomalies</p>
              <p
                className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                  rollup.criticalAnomaliesCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : rollup.openAnomaliesCount > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {rollup.openAnomaliesCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {rollup.criticalAnomaliesCount} critical
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Pending Reviews</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {rollup.pendingReviewsCount}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {rollup.approvedNodesCount} approved/locked
              </p>
            </div>
          </div>

          {/* Stage & Supplier Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="lg:col-span-2 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Emissions by Life-Cycle Stage
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Direct and Tier-1 upstream kg CO2e across active BOM stages
                  </p>
                </div>
              </div>
              {rollup.byStage.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  No submitted stage emissions yet.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rollup.byStage} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                      <XAxis
                        dataKey="stage"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        interval={0}
                        angle={-12}
                        textAnchor="end"
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip
                        formatter={(value) => [`${Number(value).toFixed(2)} kg CO2e`, 'Emissions']}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '8px',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="co2eKg" radius={[6, 6, 0, 0]} fill="#059669" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Batch Share by Supplier
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Contribution share across supply chain partners
              </p>
              {rollup.bySupplier.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  Awaiting supplier submissions.
                </div>
              ) : (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={rollup.bySupplier}
                          dataKey="co2eKg"
                          nameKey="supplierName"
                          innerRadius={45}
                          outerRadius={70}
                          paddingAngle={2}
                        >
                          {rollup.bySupplier.map((entry, idx) => (
                            <Cell
                              key={entry.supplierOrgId}
                              fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val) => [`${Number(val).toFixed(2)} kg CO2e`, 'Footprint']}
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: '8px',
                            color: '#f8fafc',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 mt-2">
                    {rollup.bySupplier.map((sup, idx) => (
                      <div
                        key={sup.supplierOrgId}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            {sup.supplierName}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                          {sup.pct.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* Hotspots & Supplier Scorecards */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <section className="lg:col-span-2 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Hotspot Ranking
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Top emission drivers across materials, fuels, electricity, and freight
              </p>
              <div className="space-y-3">
                {rollup.hotspots.slice(0, 6).map((h) => (
                  <div key={h.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate pr-2">
                        {h.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                        {h.co2eKg.toFixed(1)} kg ({h.pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 dark:bg-teal-500 rounded-full"
                        style={{ width: `${Math.min(100, h.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
                {rollup.hotspots.length === 0 && (
                  <p className="text-xs text-slate-500">No hotspot drivers recorded yet.</p>
                )}
              </div>
            </section>

            <section className="lg:col-span-3 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
                Batch Supplier Scorecards
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Data-quality score, anomaly frequency, and approval readiness per partner
              </p>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Supplier</th>
                    <th className="py-2 px-3 font-medium text-right">Emissions</th>
                    <th className="py-2 px-3 font-medium text-right">Quality</th>
                    <th className="py-2 px-3 font-medium text-right">Anomalies</th>
                    <th className="py-2 pl-3 font-medium text-right">Approved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rollup.bySupplier.map((s) => (
                    <tr key={s.supplierOrgId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                        {s.supplierName}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {s.co2eKg.toFixed(1)} kg
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <span
                          title="Data quality score combines source tier (35), evidence (25), recency (20), and validation pass (20)"
                          className={`inline-flex items-center gap-1 ${
                            s.avgQualityScore >= 80
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : s.avgQualityScore >= 60
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {s.avgQualityScore}/100
                          <Info className="w-3 h-3 opacity-60" />
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {s.anomalyCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="w-3 h-3" />
                            {s.anomalyCount}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />0
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {s.approvedCount}/{s.submissionCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Interactive Recursive BOM Emissions Tree */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Recursive BOM Emissions Roll-Up Tree
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sums own-stage emissions plus all child components; missing submissions appear as Pending
                  </p>
                </div>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                Total: <strong className="text-slate-900 dark:text-white">{rollup.totalCo2eKg.toFixed(2)} kg CO2e</strong> · Intensity:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {rollup.intensityKgCo2ePerKg.toFixed(3)} kg/kg
                </strong>
              </div>
            </div>
            <BomEmissionsTree nodes={rollup.tree} onInspectNode={(n) => setTraceNode(n)} />
          </section>
        </div>
      )}

      {/* Calculation Trace Drawer / Modal */}
      {traceNode && traceNode.latestSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Calculation Trace · Revision {traceNode.latestSubmission.revision}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {traceNode.component.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {traceNode.supplierName} · {traceNode.latestSubmission.dataSource} · Data Quality{' '}
                  {traceNode.latestSubmission.dataQualityScore}/100
                </p>
              </div>
              <button
                onClick={() => setTraceNode(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Line-by-Line Activity × Factor Trace
              </h4>
              {traceNode.latestSubmission.lines.map((line) => (
                <div
                  key={line.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white mb-1">
                    <span>{line.label}</span>
                    <span className="font-mono tabular-nums">{line.co2eKg.toFixed(2)} kg CO2e</span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    {line.calculationTrace}
                  </p>
                </div>
              ))}

              {traceNode.latestSubmission.gasCo2eKg > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white mb-1">
                    <span>Direct Gas / Refrigerant Leakage (GWP)</span>
                    <span className="font-mono tabular-nums">
                      {traceNode.latestSubmission.gasCo2eKg.toFixed(2)} kg CO2e
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-300">
                    {traceNode.latestSubmission.gasBreakdown?.refrigerantKg ?? 0} kg{' '}
                    {traceNode.latestSubmission.gasBreakdown?.refrigerantType ?? 'R-134a'} × GWP ={' '}
                    {traceNode.latestSubmission.gasCo2eKg.toFixed(2)} kg CO2e
                  </p>
                </div>
              )}

              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{traceNode.latestSubmission.dataQualityBreakdown.rationale}</span>
                </div>
                <span className="text-sm font-bold font-mono tabular-nums text-emerald-900 dark:text-emerald-200">
                  {traceNode.latestSubmission.totalCo2eKg.toFixed(2)} kg CO2e
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
