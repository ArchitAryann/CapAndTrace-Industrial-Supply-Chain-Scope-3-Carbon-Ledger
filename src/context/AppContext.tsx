import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  addOrUpdateBomComponent,
  addOrUpdateEmissionFactor,
  addOrganizationAndUser,
  createBatchForProduct,
  createProductAndInitialBatch,
  deleteBomComponent,
  loadOrSeedDatabase,
  markAllNotificationsRead,
  requestEvidenceForAnomalyFlag,
  resetDatabaseToSeed,
  saveScenarioToDb,
  submitComponentActivityData,
  tamperLedgerEventForDemo,
  toggleFactorDeprecated,
  transitionSubmissionStatus,
  updateAdminThresholds,
  updateIndustryTemplate,
} from '../services/repository';
import type { ActivityLineInput } from '../services/calculationEngine';
import type {
  AdminThresholds,
  Batch,
  CapAndTraceDatabase,
  DataSourceType,
  EmissionFactor,
  EvidenceFile,
  GasBreakdown,
  IndustryTemplate,
  Organization,
  Product,
  Scenario,
  Submission,
  SubmissionStatus,
  User,
} from '../types/domain';

export type NavView =
  | 'dashboard'
  | 'products'
  | 'supplier'
  | 'review'
  | 'scenarios'
  | 'ledger'
  | 'reports'
  | 'admin'
  | 'architecture'
  | 'passport';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

interface AppContextValue {
  db: CapAndTraceDatabase | null;
  loading: boolean;
  currentUser: User | null;
  activeView: NavView;
  selectedProductId: string;
  selectedBatchId: string;
  passportToken: string | null;
  darkMode: boolean;
  toasts: ToastItem[];
  tourStep: number | null;
  setActiveView: (view: NavView) => void;
  setSelectedProductId: (id: string) => void;
  setSelectedBatchId: (id: string) => void;
  openPublicPassport: (token: string) => void;
  exitPublicPassport: () => void;
  loginAsUser: (userId: string) => void;
  logout: () => void;
  toggleDarkMode: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  startTour: () => void;
  setTourStep: (step: number | null) => void;
  handleResetDemoData: () => Promise<void>;
  actions: {
    createProductAndBatch: (input: {
      name: string;
      sku: string;
      industry: Product['industry'];
      massKg: number;
      unit: string;
      description: string;
      batchCode: string;
      quantityUnits: number;
      productionDate: string;
    }) => { product: Product; batch: Batch } | null;
    createBatch: (input: {
      productId: string;
      batchCode: string;
      quantityUnits: number;
      productionDate: string;
      cloneBomFromBatchId?: string;
    }) => Batch | null;
    saveBomComponent: (input: {
      id?: string;
      productId: string;
      batchId: string;
      parentId: string | null;
      name: string;
      materialType: string;
      quantity: number;
      unit: string;
      massKg: number;
      stage: string;
      assignedSupplierId: string | null;
      deadline: string | null;
      isManufacturerOwnStage?: boolean;
    }) => boolean;
    removeBomComponent: (componentId: string) => void;
    submitActivityData: (input: {
      batchId: string;
      componentId: string;
      dataSource: DataSourceType;
      reportingPeriodEnd: string;
      productionOutputUnits: number;
      productionOutputUnit: string;
      lineInputs: ActivityLineInput[];
      gasBreakdown?: GasBreakdown;
      evidence: EvidenceFile[];
      isDraft?: boolean;
      parentSubmissionId?: string | null;
      correctionReason?: string;
    }) => Promise<Submission | null>;
    transitionStatus: (submissionId: string, nextStatus: SubmissionStatus, comment: string) => Promise<boolean>;
    requestEvidence: (submissionId: string, flagId: string, note: string) => void;
    saveScenario: (scenario: Scenario) => void;
    publishEmissionFactor: (factor: Omit<EmissionFactor, 'id'>, deprecateOldId?: string) => void;
    toggleFactorDeprecation: (factorId: string) => void;
    saveThresholds: (thresholds: AdminThresholds) => void;
    saveTemplate: (template: IndustryTemplate) => void;
    addOrgUser: (input: {
      orgName: string;
      orgType: Organization['type'];
      region: string;
      contactEmail: string;
      userName: string;
      userEmail: string;
      userTitle: string;
    }) => void;
    markNotificationsRead: () => void;
    triggerTamperDemo: () => void;
  };
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function parsePassportTokenFromPath(): string | null {
  const path = window.location.pathname;
  const match = path.match(/^\/passport\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<CapAndTraceDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [selectedProductId, setSelectedProductId] = useState<string>('prod-ev-chassis');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('batch-ev-b01');
  const [passportToken, setPassportToken] = useState<string | null>(() => parsePassportTokenFromPath());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('capandtrace_theme');
    return saved === 'dark';
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [tourStep, setTourStep] = useState<number | null>(null);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('capandtrace_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('capandtrace_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const onPopState = () => {
      const tok = parsePassportTokenFromPath();
      setPassportToken(tok);
      if (tok) {
        setActiveView('passport');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    loadOrSeedDatabase().then((loaded) => {
      if (!active) return;
      setDb(loaded);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const openPublicPassport = useCallback((token: string) => {
    setPassportToken(token);
    setActiveView('passport');
    try {
      window.history.pushState({}, '', `/passport/${encodeURIComponent(token)}`);
    } catch {
      // ignore in sandboxed iframes if restricted
    }
  }, []);

  const exitPublicPassport = useCallback(() => {
    setPassportToken(null);
    setActiveView(currentUser?.role === 'supplier' ? 'supplier' : 'dashboard');
    try {
      window.history.pushState({}, '', '/');
    } catch {
      // ignore
    }
  }, [currentUser]);

  const loginAsUser = useCallback(
    (userId: string) => {
      if (!db) return;
      const user = db.users.find((u) => u.id === userId);
      if (!user) return;
      setCurrentUser(user);
      setPassportToken(null);
      if (window.location.pathname.startsWith('/passport/')) {
        try {
          window.history.pushState({}, '', '/');
        } catch {
          // ignore
        }
      }
      if (user.role === 'supplier') setActiveView('supplier');
      else if (user.role === 'admin') setActiveView('admin');
      else if (user.role === 'auditor') setActiveView('ledger');
      else setActiveView('dashboard');
      pushToast({
        title: `Signed in as ${user.name}`,
        message: `${user.role.charAt(0).toUpperCase() + user.role.slice(1)} workspace active`,
        type: 'info',
      });
    },
    [db, pushToast]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setPassportToken(null);
    setTourStep(null);
  }, []);

  const handleResetDemoData = useCallback(async () => {
    setLoading(true);
    const fresh = await resetDatabaseToSeed();
    setDb(fresh);
    setSelectedProductId('prod-ev-chassis');
    setSelectedBatchId('batch-ev-b01');
    setLoading(false);
    pushToast({
      title: 'Demo data reset',
      message: 'All batches, submissions, and SHA-256 ledger events restored to baseline.',
      type: 'success',
    });
  }, [pushToast]);

  const startTour = useCallback(() => {
    if (!currentUser && db) {
      const mfg = db.users.find((u) => u.role === 'manufacturer');
      if (mfg) setCurrentUser(mfg);
    }
    setTourStep(0);
    setSelectedProductId('prod-ev-chassis');
    setSelectedBatchId('batch-ev-b02');
    setActiveView('supplier');
  }, [currentUser, db]);

  const createProductAndBatchAction = useCallback(
    (input: {
      name: string;
      sku: string;
      industry: Product['industry'];
      massKg: number;
      unit: string;
      description: string;
      batchCode: string;
      quantityUnits: number;
      productionDate: string;
    }) => {
      if (!db || !currentUser) return null;
      const res = createProductAndInitialBatch(db, currentUser, input);
      setDb(res.db);
      setSelectedProductId(res.product.id);
      setSelectedBatchId(res.batch.id);
      pushToast({
        title: 'Product & batch created',
        message: `${res.product.name} (${res.batch.batchCode}) initialized with ${res.product.industry} template.`,
        type: 'success',
      });
      return { product: res.product, batch: res.batch };
    },
    [db, currentUser, pushToast]
  );

  const createBatchAction = useCallback(
    (input: {
      productId: string;
      batchCode: string;
      quantityUnits: number;
      productionDate: string;
      cloneBomFromBatchId?: string;
    }) => {
      if (!db || !currentUser) return null;
      const res = createBatchForProduct(db, currentUser, input);
      setDb(res.db);
      setSelectedBatchId(res.batch.id);
      pushToast({
        title: 'Batch created',
        message: `Batch ${res.batch.batchCode} ready with traceability token.`,
        type: 'success',
      });
      return res.batch;
    },
    [db, currentUser, pushToast]
  );

  const saveBomComponentAction = useCallback(
    (input: {
      id?: string;
      productId: string;
      batchId: string;
      parentId: string | null;
      name: string;
      materialType: string;
      quantity: number;
      unit: string;
      massKg: number;
      stage: string;
      assignedSupplierId: string | null;
      deadline: string | null;
      isManufacturerOwnStage?: boolean;
    }) => {
      if (!db || !currentUser) return false;
      const res = addOrUpdateBomComponent(db, currentUser, input);
      if (res.error) {
        pushToast({ title: 'BOM Validation Error', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({
        title: input.id ? 'Component updated' : 'Component added to BOM',
        message: `${input.name} (${input.massKg} kg)`,
        type: 'success',
      });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const removeBomComponentAction = useCallback(
    (componentId: string) => {
      if (!db || !currentUser) return;
      const next = deleteBomComponent(db, currentUser, componentId);
      setDb(next);
      pushToast({ title: 'Component removed from BOM', type: 'info' });
    },
    [db, currentUser, pushToast]
  );

  const submitActivityDataAction = useCallback(
    async (input: {
      batchId: string;
      componentId: string;
      dataSource: DataSourceType;
      reportingPeriodEnd: string;
      productionOutputUnits: number;
      productionOutputUnit: string;
      lineInputs: ActivityLineInput[];
      gasBreakdown?: GasBreakdown;
      evidence: EvidenceFile[];
      isDraft?: boolean;
      parentSubmissionId?: string | null;
      correctionReason?: string;
    }) => {
      if (!db || !currentUser) return null;
      const res = await submitComponentActivityData(db, currentUser, input);
      if (res.error) {
        pushToast({ title: 'Submission blocked', message: res.error, type: 'error' });
        return null;
      }
      setDb(res.db);
      const flagged = res.submission.anomalyResult.flagged;
      pushToast({
        title: input.isDraft
          ? 'Draft saved'
          : input.parentSubmissionId
            ? 'Correction appended to ledger'
            : 'Submission recorded',
        message: flagged
          ? `${res.submission.totalCo2eKg.toFixed(1)} kg CO2e · ${res.submission.anomalyResult.highestSeverity} anomaly detected`
          : `${res.submission.totalCo2eKg.toFixed(1)} kg CO2e · Hash-chained to ledger`,
        type: flagged ? 'warning' : 'success',
      });
      return res.submission;
    },
    [db, currentUser, pushToast]
  );

  const transitionStatusAction = useCallback(
    async (submissionId: string, nextStatus: SubmissionStatus, comment: string) => {
      if (!db || !currentUser) return false;
      const res = await transitionSubmissionStatus(db, currentUser, {
        submissionId,
        nextStatus,
        comment,
      });
      if (res.error) {
        pushToast({ title: 'Workflow constraint', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({
        title: `Status updated to ${nextStatus}`,
        message: 'Event recorded in immutable ledger.',
        type: nextStatus === 'Rejected' ? 'warning' : 'success',
      });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const requestEvidenceAction = useCallback(
    (submissionId: string, flagId: string, note: string) => {
      if (!db || !currentUser) return;
      const next = requestEvidenceForAnomalyFlag(db, currentUser, submissionId, flagId, note);
      setDb(next);
      pushToast({
        title: 'Evidence requested',
        message: 'Notification dispatched to supplier.',
        type: 'info',
      });
    },
    [db, currentUser, pushToast]
  );

  const saveScenarioAction = useCallback(
    (scenario: Scenario) => {
      if (!db || !currentUser) return;
      const next = saveScenarioToDb(db, currentUser, scenario);
      setDb(next);
      pushToast({
        title: 'Scenario saved',
        message: `${scenario.name} (-${scenario.reductionPct.toFixed(1)}% CO2e)`,
        type: 'success',
      });
    },
    [db, currentUser, pushToast]
  );

  const publishEmissionFactorAction = useCallback(
    (factor: Omit<EmissionFactor, 'id'>, deprecateOldId?: string) => {
      if (!db || !currentUser) return;
      const next = addOrUpdateEmissionFactor(db, currentUser, factor, deprecateOldId);
      setDb(next);
      pushToast({
        title: 'Emission factor published',
        message: `${factor.name} ${factor.version} active.`,
        type: 'success',
      });
    },
    [db, currentUser, pushToast]
  );

  const toggleFactorDeprecationAction = useCallback(
    (factorId: string) => {
      if (!db || !currentUser) return;
      const next = toggleFactorDeprecated(db, currentUser, factorId);
      setDb(next);
      pushToast({ title: 'Emission factor status updated', type: 'info' });
    },
    [db, currentUser, pushToast]
  );

  const saveThresholdsAction = useCallback(
    (thresholds: AdminThresholds) => {
      if (!db || !currentUser) return;
      const next = updateAdminThresholds(db, currentUser, thresholds);
      setDb(next);
      pushToast({ title: 'Validation & anomaly thresholds saved', type: 'success' });
    },
    [db, currentUser, pushToast]
  );

  const saveTemplateAction = useCallback(
    (template: IndustryTemplate) => {
      if (!db || !currentUser) return;
      const next = updateIndustryTemplate(db, currentUser, template);
      setDb(next);
      pushToast({
        title: 'Industry template updated',
        message: `${template.industry} (${template.version}) saved.`,
        type: 'success',
      });
    },
    [db, currentUser, pushToast]
  );

  const addOrgUserAction = useCallback(
    (input: {
      orgName: string;
      orgType: Organization['type'];
      region: string;
      contactEmail: string;
      userName: string;
      userEmail: string;
      userTitle: string;
    }) => {
      if (!db || !currentUser) return;
      const next = addOrganizationAndUser(db, currentUser, input);
      setDb(next);
      pushToast({
        title: 'Organization & user onboarded',
        message: `${input.orgName} added as ${input.orgType}.`,
        type: 'success',
      });
    },
    [db, currentUser, pushToast]
  );

  const markNotificationsReadAction = useCallback(() => {
    if (!db || !currentUser) return;
    setDb(markAllNotificationsRead(db, currentUser));
  }, [db, currentUser]);

  const triggerTamperDemoAction = useCallback(() => {
    if (!db || !currentUser) return;
    const res = tamperLedgerEventForDemo(db, currentUser, 1);
    setDb(res.db);
    pushToast({
      title: 'Tamper simulation applied',
      message: `Modified payload of event ${res.tamperedEventId} directly in localStorage. Switch to Auditor -> Ledger Explorer and click "Verify Integrity".`,
      type: 'warning',
    });
  }, [db, currentUser, pushToast]);

  return (
    <AppContext.Provider
      value={{
        db,
        loading,
        currentUser,
        activeView,
        selectedProductId,
        selectedBatchId,
        passportToken,
        darkMode,
        toasts,
        tourStep,
        setActiveView,
        setSelectedProductId,
        setSelectedBatchId,
        openPublicPassport,
        exitPublicPassport,
        loginAsUser,
        logout,
        toggleDarkMode,
        pushToast,
        dismissToast,
        startTour,
        setTourStep,
        handleResetDemoData,
        actions: {
          createProductAndBatch: createProductAndBatchAction,
          createBatch: createBatchAction,
          saveBomComponent: saveBomComponentAction,
          removeBomComponent: removeBomComponentAction,
          submitActivityData: submitActivityDataAction,
          transitionStatus: transitionStatusAction,
          requestEvidence: requestEvidenceAction,
          saveScenario: saveScenarioAction,
          publishEmissionFactor: publishEmissionFactorAction,
          toggleFactorDeprecation: toggleFactorDeprecationAction,
          saveThresholds: saveThresholdsAction,
          saveTemplate: saveTemplateAction,
          addOrgUser: addOrgUserAction,
          markNotificationsRead: markNotificationsReadAction,
          triggerTamperDemo: triggerTamperDemoAction,
        },
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
