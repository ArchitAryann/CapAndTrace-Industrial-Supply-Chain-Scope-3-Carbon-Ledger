import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Factory,
  FileDown,
  FileSpreadsheet,
  FileUp,
  GitBranch,
  Layers,
  Link2,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { useApp, type NavView } from '../context/AppContext';
import { getVisibleBatchesForUser, getVisibleNotificationsForUser } from '../services/repository';
import type { Role } from '../types/domain';

interface NavItem {
  id: NavView;
  label: string;
  icon: React.ReactNode;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'business-home',
    label: 'Business Hub',
    icon: <Building2 className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'dashboard',
    label: 'Carbon Emissions',
    icon: <BarChart3 className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'factory-overview',
    label: 'Factory Overview',
    icon: <Factory className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'bill-upload',
    label: 'Upload Bills & Calc',
    icon: <FileUp className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'sensor-monitoring',
    label: 'Sensor Monitoring',
    icon: <Activity className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'production-analysis',
    label: 'Production Analysis',
    icon: <Layers className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'factory-anomalies',
    label: 'Factory Anomalies',
    icon: <AlertOctagon className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'factory-reports',
    label: 'Emission Reports',
    icon: <FileDown className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'supply-chain-ledger',
    label: 'Supply Chain Ledger',
    icon: <Boxes className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'products',
    label: 'Products & BOM',
    icon: <Layers className="w-4 h-4" />,
    roles: ['manufacturer'],
  },
  {
    id: 'supplier',
    label: 'Supplier Portal',
    icon: <Truck className="w-4 h-4" />,
    roles: ['supplier', 'manufacturer'],
  },
  {
    id: 'review',
    label: 'Review & Anomalies',
    icon: <ClipboardCheck className="w-4 h-4" />,
    roles: ['manufacturer', 'auditor'],
  },
  {
    id: 'scenarios',
    label: 'What-If Scenarios',
    icon: <GitBranch className="w-4 h-4" />,
    roles: ['manufacturer'],
  },
  {
    id: 'ledger',
    label: 'Ledger Explorer',
    icon: <Link2 className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
  {
    id: 'reports',
    label: 'Reports & Passport',
    icon: <FileSpreadsheet className="w-4 h-4" />,
    roles: ['manufacturer', 'auditor'],
  },
  {
    id: 'admin',
    label: 'Admin Console',
    icon: <Sliders className="w-4 h-4" />,
    roles: ['admin'],
  },
  {
    id: 'architecture',
    label: 'About / Architecture',
    icon: <BookOpen className="w-4 h-4" />,
    roles: ['manufacturer', 'supplier', 'auditor', 'admin'],
  },
];

interface TourStepDef {
  title: string;
  description: string;
  targetView: NavView;
  targetBatchId?: string;
  recommendedRole?: Role;
}

const TOUR_STEPS: TourStepDef[] = [
  {
    title: '1. Submit Activity Data',
    description:
      'Switch to Supplier (SteelCore Ltd) or open the Supplier Portal to submit activity data using dynamic industry template fields with live CO2e calculation.',
    targetView: 'supplier',
    targetBatchId: 'batch-ev-b02',
    recommendedRole: 'supplier',
  },
  {
    title: '2. Abnormal-Emissions Flag',
    description:
      'Inspect the Critical anomaly on EV-2026-B02 where Tubular Steel Frame reported 1.2 kg CO2e vs the 500 kg benchmark. Click "Explain this flag" or "Request Evidence".',
    targetView: 'review',
    targetBatchId: 'batch-ev-b02',
    recommendedRole: 'manufacturer',
  },
  {
    title: '3. Correction Workflow',
    description:
      'For High-Tensile Fasteners (Needs Correction), submit a correction revision. Corrections append a new revision & ledger event while keeping history intact.',
    targetView: 'supplier',
    targetBatchId: 'batch-ev-b02',
    recommendedRole: 'supplier',
  },
  {
    title: '4. Manufacturer Approval & Lock',
    description:
      'As Manufacturer, review validation checks, data-quality score (0–100), and approve or lock verified submissions.',
    targetView: 'review',
    targetBatchId: 'batch-ev-b02',
    recommendedRole: 'manufacturer',
  },
  {
    title: '5. Recursive BOM Roll-Up',
    description:
      'Inspect EV-2026-B01 on the Overview Dashboard: Steel Frame (500) + Fasteners (20) + Paint (30) + Transport (50) + Assembly (100) = 700 kg CO2e / 350 kg = 2.00 kg CO2e/kg.',
    targetView: 'dashboard',
    targetBatchId: 'batch-ev-b01',
    recommendedRole: 'manufacturer',
  },
  {
    title: '6. SHA-256 Ledger Verification',
    description:
      'Open Ledger Explorer and click "Verify Integrity" to recompute every Web Crypto SHA-256 hash across the chain. Try Admin -> Tamper Demo to watch detection.',
    targetView: 'ledger',
    recommendedRole: 'auditor',
  },
  {
    title: '7. Public QR Product Passport',
    description:
      'Open Reports & Passport and launch the public QR passport URL (/passport/pass-ev-2026-b01) with zero confidential supplier data exposed.',
    targetView: 'reports',
    targetBatchId: 'batch-ev-b01',
    recommendedRole: 'manufacturer',
  },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    activeView,
    setActiveView,
    selectedBatchId,
    setSelectedBatchId,
    setSelectedProductId,
    loginAsUser,
    logout,
    darkMode,
    toggleDarkMode,
    handleResetDemoData,
    toasts,
    dismissToast,
    tourStep,
    setTourStep,
    startTour,
    actions,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const visibleNav = useMemo(() => {
    if (!currentUser) return [];
    return NAV_ITEMS.filter((item) => item.roles.includes(currentUser.role));
  }, [currentUser]);

  const notifications = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleNotificationsForUser(db, currentUser);
  }, [db, currentUser]);

  const visibleBatches = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleBatchesForUser(db, currentUser);
  }, [db, currentUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!db || !currentUser) return null;

  const orgName =
    db.organizations.find((o) => o.id === currentUser.organizationId)?.name ?? '';

  const currentTourDef = tourStep !== null ? TOUR_STEPS[tourStep] : null;

  const handleJumpTourStep = (idx: number) => {
    const step = TOUR_STEPS[idx];
    if (!step) {
      setTourStep(null);
      return;
    }
    setTourStep(idx);
    if (step.recommendedRole && currentUser.role !== step.recommendedRole) {
      const targetUser = db.users.find((u) => u.role === step.recommendedRole);
      if (targetUser) loginAsUser(targetUser.id);
    }
    if (step.targetBatchId) {
      setSelectedBatchId(step.targetBatchId);
      const b = db.batches.find((item) => item.id === step.targetBatchId);
      if (b) setSelectedProductId(b.productId);
    }
    setActiveView(step.targetView);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            CapAndTrace
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            Scope 3 Carbon Ledger
          </p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {visibleNav.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 dark:text-white truncate">
              {currentUser.name}
            </p>
            <p className="text-slate-500 dark:text-slate-400 truncate">
              {orgName} · {currentUser.role}
            </p>
          </div>
          <button
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Account / Exit</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 dark:text-white">CapAndTrace</span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                    activeView === item.id
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={logout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                  Active Batch:
                </span>
                <select
                  aria-label="Select active product batch"
                  value={selectedBatchId}
                  onChange={(e) => {
                    const bId = e.target.value;
                    setSelectedBatchId(bId);
                    const batch = visibleBatches.find((b) => b.id === bId);
                    if (batch) setSelectedProductId(batch.productId);
                  }}
                  className="text-xs sm:text-sm font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[230px] truncate"
                >
                  {visibleBatches.map((b) => {
                    const prod = db.products.find((p) => p.id === b.productId);
                    return (
                      <option key={b.id} value={b.id}>
                        {b.batchCode} · {prod?.name}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Role Switcher */}
              <div className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 hidden sm:block" />
                <select
                  aria-label="Demo role switcher"
                  value={currentUser.id}
                  onChange={(e) => loginAsUser(e.target.value)}
                  className="text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[190px] truncate"
                >
                  {db.users.map((u) => {
                    const o = db.organizations.find((org) => org.id === u.organizationId);
                    return (
                      <option key={u.id} value={u.id}>
                        {u.role.toUpperCase()}: {o?.name ?? u.name}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Guided Tour Button */}
              <button
                onClick={startTour}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Guided Tour</span>
              </button>

              {/* Notifications Bell */}
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[18px] text-[10px] font-bold rounded-full bg-rose-600 text-white text-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        Notifications ({notifications.length})
                      </span>
                      <button
                        onClick={() => actions.markNotificationsRead()}
                        className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No notifications for this role.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              if (n.linkView) setActiveView(n.linkView as NavView);
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                              !n.read ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {n.title}
                              </span>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {new Date(n.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {n.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Dark Mode Toggle */}
              <button
                onClick={toggleDarkMode}
                aria-label="Toggle dark mode"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Reset Demo Data */}
              <button
                onClick={handleResetDemoData}
                title="Reset demo data to initial seed"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset Demo</span>
              </button>
            </div>
          </div>
        </header>

        {/* Guided Tour Banner */}
        {currentTourDef && tourStep !== null && (
          <div className="no-print bg-emerald-950 text-white px-4 sm:px-6 py-3 border-b border-emerald-800">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-emerald-300 font-medium mb-0.5">
                  <span>
                    Guided Demo Tour · Step {tourStep + 1} of {TOUR_STEPS.length}
                  </span>
                </div>
                <p className="text-sm font-semibold">{currentTourDef.title}</p>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  {currentTourDef.description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {tourStep > 0 && (
                  <button
                    onClick={() => handleJumpTourStep(tourStep - 1)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-100 transition-colors"
                  >
                    Previous
                  </button>
                )}
                {tourStep < TOUR_STEPS.length - 1 ? (
                  <button
                    onClick={() => handleJumpTourStep(tourStep + 1)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    onClick={() => setTourStep(null)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                  >
                    Finish Tour
                  </button>
                )}
                <button
                  onClick={() => setTourStep(null)}
                  className="p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900"
                  aria-label="Close guided tour"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Toast Stack */}
      <div
        className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg flex items-start gap-3"
          >
            <div className="mt-0.5 shrink-0">
              {t.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              )}
              {t.type === 'error' && (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              )}
              {t.type === 'warning' && (
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              {t.type === 'info' && (
                <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</p>
              {t.message && (
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{t.message}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
