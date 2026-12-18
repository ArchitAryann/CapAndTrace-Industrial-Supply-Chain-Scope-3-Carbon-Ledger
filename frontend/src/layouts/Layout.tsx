import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Compass,
  FileDown,
  FileUp,
  GitBranch,
  Layers,
  Leaf,
  Link2,
  LogOut,
  Menu,
  Moon,
  Package,
  QrCode,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
  Truck,
  UserCog,
  X,
} from 'lucide-react';
import { useApp, type NavView, type SupplyModuleTab } from '../context/AppContext';
import { CapAndTraceAssistant } from '../components/CapAndTraceAssistant';
import { PageInfoButton, PageInfoPanel } from '../components/PageInfoPanel';
import { resolvePageGuideKey, type PageGuideKey } from '../data/pageInfoGuides';
import { getVisibleBatchesForUser, getVisibleNotificationsForUser } from '../services/repository';
import type { Role } from '../types/domain';

interface SubMenuItem {
  id: string;
  label: string;
  view: NavView;
  supplyTab?: SupplyModuleTab;
  matchViews?: NavView[];
  icon: React.ReactNode;
}

interface PrimarySection {
  key: 'carbon' | 'supply';
  label: string;
  icon: React.ReactNode;
  items: SubMenuItem[];
}

const PRIMARY_SECTIONS: PrimarySection[] = [
  {
    key: 'carbon',
    label: 'Carbon Emissions',
    icon: <Leaf className="w-4 h-4" />,
    items: [
      {
        id: 'carbon-overview',
        label: 'Carbon Overview',
        view: 'dashboard',
        matchViews: ['dashboard', 'factory-overview', 'production-analysis'],
        icon: <BarChart3 className="w-3.5 h-3.5" />,
      },
      {
        id: 'data-upload',
        label: 'Data Upload',
        view: 'bill-upload',
        matchViews: ['bill-upload', 'sensor-monitoring', 'supplier'],
        icon: <FileUp className="w-3.5 h-3.5" />,
      },
      {
        id: 'bom-emissions',
        label: 'BOM Emissions',
        view: 'products',
        matchViews: ['products'],
        icon: <Layers className="w-3.5 h-3.5" />,
      },
      {
        id: 'review-validation',
        label: 'Review & Validation',
        view: 'review',
        matchViews: ['review', 'factory-anomalies'],
        icon: <ClipboardCheck className="w-3.5 h-3.5" />,
      },
      {
        id: 'emission-scenarios',
        label: 'Emission Scenarios',
        view: 'scenarios',
        matchViews: ['scenarios'],
        icon: <GitBranch className="w-3.5 h-3.5" />,
      },
      {
        id: 'carbon-reports',
        label: 'Carbon Reports',
        view: 'factory-reports',
        matchViews: ['factory-reports'],
        icon: <FileDown className="w-3.5 h-3.5" />,
      },
    ],
  },
  {
    key: 'supply',
    label: 'Supply Ledger',
    icon: <Boxes className="w-4 h-4" />,
    items: [
      {
        id: 'ledger-overview',
        label: 'Ledger Overview',
        view: 'supply-chain-ledger',
        supplyTab: 'ledger',
        icon: <Link2 className="w-3.5 h-3.5" />,
      },
      {
        id: 'product-records',
        label: 'Product Records',
        view: 'supply-chain-ledger',
        supplyTab: 'inventory',
        icon: <Package className="w-3.5 h-3.5" />,
      },
      {
        id: 'supplier-records',
        label: 'Supplier Records',
        view: 'supply-chain-ledger',
        supplyTab: 'procurement',
        icon: <Truck className="w-3.5 h-3.5" />,
      },
      {
        id: 'incoming-deliveries',
        label: 'Incoming Deliveries',
        view: 'supply-chain-ledger',
        supplyTab: 'incoming',
        icon: <ArrowDownToLine className="w-3.5 h-3.5" />,
      },
      {
        id: 'outgoing-deliveries',
        label: 'Outgoing Deliveries',
        view: 'supply-chain-ledger',
        supplyTab: 'outgoing',
        icon: <ArrowUpFromLine className="w-3.5 h-3.5" />,
      },
      {
        id: 'product-traceability',
        label: 'Product Traceability',
        view: 'ledger',
        matchViews: ['ledger'],
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
      },
      {
        id: 'qr-passport',
        label: 'QR Product Passport',
        view: 'reports',
        matchViews: ['reports'],
        icon: <QrCode className="w-3.5 h-3.5" />,
      },
    ],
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
      'Switch to Supplier (SteelCore Ltd) or open Data Upload to submit activity data using dynamic industry template fields with live CO2e calculation.',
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
      'Inspect EV-2026-B01 on Carbon Overview: Steel Frame (500) + Fasteners (20) + Paint (30) + Transport (50) + Assembly (100) = 700 kg CO2e / 350 kg = 2.00 kg CO2e/kg.',
    targetView: 'dashboard',
    targetBatchId: 'batch-ev-b01',
    recommendedRole: 'manufacturer',
  },
  {
    title: '6. SHA-256 Ledger Verification',
    description:
      'Open Product Traceability and click "Verify Integrity" to recompute every Web Crypto SHA-256 hash across the chain.',
    targetView: 'ledger',
    recommendedRole: 'auditor',
  },
  {
    title: '7. Public QR Product Passport',
    description:
      'Open QR Product Passport and launch the public QR passport URL (/passport/pass-ev-2026-b01) with zero confidential supplier data exposed.',
    targetView: 'reports',
    targetBatchId: 'batch-ev-b01',
    recommendedRole: 'manufacturer',
  },
];

function getBreadcrumbMeta(
  activeView: NavView,
  supplyLedgerTab: SupplyModuleTab
): { section: string | null; page: string } {
  switch (activeView) {
    case 'business-home':
      return { section: null, page: 'Dashboard Home' };
    case 'dashboard':
      return { section: 'Carbon Emissions', page: 'Carbon Overview' };
    case 'factory-overview':
      return { section: 'Carbon Emissions', page: 'Factory Overview' };
    case 'production-analysis':
      return { section: 'Carbon Emissions', page: 'Production Analysis' };
    case 'bill-upload':
      return { section: 'Carbon Emissions', page: 'Data Upload · Bills & Invoices' };
    case 'sensor-monitoring':
      return { section: 'Carbon Emissions', page: 'Data Upload · Sensor & IoT' };
    case 'supplier':
      return { section: 'Carbon Emissions', page: 'Data Upload · Supplier Portal' };
    case 'products':
      return { section: 'Carbon Emissions', page: 'BOM Emissions' };
    case 'review':
      return { section: 'Carbon Emissions', page: 'Review & Validation' };
    case 'factory-anomalies':
      return { section: 'Carbon Emissions', page: 'Review & Validation · Anomalies' };
    case 'scenarios':
      return { section: 'Carbon Emissions', page: 'Emission Scenarios' };
    case 'factory-reports':
      return { section: 'Carbon Emissions', page: 'Carbon Reports' };
    case 'supply-chain-ledger': {
      const tabNames: Record<SupplyModuleTab, string> = {
        ledger: 'Ledger Overview',
        inventory: 'Product Records',
        procurement: 'Supplier Records',
        incoming: 'Incoming Deliveries',
        outgoing: 'Outgoing Deliveries',
      };
      return { section: 'Supply Ledger', page: tabNames[supplyLedgerTab] };
    }
    case 'ledger':
      return { section: 'Supply Ledger', page: 'Product Traceability' };
    case 'reports':
      return { section: 'Supply Ledger', page: 'QR Product Passport' };
    case 'business-profile':
      return { section: 'Account', page: 'Business Profile' };
    case 'admin':
      return { section: 'Settings', page: 'Admin Console' };
    case 'architecture':
      return { section: 'Settings', page: 'System Architecture' };
    default:
      return { section: null, page: 'Dashboard Home' };
  }
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    activeView,
    supplyLedgerTab,
    navigateTo,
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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);
  const [infoOverrideKey, setInfoOverrideKey] = useState<PageGuideKey | null>(null);

  const [openSections, setOpenSections] = useState<Record<'carbon' | 'supply', boolean>>(() => {
    const isSupply =
      activeView === 'supply-chain-ledger' || activeView === 'ledger' || activeView === 'reports';
    return {
      carbon: !isSupply,
      supply: isSupply,
    };
  });

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Ensure the primary section containing the active view is expanded when navigating
  useEffect(() => {
    const isSupply =
      activeView === 'supply-chain-ledger' || activeView === 'ledger' || activeView === 'reports';
    const isCarbon =
      activeView === 'dashboard' ||
      activeView === 'factory-overview' ||
      activeView === 'production-analysis' ||
      activeView === 'bill-upload' ||
      activeView === 'sensor-monitoring' ||
      activeView === 'supplier' ||
      activeView === 'products' ||
      activeView === 'review' ||
      activeView === 'factory-anomalies' ||
      activeView === 'scenarios' ||
      activeView === 'factory-reports';

    if (isSupply) {
      setOpenSections((prev) => (prev.supply ? prev : { ...prev, supply: true }));
    } else if (isCarbon) {
      setOpenSections((prev) => (prev.carbon ? prev : { ...prev, carbon: true }));
    }
  }, [activeView]);

  // Keep contextual page guide aligned when the user navigates to another view or tab
  useEffect(() => {
    setInfoOverrideKey(null);
  }, [activeView, supplyLedgerTab]);

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const initials = currentUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const breadcrumb = getBreadcrumbMeta(activeView, supplyLedgerTab);
  const currentTourDef = tourStep !== null ? TOUR_STEPS[tourStep] : null;
  const activeGuideKey =
    infoOverrideKey ?? resolvePageGuideKey(activeView, supplyLedgerTab, currentUser.role);

  const handleTogglePageInfo = () => {
    setNotifOpen(false);
    setProfileMenuOpen(false);
    if (infoPanelOpen && infoOverrideKey === null) {
      setInfoPanelOpen(false);
    } else {
      setInfoOverrideKey(null);
      setInfoPanelOpen(true);
    }
  };

  const isSubItemActive = (item: SubMenuItem): boolean => {
    if (item.view === 'supply-chain-ledger') {
      return activeView === 'supply-chain-ledger' && supplyLedgerTab === item.supplyTab;
    }
    if (item.matchViews) {
      return item.matchViews.includes(activeView);
    }
    return activeView === item.view;
  };

  const isSectionActive = (section: PrimarySection): boolean =>
    section.items.some((item) => isSubItemActive(item));

  const toggleSection = (key: 'carbon' | 'supply') => {
    setOpenSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSelectSubItem = (item: SubMenuItem) => {
    navigateTo(item.view, item.supplyTab);
    setMobileMenuOpen(false);
  };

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
    navigateTo(step.targetView);
  };

  const renderSidebarNavigation = () => (
    <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Primary Navigation">
      {PRIMARY_SECTIONS.map((section) => {
        const isOpen = openSections[section.key];
        const hasActiveChild = isSectionActive(section);
        const accentText =
          section.key === 'carbon'
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-sky-700 dark:text-sky-400';

        return (
          <div key={section.key} className="space-y-1">
            <button
              type="button"
              onClick={() => toggleSection(section.key)}
              aria-expanded={isOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                hasActiveChild
                  ? 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-900 dark:text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={`shrink-0 ${hasActiveChild ? accentText : 'text-slate-500 dark:text-slate-400'}`}>
                  {section.icon}
                </span>
                <span className="truncate">{section.label}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${
                  isOpen ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
                isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <div className="ml-4 pl-3 py-0.5 space-y-0.5 border-l border-slate-200 dark:border-slate-800">
                  {section.items.map((item) => {
                    const active = isSubItemActive(item);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        tabIndex={isOpen ? 0 : -1}
                        onClick={() => handleSelectSubItem(item)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[13px] rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                          active
                            ? section.key === 'carbon'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 font-medium'
                        }`}
                      >
                        <span className="shrink-0 opacity-80">{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            navigateTo('business-profile');
            setMobileMenuOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            activeView === 'business-profile'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
          }`}
        >
          <Building2
            className={`w-4 h-4 shrink-0 ${
              activeView === 'business-profile'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          />
          <span className="truncate">Business Profile</span>
        </button>
      </div>
    </nav>
  );

  const renderProfileUtilityMenu = (isMobile = false) => (
    <div ref={isMobile ? undefined : profileMenuRef} className="relative p-3 border-t border-slate-200 dark:border-slate-800">
      {profileMenuOpen && (
        <div
          className="absolute bottom-full left-3 right-3 mb-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg z-50 overflow-hidden"
          role="menu"
          aria-label="Profile and Settings"
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {currentUser.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {orgName} · <span className="capitalize">{currentUser.role}</span>
              </p>
            </div>
            <PageInfoButton
              variant="compact"
              label="Open Profile & Settings guide"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => {
                setInfoOverrideKey('account-settings');
                setInfoPanelOpen(true);
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
            />
          </div>

          {/* Account / Role Switcher */}
          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
            <label
              htmlFor={isMobile ? 'mobile-role-switch' : 'desktop-role-switch'}
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Switch Workspace Account
            </label>
            <select
              id={isMobile ? 'mobile-role-switch' : 'desktop-role-switch'}
              value={currentUser.id}
              onChange={(e) => {
                loginAsUser(e.target.value);
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="w-full text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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

          <div className="p-1.5 space-y-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                navigateTo('business-profile');
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${
                activeView === 'business-profile'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Business Profile</span>
            </button>

            {currentUser.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  navigateTo('admin');
                  setProfileMenuOpen(false);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${
                  activeView === 'admin'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Admin Console</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                navigateTo('architecture');
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors text-left ${
                activeView === 'architecture'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>System Architecture</span>
            </button>

            <button
              type="button"
              onClick={() => {
                startTour();
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Guided Tour</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
            >
              <span className="flex items-center gap-2.5">
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleResetDemoData();
                setProfileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                logout();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-left font-medium"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setProfileMenuOpen((prev) => !prev)}
        aria-expanded={profileMenuOpen}
        aria-haspopup="menu"
        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center justify-center shrink-0">
            {initials || <UserCog className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {currentUser.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Profile &amp; Settings
            </p>
          </div>
        </div>
        <Settings className="w-4 h-4 text-slate-400 shrink-0" />
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Compact Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigateTo('business-home')}
            className="w-full text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
          >
            <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
              CapAndTrace
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {orgName || 'Carbon & Supply Ledger'}
            </span>
          </button>
        </div>

        {renderSidebarNavigation()}

        {renderProfileUtilityMenu(false)}
      </aside>

      {/* Mobile & Tablet Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-10 h-full">
            <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  navigateTo('business-home');
                  setMobileMenuOpen(false);
                }}
                className="text-left"
              >
                <span className="block text-base font-bold text-slate-900 dark:text-white">
                  CapAndTrace
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {orgName}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {renderSidebarNavigation()}

            {renderProfileUtilityMenu(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Header */}
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2.5">
          <div className="flex items-center justify-between gap-4">
            {/* Left Zone: Mobile Trigger + Contextual Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>

              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
                <button
                  type="button"
                  onClick={() => navigateTo('business-home')}
                  className={`font-medium transition-colors whitespace-nowrap ${
                    activeView === 'business-home'
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Home
                </button>
                {breadcrumb.section && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
                    <span className="text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
                      {breadcrumb.section}
                    </span>
                  </>
                )}
                {activeView !== 'business-home' && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {breadcrumb.page}
                    </span>
                  </>
                )}
              </nav>
            </div>

            {/* Right Zone: Active Batch Selector + Notifications + Appearance */}
            <div className="flex items-center gap-2 shrink-0">
              {visibleBatches.length > 0 && (
                <div className="hidden md:flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <select
                    aria-label="Select active product batch"
                    value={selectedBatchId}
                    onChange={(e) => {
                      const bId = e.target.value;
                      setSelectedBatchId(bId);
                      const batch = visibleBatches.find((b) => b.id === bId);
                      if (batch) setSelectedProductId(batch.productId);
                    }}
                    className="text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[200px] truncate"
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
              )}

              {/* Contextual Page Guide */}
              <PageInfoButton
                onClick={handleTogglePageInfo}
                isOpen={infoPanelOpen && infoOverrideKey === null}
              />

              {/* Notifications Bell */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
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
                        type="button"
                        onClick={() => actions.markNotificationsRead()}
                        className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No notifications for this account.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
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

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label="Toggle dark mode"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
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
                    type="button"
                    onClick={() => handleJumpTourStep(tourStep - 1)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-900 hover:bg-emerald-800 text-emerald-100 transition-colors"
                  >
                    Previous
                  </button>
                )}
                {tourStep < TOUR_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => handleJumpTourStep(tourStep + 1)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTourStep(null)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors"
                  >
                    Finish Tour
                  </button>
                )}
                <button
                  type="button"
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
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Floating AI Website Navigation Assistant */}
      <CapAndTraceAssistant />

      {/* Contextual Page Guide Side Panel */}
      <PageInfoPanel
        isOpen={infoPanelOpen}
        onClose={() => setInfoPanelOpen(false)}
        guideKey={activeGuideKey}
        userRole={currentUser.role}
      />

      {/* Toast Stack */}
      <div
        className="no-print fixed top-16 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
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
              type="button"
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
