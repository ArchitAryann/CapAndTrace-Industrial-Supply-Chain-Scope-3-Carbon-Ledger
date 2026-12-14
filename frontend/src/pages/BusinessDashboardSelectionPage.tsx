import React, { useMemo } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  Factory,
  FileDown,
  FileUp,
  Layers,
  Leaf,
  Link2,
  LogOut,
  PackageCheck,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getVisibleIncomingDeliveriesForUser,
  getVisibleInventoryForUser,
  getVisibleLedgerEventsForUser,
  getVisibleOutgoingDeliveriesForUser,
  getVisibleProcurementsForUser,
} from '../services/repository';
import { computeBusinessCarbonAnalytics } from '../services/rollupEngine';

export const BusinessDashboardSelectionPage: React.FC = () => {
  const { db, currentUser, setActiveView, logout } = useApp();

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

  const supplyMetrics = useMemo(() => {
    if (!db || !currentUser) {
      return {
        inventoryCount: 0,
        availableUnits: 0,
        procurementCount: 0,
        incomingCount: 0,
        outgoingCount: 0,
        ledgerCount: 0,
      };
    }
    const inv = getVisibleInventoryForUser(db, currentUser);
    const proc = getVisibleProcurementsForUser(db, currentUser);
    const inc = getVisibleIncomingDeliveriesForUser(db, currentUser);
    const out = getVisibleOutgoingDeliveriesForUser(db, currentUser);
    const led = getVisibleLedgerEventsForUser(db, currentUser);

    return {
      inventoryCount: inv.length,
      availableUnits: inv.reduce((sum, item) => sum + item.availableStock, 0),
      procurementCount: proc.length,
      incomingCount: inc.length,
      outgoingCount: out.length,
      ledgerCount: led.length,
    };
  }, [db, currentUser]);

  if (!db || !currentUser || !analytics) return null;

  const org = db.organizations.find((o) => o.id === currentUser.organizationId);

  const openCarbonDashboard = () => {
    setActiveView('dashboard');
  };

  const openSupplyChainLedger = () => {
    setActiveView('supply-chain-ledger');
  };

  return (
    <div className="space-y-6">
      {/* Logged-in Business Identity Banner */}
      <section className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
              <Building2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <span>Authenticated Business Workspace</span>
                {org?.registrationCode && (
                  <>
                    <span>·</span>
                    <span className="font-mono">{org.registrationCode}</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
                {org?.name ?? 'CapAndTrace Business'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Signed in as <strong className="text-slate-800 dark:text-slate-200">{currentUser.name}</strong> ({currentUser.title}) · Role:{' '}
                <span className="capitalize">{currentUser.role}</span> · Region: {org?.region ?? 'Global'} · Industry: {org?.industryFocus ?? 'Multi-Sector'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-slate-700 dark:text-slate-300">
                Tenant-Isolated Data Scope Active
              </span>
            </div>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </section>

      {/* Selection Prompt */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Select Business Workspace
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Choose between carbon footprint intelligence or end-to-end supply chain material and delivery traceability.
          </p>
        </div>
      </div>

      {/* Two Main Interactive Option Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* OPTION 1: CARBON EMISSIONS DASHBOARD */}
        <div
          role="button"
          tabIndex={0}
          onClick={openCarbonDashboard}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openCarbonDashboard();
            }
          }}
          className="group cursor-pointer rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-200/80 dark:border-emerald-900/70 hover:border-emerald-500 dark:hover:border-emerald-500 p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex flex-col justify-between gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Leaf className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Option 1 · Sustainability Intelligence
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Carbon Emissions Dashboard
                  </h3>
                </div>
              </div>
              <svg
                viewBox="0 0 64 64"
                className="w-14 h-14 shrink-0 text-emerald-600/20 dark:text-emerald-400/20 group-hover:text-emerald-600/35 transition-colors"
                aria-hidden="true"
              >
                <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" strokeWidth="6" />
                <path
                  d="M32 6 A26 26 0 0 1 58 32"
                  fill="none"
                  stroke="#059669"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <rect x="20" y="34" width="6" height="12" rx="2" fill="#059669" />
                <rect x="29" y="26" width="6" height="20" rx="2" fill="#0d9488" />
                <rect x="38" y="20" width="6" height="26" rx="2" fill="#10b981" />
              </svg>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Monitor, analyse and track the carbon footprint of your business and its products throughout the supply chain.
            </p>

            {/* Live Scope 1/2/3 & Footprint Preview Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Carbon</p>
                <p className="text-base font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
                  {analytics.totalEmissionsKg.toFixed(1)} kg
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">CO2e tracked</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Scope 1 / 2</p>
                <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {(analytics.scope1Kg + analytics.scope2Kg).toFixed(1)} kg
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  S1 {analytics.scope1Kg.toFixed(0)} · S2 {analytics.scope2Kg.toFixed(0)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 col-span-2 sm:col-span-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Scope 3 &amp; Freight</p>
                <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {analytics.scope3Kg.toFixed(1)} kg
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Transport {analytics.transportTotalKg.toFixed(1)} kg
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span>• Product-wise carbon footprint ({analytics.productFootprints.length})</span>
              <span>• Supplier-wise emissions ({analytics.supplierEmissions.length})</span>
              <span>• Historical trends &amp; BOM roll-up</span>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                { id: 'factory-overview' as const, label: 'Factory Overview', icon: <Factory className="w-3 h-3" /> },
                { id: 'bill-upload' as const, label: 'Upload Bills', icon: <FileUp className="w-3 h-3" /> },
                { id: 'sensor-monitoring' as const, label: 'Sensors', icon: <Activity className="w-3 h-3" /> },
                { id: 'production-analysis' as const, label: 'Production', icon: <Layers className="w-3 h-3" /> },
                { id: 'factory-anomalies' as const, label: 'Anomalies', icon: <AlertOctagon className="w-3 h-3" /> },
                { id: 'factory-reports' as const, label: 'Reports', icon: <FileDown className="w-3 h-3" /> },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveView(sub.id);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
                >
                  {sub.icon}
                  <span>{sub.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <BarChart3 className="w-4 h-4" />
              <span>Scope 1, 2 &amp; 3 Analytics + BOM Tree</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 group-hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">
              <span>Open Carbon Dashboard</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
        </div>

        {/* OPTION 2: PRODUCT & SUPPLY CHAIN LEDGER */}
        <div
          role="button"
          tabIndex={0}
          onClick={openSupplyChainLedger}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openSupplyChainLedger();
            }
          }}
          className="group cursor-pointer rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-200/80 dark:border-sky-900/70 hover:border-sky-500 dark:hover:border-sky-500 p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex flex-col justify-between gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Boxes className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                    Option 2 · Material &amp; Logistics Traceability
                  </span>
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                    Product &amp; Supply Chain Ledger
                  </h3>
                </div>
              </div>
              <svg
                viewBox="0 0 64 64"
                className="w-14 h-14 shrink-0 text-sky-600/20 dark:text-sky-400/20 group-hover:text-sky-600/35 transition-colors"
                aria-hidden="true"
              >
                <rect x="8" y="14" width="16" height="14" rx="3" fill="#0284c7" />
                <rect x="40" y="14" width="16" height="14" rx="3" fill="#0ea5e9" />
                <rect x="24" y="38" width="16" height="14" rx="3" fill="#0369a1" />
                <path
                  d="M24 21 H40 M16 28 V45 H24 M48 28 V45 H40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Track every product, its raw materials, suppliers, incoming resources and outgoing deliveries through a transparent supply chain ledger.
            </p>

            {/* Live Supply Chain Modules Preview Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/60">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Inventory</p>
                <p className="text-base font-bold font-mono tabular-nums text-sky-800 dark:text-sky-300 mt-0.5">
                  {supplyMetrics.inventoryCount} SKUs
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {supplyMetrics.availableUnits} avail.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Materials</p>
                <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {supplyMetrics.procurementCount}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Procurements</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Deliveries</p>
                <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {supplyMetrics.incomingCount}/{supplyMetrics.outgoingCount}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">In / Out</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">SHA-256</p>
                <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {supplyMetrics.ledgerCount}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">Chain Events</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
              <span>A. Product Inventory</span>
              <span>·</span>
              <span>B. Raw Material Procurement</span>
              <span>·</span>
              <span>C. Incoming Deliveries</span>
              <span>·</span>
              <span>D. Outgoing Deliveries</span>
              <span>·</span>
              <span>E. Complete Supply Chain Ledger</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400">
              <Link2 className="w-4 h-4" />
              <span>5 Supply Chain Modules · SHA-256 Verified</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 group-hover:bg-sky-700 text-white text-xs font-semibold transition-colors">
              <span>Open Supply Chain Ledger</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
        </div>
      </div>

      {/* Quick Direct Links into Supply Chain & Carbon Sub-Workflows */}
      <section className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <ClipboardList className="w-4 h-4 text-slate-500" />
          <span>Quick Workspace Shortcuts:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {currentUser.role === 'manufacturer' && (
            <button
              onClick={() => setActiveView('products')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Products &amp; BOM Builder</span>
            </button>
          )}
          {(currentUser.role === 'supplier' || currentUser.role === 'manufacturer') && (
            <button
              onClick={() => setActiveView('supplier')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <Truck className="w-3.5 h-3.5 text-teal-600" />
              <span>Supplier Activity Portal</span>
            </button>
          )}
          <button
            onClick={() => setActiveView('ledger')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
          >
            <Link2 className="w-3.5 h-3.5 text-sky-600" />
            <span>SHA-256 Ledger Explorer</span>
          </button>
          {(currentUser.role === 'manufacturer' || currentUser.role === 'auditor') && (
            <button
              onClick={() => setActiveView('reports')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              <span>Reports &amp; QR Passport</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
