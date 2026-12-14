import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Leaf,
  Package,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getVisibleFactoryAnomaliesForUser,
  getVisibleFactoryCalculationsForUser,
  getVisibleIncomingDeliveriesForUser,
  getVisibleInventoryForUser,
  getVisibleLedgerEventsForUser,
  getVisibleOutgoingDeliveriesForUser,
  getVisibleProcurementsForUser,
  getVisibleProductsForUser,
  getVisibleSubmissionsForUser,
} from '../services/repository';
import { computeBusinessCarbonAnalytics } from '../services/rollupEngine';

export const BusinessDashboardSelectionPage: React.FC = () => {
  const { db, currentUser, navigateTo } = useApp();

  const analytics = useMemo(() => {
    if (!db || !currentUser) return null;
    const orgName =
      db.organizations.find((o) => o.id === currentUser.organizationId)?.name ?? 'CapAndTrace Business';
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

  const operationalSummary = useMemo(() => {
    if (!db || !currentUser) {
      return {
        productsCount: 0,
        inventorySkus: 0,
        availableUnits: 0,
        suppliersCount: 0,
        procurementsCount: 0,
        incomingTotal: 0,
        incomingInTransit: 0,
        incomingDelayed: 0,
        outgoingTotal: 0,
        outgoingDelivered: 0,
        factoryScope1Kg: 0,
        factoryScope2Kg: 0,
        factoryScope3Kg: 0,
        recentEvents: [] as ReturnType<typeof getVisibleLedgerEventsForUser>,
        alerts: [] as Array<{
          id: string;
          severity: 'Critical' | 'High' | 'Medium';
          title: string;
          context: string;
          actionLabel: string;
          onClick: () => void;
        }>,
      };
    }

    const products = getVisibleProductsForUser(db, currentUser);
    const inventory = getVisibleInventoryForUser(db, currentUser);
    const procurements = getVisibleProcurementsForUser(db, currentUser);
    const incoming = getVisibleIncomingDeliveriesForUser(db, currentUser);
    const outgoing = getVisibleOutgoingDeliveriesForUser(db, currentUser);
    const submissions = getVisibleSubmissionsForUser(db, currentUser);
    const factoryCalcs = getVisibleFactoryCalculationsForUser(db, currentUser).filter(
      (c) => !c.isReversal && !c.reversedCalculationId && !c.doubleCountExcluded
    );
    const factoryAnomalies = getVisibleFactoryAnomaliesForUser(db, currentUser).filter(
      (a) => a.status === 'Open' || a.status === 'Investigating'
    );
    const ledgerEvents = [...getVisibleLedgerEventsForUser(db, currentUser)]
      .sort((a, b) => b.sequence - a.sequence)
      .slice(0, 6);

    // Distinct suppliers across organization partners + procurements + incoming deliveries
    const supplierIds = new Set<string>();
    procurements.forEach((p) => supplierIds.add(p.supplierOrgId));
    incoming.forEach((d) => supplierIds.add(d.supplierOrgId));
    if (supplierIds.size === 0) {
      db.organizations
        .filter((o) => o.type === 'supplier')
        .forEach((o) => supplierIds.add(o.id));
    }

    const factoryScope1Kg = factoryCalcs
      .filter((c) => c.scope === 'Scope 1')
      .reduce((s, c) => s + c.co2eKg, 0);
    const factoryScope2Kg = factoryCalcs
      .filter((c) => c.scope === 'Scope 2')
      .reduce((s, c) => s + c.co2eKg, 0);
    const factoryScope3Kg = factoryCalcs
      .filter((c) => c.scope === 'Scope 3')
      .reduce((s, c) => s + c.co2eKg, 0);

    const pendingSubmissions = submissions.filter(
      (s) => s.status === 'Submitted' || s.status === 'Under Review' || s.status === 'Needs Correction'
    );
    const flaggedSubmissions = submissions.filter(
      (s) => s.anomalyResult.flagged && s.status !== 'Locked' && s.status !== 'Rejected'
    );
    const delayedIncoming = incoming.filter((d) => d.status === 'Delayed');

    const alerts: Array<{
      id: string;
      severity: 'Critical' | 'High' | 'Medium';
      title: string;
      context: string;
      actionLabel: string;
      onClick: () => void;
    }> = [];

    factoryAnomalies.slice(0, 3).forEach((a) => {
      alerts.push({
        id: `fa-${a.id}`,
        severity: a.severity === 'High' ? 'High' : 'Medium',
        title: `${a.category}: ${a.sourceLabel}`,
        context: `${a.percentageDeviation > 0 ? '+' : ''}${a.percentageDeviation.toFixed(1)}% variance · ${a.detectionDate}`,
        actionLabel: 'Investigate',
        onClick: () => navigateTo('factory-anomalies'),
      });
    });

    flaggedSubmissions.slice(0, 2).forEach((s) => {
      const comp = db.components.find((c) => c.id === s.componentId);
      alerts.push({
        id: `sub-${s.id}`,
        severity: s.anomalyResult.highestSeverity === 'Critical' ? 'Critical' : 'High',
        title: `Submission Flag: ${comp?.name ?? s.componentId}`,
        context: `${s.status} · ${s.totalCo2eKg.toFixed(1)} kg CO2e reported`,
        actionLabel: 'Review',
        onClick: () => navigateTo('review'),
      });
    });

    if (pendingSubmissions.length > 0) {
      alerts.push({
        id: 'pending-reviews',
        severity: 'Medium',
        title: `${pendingSubmissions.length} Pending Data Review${pendingSubmissions.length > 1 ? 's' : ''}`,
        context: 'Awaiting validation or supplier correction',
        actionLabel: 'Open Queue',
        onClick: () => navigateTo('review'),
      });
    }

    delayedIncoming.forEach((d) => {
      alerts.push({
        id: `del-${d.id}`,
        severity: 'High',
        title: `Delayed Shipment: ${d.itemName}`,
        context: `${d.supplierName} · ${d.origin} → ${d.destination}`,
        actionLabel: 'Track',
        onClick: () => navigateTo('supply-chain-ledger', 'incoming'),
      });
    });

    return {
      productsCount: Math.max(products.length, inventory.length),
      inventorySkus: inventory.length,
      availableUnits: inventory.reduce((s, item) => s + item.availableStock, 0),
      suppliersCount: supplierIds.size,
      procurementsCount: procurements.length,
      incomingTotal: incoming.length,
      incomingInTransit: incoming.filter((d) => d.status === 'In Transit').length,
      incomingDelayed: delayedIncoming.length,
      outgoingTotal: outgoing.length,
      outgoingDelivered: outgoing.filter((d) => d.status === 'Delivered').length,
      factoryScope1Kg,
      factoryScope2Kg,
      factoryScope3Kg,
      recentEvents: ledgerEvents,
      alerts: alerts.slice(0, 5),
    };
  }, [db, currentUser, navigateTo]);

  if (!db || !currentUser || !analytics) return null;

  const org = db.organizations.find((o) => o.id === currentUser.organizationId);
  const totalScope1Kg = analytics.scope1Kg + operationalSummary.factoryScope1Kg;
  const totalScope2Kg = analytics.scope2Kg + operationalSummary.factoryScope2Kg;
  const totalScope3Kg = analytics.scope3Kg + operationalSummary.factoryScope3Kg;
  const combinedTotalCo2eKg = totalScope1Kg + totalScope2Kg + totalScope3Kg;
  const safeTotal = combinedTotalCo2eKg || 1;
  const scope1Pct = (totalScope1Kg / safeTotal) * 100;
  const scope2Pct = (totalScope2Kg / safeTotal) * 100;
  const scope3Pct = (totalScope3Kg / safeTotal) * 100;

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{org?.name ?? 'CapAndTrace Business'}</span>
            {org?.registrationCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{org.registrationCode}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="capitalize">{currentUser.role}</span>
            {org?.region && (
              <>
                <span aria-hidden="true">·</span>
                <span>{org.region}</span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
            Operations &amp; Carbon Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>Carbon Emissions</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('supply-chain-ledger', 'ledger')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Boxes className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Supply Ledger</span>
          </button>
        </div>
      </div>

      {/* Compact Executive KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors col-span-2 lg:col-span-1"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Carbon Emissions</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
            {combinedTotalCo2eKg.toLocaleString('en-US', { maximumFractionDigits: 1 })}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            kg CO2e · Scope 1, 2 &amp; 3
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Scope 3 Summary</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
            {totalScope3Kg.toLocaleString('en-US', { maximumFractionDigits: 1 })}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {scope3Pct.toFixed(1)}% of footprint · Freight {analytics.transportTotalKg.toFixed(0)} kg
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('supply-chain-ledger', 'inventory')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-800 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Registered Products</span>
            <Package className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
            {operationalSummary.productsCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {operationalSummary.availableUnits.toLocaleString('en-US')} stock units
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('supply-chain-ledger', 'procurement')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-800 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">Total Suppliers</span>
            <Truck className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">
            {operationalSummary.suppliersCount}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {operationalSummary.procurementsCount} material procurements
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('supply-chain-ledger', 'incoming')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-800 transition-colors"
        >
          <p className="text-xs text-slate-500 dark:text-slate-400">Deliveries (In / Out)</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-1.5">
            {operationalSummary.incomingTotal} / {operationalSummary.outgoingTotal}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {operationalSummary.incomingInTransit} in transit · {operationalSummary.outgoingDelivered} delivered
          </p>
        </button>
      </section>

      {/* Main Overview Split: Trend Chart + Alerts & Pending Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Carbon Scope Breakdown & Historical Trend */}
        <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Carbon Emissions Performance
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scope distribution and historical footprint across reporting periods
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Full analytics →
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                <span>Scope 1: {totalScope1Kg.toFixed(1)} kg ({scope1Pct.toFixed(0)}%)</span>
                <span>Scope 2: {totalScope2Kg.toFixed(1)} kg ({scope2Pct.toFixed(0)}%)</span>
                <span>Scope 3: {totalScope3Kg.toFixed(1)} kg ({scope3Pct.toFixed(0)}%)</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div className="bg-amber-500 h-full" style={{ width: `${scope1Pct}%` }} />
                <div className="bg-sky-500 h-full" style={{ width: `${scope2Pct}%` }} />
                <div className="bg-emerald-600 h-full" style={{ width: `${scope3Pct}%` }} />
              </div>
            </div>
          </div>

          {analytics.historicalTrends.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No historical trend periods recorded yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.historicalTrends}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalKg"
                    name="Total kg CO2e"
                    stroke="#059669"
                    fill="#10b981"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="scope3Kg"
                    name="Scope 3 kg CO2e"
                    stroke="#0284c7"
                    fill="#0ea5e9"
                    fillOpacity={0.1}
                    strokeWidth={1.75}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Right 5 Cols: Alerts & Pending Reviews */}
        <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Alerts &amp; Pending Reviews
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('review')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Review queue →
              </button>
            </div>

            {operationalSummary.alerts.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  No open anomalies or overdue reviews
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  All submissions and shipments are currently within expected thresholds.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {operationalSummary.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            alert.severity === 'Critical'
                              ? 'text-rose-600 dark:text-rose-400'
                              : alert.severity === 'High'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-sky-600 dark:text-sky-400'
                          }`}
                        />
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {alert.title}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {alert.context}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={alert.onClick}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap"
                    >
                      {alert.actionLabel}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Data Quality &amp; Anomaly Assurance</span>
            </span>
            <button
              type="button"
              onClick={() => navigateTo('factory-anomalies')}
              className="font-medium text-slate-700 dark:text-slate-300 hover:underline"
            >
              Factory Anomalies
            </button>
          </div>
        </section>
      </div>

      {/* Recent Activities Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activities
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest verified carbon and supply chain events recorded on the SHA-256 ledger
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('ledger')}
            className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
          >
            View traceability chain →
          </button>
        </div>

        {operationalSummary.recentEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No ledger events recorded for this organization yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-2.5 px-4 font-medium">Seq</th>
                  <th className="py-2.5 px-4 font-medium">Event</th>
                  <th className="py-2.5 px-4 font-medium">Actor</th>
                  <th className="py-2.5 px-4 font-medium">Timestamp</th>
                  <th className="py-2.5 px-4 font-medium text-right">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {operationalSummary.recentEvents.map((evt) => (
                  <tr
                    key={evt.eventId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                      #{evt.sequence}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {evt.eventType}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {evt.actorName}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(evt.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                      {evt.eventHash.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
