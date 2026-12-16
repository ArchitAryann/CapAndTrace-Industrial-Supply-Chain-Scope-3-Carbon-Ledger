import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  addOrUpdateBomComponent,
  addOrUpdateEmissionFactor,
  addOrganizationAndUser,
  applyOrganizationProfileUpdate,
  authenticateBusinessUser,
  createBatchForProduct,
  createCustomProductionStage,
  createFactoryFacility,
  createFactoryMachine,
  createProductAndInitialBatch,
  createProductionDepartment,
  deleteBomComponent,
  getVisibleBatchesForUser,
  getVisibleProductsForUser,
  importSensorReadingsBatch,
  loadOrSeedDatabase,
  markAllNotificationsRead,
  recordFactoryProductionLog,
  recordIncomingDelivery,
  recordOutgoingDelivery,
  recordProductInventory,
  recordRawMaterialProcurement,
  registerBusinessAccount,
  requestEvidenceForAnomalyFlag,
  resetDatabaseToSeed,
  reverseAndCorrectFactoryCalculation,
  saveGeneratedFactoryReport,
  saveScenarioToDb,
  saveVerifiedUtilityBill,
  submitComponentActivityData,
  syncAuthenticatedOrgAndLogin,
  tamperLedgerEventForDemo,
  toggleFactorDeprecated,
  transitionSubmissionStatus,
  updateAdminThresholds,
  updateFactoryAnomalyStatus,
  updateIncomingDeliveryStatus,
  updateIndustryTemplate,
  updateInventoryStockOrStatus,
  updateOutgoingDeliveryStatus,
} from '../services/repository';
import {
  ASSISTANT_WELCOME_MESSAGE,
  DEFAULT_SUGGESTED_PROMPTS,
  ROUTE_KNOWLEDGE_BASE,
  getContextualSuggestionsForPage,
} from '../data/chatbotKnowledgeBase';
import {
  isRolePermittedForRoute,
  matchLocalChatbotResponse,
  normalizeChatbotQuery,
  type ResolvedDestination,
} from '../services/chatbotIntentMatcher';
import type { ActivityLineInput } from '../services/calculationEngine';
import type {
  AdminThresholds,
  AssistantChatMessage,
  AssistantDestination,
  AssistantNavigationResponse,
  Batch,
  BusinessProfileResponse,
  BusinessProfileUpdateInput,
  CapAndTraceDatabase,
  DataSourceType,
  EmissionFactor,
  EvidenceFile,
  ExtractedBillData,
  FactoryAnomalyRecord,
  FactoryAnomalyStatus,
  FactoryBillCategory,
  FactoryEmissionCalculation,
  FactoryFacility,
  FactoryMachine,
  FactoryProductionRecord,
  GasBreakdown,
  GeneratedFactoryReport,
  IncomingDelivery,
  IncomingDeliveryStatus,
  IndustryTemplate,
  InventoryStatus,
  Organization,
  OutgoingDelivery,
  OutgoingDeliveryStatus,
  Product,
  ProductInventoryRecord,
  ProductionDepartment,
  ProductionStageConfig,
  RawMaterialProcurement,
  Scenario,
  SensorType,
  Submission,
  SubmissionStatus,
  User,
  UtilityBillRecord,
} from '../types/domain';

export type SupplyModuleTab = 'inventory' | 'procurement' | 'incoming' | 'outgoing' | 'ledger';

export type NavView =
  | 'business-home'
  | 'dashboard'
  | 'factory-overview'
  | 'bill-upload'
  | 'sensor-monitoring'
  | 'production-analysis'
  | 'factory-anomalies'
  | 'factory-reports'
  | 'supply-chain-ledger'
  | 'products'
  | 'supplier'
  | 'review'
  | 'scenarios'
  | 'ledger'
  | 'reports'
  | 'business-profile'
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
  supplyLedgerTab: SupplyModuleTab;
  selectedProductId: string;
  selectedBatchId: string;
  passportToken: string | null;
  darkMode: boolean;
  toasts: ToastItem[];
  tourStep: number | null;
  setActiveView: (view: NavView) => void;
  setSupplyLedgerTab: (tab: SupplyModuleTab) => void;
  navigateTo: (view: NavView, supplyTab?: SupplyModuleTab) => void;
  setSelectedProductId: (id: string) => void;
  setSelectedBatchId: (id: string) => void;
  openPublicPassport: (token: string) => void;
  exitPublicPassport: () => void;
  loginAsUser: (userId: string) => void;
  loginWithCredentials: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerBusiness: (input: {
    businessName: string;
    businessType: Organization['type'];
    industryFocus: Product['industry'];
    region: string;
    registrationCode?: string;
    userName: string;
    email: string;
    password: string;
    title?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  toggleDarkMode: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  startTour: () => void;
  setTourStep: (step: number | null) => void;
  handleResetDemoData: () => Promise<void>;
  fetchBusinessProfile: () => Promise<{ data?: BusinessProfileResponse; error?: string }>;
  updateBusinessProfile: (
    updates: BusinessProfileUpdateInput
  ) => Promise<{ data?: BusinessProfileResponse; error?: string }>;
  assistantOpen: boolean;
  assistantMinimized: boolean;
  assistantMessages: AssistantChatMessage[];
  assistantLoading: boolean;
  setAssistantOpen: (open: boolean) => void;
  setAssistantMinimized: (minimized: boolean) => void;
  sendAssistantMessage: (message: string) => Promise<void>;
  navigateToAssistantDestination: (dest: AssistantDestination) => boolean;
  resetAssistantChat: () => void;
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
    recordInventory: (input: {
      productId?: string;
      batchId?: string;
      productCode: string;
      productName: string;
      category: Product['industry'];
      quantityProduced: number;
      availableStock: number;
      unit: string;
      productionDate: string;
      warehouseLocation: string;
      status: InventoryStatus;
    }) => Promise<ProductInventoryRecord | null>;
    updateInventoryStatus: (input: {
      inventoryId: string;
      availableStock?: number;
      status?: InventoryStatus;
    }) => Promise<boolean>;
    recordProcurement: (input: {
      productId: string;
      bomComponentId?: string;
      materialName: string;
      materialGrade: string;
      quantity: number;
      unit: string;
      supplierOrgId: string;
      supplierName: string;
      originCountry: string;
      originLocation: string;
      isImported: boolean;
      importSourceDetails: string;
      purchaseOrderRef: string;
      purchaseDate: string;
      arrivalDate: string;
      status: RawMaterialProcurement['status'];
    }) => Promise<RawMaterialProcurement | null>;
    recordIncomingDelivery: (input: {
      procurementId?: string;
      supplierOrgId: string;
      supplierName: string;
      itemName: string;
      itemCategory: IncomingDelivery['itemCategory'];
      quantityReceived: number;
      unit: string;
      origin: string;
      destination: string;
      deliveryDate: string;
      transportMode: IncomingDelivery['transportMode'];
      carrierName: string;
      trackingRef: string;
      distanceKm: number;
      status: IncomingDeliveryStatus;
    }) => Promise<IncomingDelivery | null>;
    updateIncomingStatus: (deliveryId: string, status: IncomingDeliveryStatus) => Promise<boolean>;
    recordOutgoingDelivery: (input: {
      productId: string;
      batchId?: string;
      inventoryId?: string;
      productName: string;
      quantity: number;
      unit: string;
      customerName: string;
      customerRegion: string;
      deliveryDestination: string;
      dispatchDate: string;
      transportMode: OutgoingDelivery['transportMode'];
      carrierName: string;
      trackingRef: string;
      distanceKm: number;
      status: OutgoingDeliveryStatus;
    }) => Promise<OutgoingDelivery | null>;
    updateOutgoingStatus: (deliveryId: string, status: OutgoingDeliveryStatus) => Promise<boolean>;
    createFactory: (input: {
      name: string;
      code: string;
      location: string;
      region: string;
      gridFactorId: string;
      industry: Product['industry'];
      operatingHoursPerDay: number;
    }) => FactoryFacility | null;
    createDepartment: (input: {
      factoryId: string;
      name: string;
      code: string;
      managerName: string;
    }) => ProductionDepartment | null;
    addCustomStage: (input: {
      factoryId: string;
      name: string;
      description: string;
      targetCo2ePerUnit?: number;
    }) => ProductionStageConfig | null;
    createMachine: (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      name: string;
      code: string;
      machineType: string;
      ratedPowerKw: number;
      fuelType: FactoryBillCategory;
      baselineKwhPerHour: number;
      baselineFuelPerHour: number;
    }) => FactoryMachine | null;
    saveUtilityBill: (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      productId?: string;
      billCategory: FactoryBillCategory;
      providerName: string;
      fileName: string;
      fileType: string;
      fileSizeBytes: number;
      fileSha256: string;
      extractionMethod: UtilityBillRecord['extractionMethod'];
      extractionConfidence: number;
      extractedData: ExtractedBillData;
      verifiedData: ExtractedBillData;
      overrideFactorId?: string;
      confirmDuplicate?: boolean;
      duplicateOfBillId?: string;
      duplicateWarning?: string;
    }) => Promise<{
      bill: UtilityBillRecord;
      calculation: FactoryEmissionCalculation;
      anomalies: FactoryAnomalyRecord[];
    } | null>;
    reverseCalculation: (input: {
      calculationId: string;
      correctedQuantity: number;
      correctedUnit: string;
      reason: string;
      overrideFactorId?: string;
    }) => Promise<boolean>;
    importSensorBatch: (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      sensorId?: string;
      newSensorName?: string;
      newSensorCode?: string;
      sensorType: SensorType;
      dataOrigin: 'Historical / Imported' | 'IoT Webhook';
      readings: Array<{ timestamp: string; value: number; unit: string }>;
    }) => Promise<{
      importedCount: number;
      skippedDuplicateCount: number;
      anomalies: FactoryAnomalyRecord[];
      calculation?: FactoryEmissionCalculation;
    } | null>;
    recordProductionLog: (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      productId?: string;
      recordDate: string;
      quantityProduced: number;
      unit: string;
      operatingHours: number;
      seasonalFactor: FactoryProductionRecord['seasonalFactor'];
      notes?: string;
    }) => FactoryProductionRecord | null;
    updateFactoryAnomaly: (input: {
      anomalyId: string;
      status: FactoryAnomalyStatus;
      assignedTo?: string;
      resolutionNotes?: string;
    }) => Promise<boolean>;
    saveFactoryReport: (report: GeneratedFactoryReport) => Promise<void>;
  };
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function parsePassportTokenFromPath(): string | null {
  const path = window.location.pathname;
  const match = path.match(/^\/passport\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

const VALID_NAV_VIEWS: ReadonlySet<NavView> = new Set<NavView>([
  'business-home',
  'dashboard',
  'factory-overview',
  'bill-upload',
  'sensor-monitoring',
  'production-analysis',
  'factory-anomalies',
  'factory-reports',
  'supply-chain-ledger',
  'products',
  'supplier',
  'review',
  'scenarios',
  'ledger',
  'reports',
  'business-profile',
  'admin',
  'architecture',
  'passport',
]);

const VALID_SUPPLY_TABS: ReadonlySet<SupplyModuleTab> = new Set<SupplyModuleTab>([
  'inventory',
  'procurement',
  'incoming',
  'outgoing',
  'ledger',
]);

function parseViewFromUrl(): { view: NavView | null; supplyTab: SupplyModuleTab | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const v = params.get('view') as NavView | null;
    const t = params.get('tab') as SupplyModuleTab | null;
    return {
      view: v && VALID_NAV_VIEWS.has(v) ? v : null,
      supplyTab: t && VALID_SUPPLY_TABS.has(t) ? t : null,
    };
  } catch {
    return { view: null, supplyTab: null };
  }
}

function createWelcomeMessage(role?: User['role']): AssistantChatMessage {
  const prompts = role === 'supplier'
    ? DEFAULT_SUGGESTED_PROMPTS.filter(
        (p) => !/review & validation|qr product passport|admin console/i.test(p)
      )
    : DEFAULT_SUGGESTED_PROMPTS;
  return {
    id: 'assistant-welcome',
    role: 'assistant',
    text: ASSISTANT_WELCOME_MESSAGE,
    timestamp: new Date().toISOString(),
    suggestions: prompts,
  };
}

interface ClientGeminiCacheEntry {
  expiresAt: number;
  payload: AssistantNavigationResponse;
}

const CLIENT_GEMINI_CACHE_TTL_MS = 10 * 60 * 1000;
const CLIENT_GEMINI_CACHE_MAX = 100;

const SESSION_USER_KEY = 'capandtrace_session_user_id';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<CapAndTraceDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Bearer token kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [activeView, setActiveViewState] = useState<NavView>(() => parseViewFromUrl().view ?? 'business-home');
  const [supplyLedgerTab, setSupplyLedgerTabState] = useState<SupplyModuleTab>(
    () => parseViewFromUrl().supplyTab ?? 'inventory'
  );
  const [selectedProductId, setSelectedProductId] = useState<string>('prod-ev-chassis');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('batch-ev-b01');
  const [passportToken, setPassportToken] = useState<string | null>(() => parsePassportTokenFromPath());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('capandtrace_theme');
    return saved === 'dark';
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);
  const [assistantMinimized, setAssistantMinimized] = useState<boolean>(false);
  const [assistantLoading, setAssistantLoading] = useState<boolean>(false);
  const [assistantMessages, setAssistantMessages] = useState<AssistantChatMessage[]>(() => [
    createWelcomeMessage(),
  ]);
  const pendingAssistantDestRef = useRef<ResolvedDestination | null>(null);
  const clientGeminiCacheRef = useRef<Map<string, ClientGeminiCacheEntry>>(new Map());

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

  const syncUrlHistory = useCallback((view: NavView, supplyTab?: SupplyModuleTab, replace = false) => {
    if (view === 'passport') return;
    try {
      const url = new URL(window.location.href);
      if (url.pathname.startsWith('/passport/')) {
        url.pathname = '/';
      }
      if (view === 'business-home') {
        url.searchParams.delete('view');
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('view', view);
        if (view === 'supply-chain-ledger' && supplyTab) {
          url.searchParams.set('tab', supplyTab);
        } else {
          url.searchParams.delete('tab');
        }
      }
      if (replace) {
        window.history.replaceState({ view, supplyTab }, '', url.toString());
      } else {
        window.history.pushState({ view, supplyTab }, '', url.toString());
      }
    } catch {
      // ignore in restricted environments
    }
  }, []);

  const navigateTo = useCallback(
    (view: NavView, supplyTab?: SupplyModuleTab) => {
      setPassportToken(null);
      setActiveViewState(view);
      if (supplyTab) {
        setSupplyLedgerTabState(supplyTab);
      }
      syncUrlHistory(view, supplyTab ?? (view === 'supply-chain-ledger' ? supplyLedgerTab : undefined));
    },
    [supplyLedgerTab, syncUrlHistory]
  );

  const setActiveView = useCallback(
    (view: NavView) => {
      navigateTo(view);
    },
    [navigateTo]
  );

  const setSupplyLedgerTab = useCallback(
    (tab: SupplyModuleTab) => {
      setSupplyLedgerTabState(tab);
      if (activeView === 'supply-chain-ledger') {
        syncUrlHistory('supply-chain-ledger', tab);
      }
    },
    [activeView, syncUrlHistory]
  );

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
        setActiveViewState('passport');
        return;
      }
      const parsed = parseViewFromUrl();
      setActiveViewState(parsed.view ?? 'business-home');
      if (parsed.supplyTab) {
        setSupplyLedgerTabState(parsed.supplyTab);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncSelectionForUser = useCallback((database: CapAndTraceDatabase, user: User) => {
    const prods = getVisibleProductsForUser(database, user);
    const batches = getVisibleBatchesForUser(database, user);
    if (prods.length > 0) setSelectedProductId(prods[0].id);
    else setSelectedProductId('');
    if (batches.length > 0) setSelectedBatchId(batches[0].id);
    else setSelectedBatchId('');
  }, []);

  useEffect(() => {
    let active = true;
    loadOrSeedDatabase().then(async (loaded) => {
      if (!active) return;
      let nextLoaded = loaded;
      const savedUserId = sessionStorage.getItem(SESSION_USER_KEY);
      if (savedUserId) {
        let restored = loaded.users.find((u) => u.id === savedUserId);
        if (restored) {
          // Re-establish in-memory Bearer token for seeded demo accounts on page reload
          if (restored.demoPasscodeHint) {
            try {
              const resp = await fetch('/api/auth/demo-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: restored.id }),
              });
              if (resp.ok) {
                const payload = (await resp.json()) as {
                  token: string;
                  user: User;
                  organization: Organization;
                };
                if (active && payload.token) {
                  setAuthToken(payload.token);
                  nextLoaded = syncAuthenticatedOrgAndLogin(
                    loaded,
                    restored,
                    payload.organization,
                    payload.user.lastLoginAt
                  );
                  restored = nextLoaded.users.find((u) => u.id === restored!.id) ?? restored;
                }
              }
            } catch {
              // Offline fallback preserves local session
            }
          }
          if (!active) return;
          setCurrentUser(restored);
          syncSelectionForUser(nextLoaded, restored);
          const urlView = parseViewFromUrl();
          setActiveViewState(urlView.view ?? 'business-home');
          if (urlView.supplyTab) {
            setSupplyLedgerTabState(urlView.supplyTab);
          }
        }
      }
      setDb(nextLoaded);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [syncSelectionForUser]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const openPublicPassport = useCallback((token: string) => {
    setPassportToken(token);
    setActiveViewState('passport');
    try {
      window.history.pushState({}, '', `/passport/${encodeURIComponent(token)}`);
    } catch {
      // ignore in sandboxed iframes if restricted
    }
  }, []);

  const exitPublicPassport = useCallback(() => {
    setPassportToken(null);
    const nextView = currentUser ? 'business-home' : 'dashboard';
    setActiveViewState(nextView);
    syncUrlHistory(nextView);
  }, [currentUser, syncUrlHistory]);

  const establishSession = useCallback(
    (database: CapAndTraceDatabase, user: User) => {
      setCurrentUser(user);
      sessionStorage.setItem(SESSION_USER_KEY, user.id);
      setPassportToken(null);
      pendingAssistantDestRef.current = null;
      setAssistantMessages([createWelcomeMessage(user.role)]);
      setAssistantMinimized(false);
      syncSelectionForUser(database, user);
      setActiveViewState('business-home');
      syncUrlHistory('business-home', undefined, true);
      const orgName = database.organizations.find((o) => o.id === user.organizationId)?.name ?? user.name;
      pushToast({
        title: `Signed in · ${orgName}`,
        message: `Welcome ${user.name}.`,
        type: 'info',
      });
    },
    [pushToast, syncSelectionForUser, syncUrlHistory]
  );

  const loginAsUser = useCallback(
    async (userId: string) => {
      if (!db) return;
      const user = db.users.find((u) => u.id === userId);
      if (!user) return;
      let nextDb = db;
      let targetUser = user;
      try {
        const resp = await fetch('/api/auth/demo-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: user.id }),
        });
        if (resp.ok) {
          const payload = (await resp.json()) as {
            token: string;
            user: User;
            organization: Organization;
          };
          setAuthToken(payload.token);
          nextDb = syncAuthenticatedOrgAndLogin(
            db,
            user,
            payload.organization,
            payload.user.lastLoginAt
          );
          setDb(nextDb);
          targetUser = nextDb.users.find((u) => u.id === user.id) ?? user;
        }
      } catch {
        setAuthToken(null);
      }
      establishSession(nextDb, targetUser);
    },
    [db, establishSession]
  );

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      if (!db) return { ok: false, error: 'Database still initializing.' };
      try {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const payload = (await resp.json()) as {
          token?: string;
          user?: User;
          organization?: Organization;
          error?: string;
        };
        if (resp.ok && payload.token && payload.user) {
          setAuthToken(payload.token);
          const localMatch = db.users.find(
            (u) => u.email.toLowerCase() === payload.user!.email.toLowerCase()
          );
          const mergedUser: User = localMatch
            ? { ...localMatch, lastLoginAt: payload.user.lastLoginAt }
            : payload.user;
          const nextDb = syncAuthenticatedOrgAndLogin(
            db,
            mergedUser,
            payload.organization,
            payload.user.lastLoginAt
          );
          setDb(nextDb);
          establishSession(nextDb, mergedUser);
          return { ok: true };
        }
        // If account only exists in browser localStorage (e.g., created offline), fall back cleanly
        if (resp.status === 401) {
          const localRes = await authenticateBusinessUser(db, email, password);
          if (localRes.error || !localRes.user) {
            return { ok: false, error: payload.error || localRes.error || 'Authentication failed.' };
          }
          establishSession(db, localRes.user);
          return { ok: true };
        }
        return { ok: false, error: payload.error || 'Authentication failed.' };
      } catch {
        const res = await authenticateBusinessUser(db, email, password);
        if (res.error || !res.user) {
          return { ok: false, error: res.error || 'Authentication failed.' };
        }
        establishSession(db, res.user);
        return { ok: true };
      }
    },
    [db, establishSession]
  );

  const registerBusiness = useCallback(
    async (input: {
      businessName: string;
      businessType: Organization['type'];
      industryFocus: Product['industry'];
      region: string;
      registrationCode?: string;
      userName: string;
      email: string;
      password: string;
      title?: string;
    }) => {
      if (!db) return { ok: false, error: 'Database still initializing.' };
      let serverOrgId: string | undefined;
      let serverUserId: string | undefined;
      let issuedToken: string | null = null;

      try {
        const resp = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const payload = (await resp.json()) as {
          token?: string;
          user?: User;
          organization?: Organization;
          error?: string;
        };
        if (!resp.ok) {
          return { ok: false, error: payload.error || 'Registration failed.' };
        }
        issuedToken = payload.token ?? null;
        serverOrgId = payload.organization?.id;
        serverUserId = payload.user?.id;
      } catch {
        // Offline fallback continues with local registration
      }

      const res = await registerBusinessAccount(db, {
        ...input,
        orgId: serverOrgId,
        userId: serverUserId,
      });
      if (res.error || !res.user) {
        return { ok: false, error: res.error || 'Registration failed.' };
      }
      if (issuedToken) {
        setAuthToken(issuedToken);
      }
      setDb(res.db);
      establishSession(res.db, res.user);
      return { ok: true };
    },
    [db, establishSession]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setAuthToken(null);
    sessionStorage.removeItem(SESSION_USER_KEY);
    setPassportToken(null);
    setTourStep(null);
    pendingAssistantDestRef.current = null;
    clientGeminiCacheRef.current.clear();
    setAssistantOpen(false);
    setAssistantMinimized(false);
    setAssistantMessages([createWelcomeMessage()]);
    setActiveViewState('business-home');
    syncUrlHistory('business-home', undefined, true);
  }, [syncUrlHistory]);

  const handleResetDemoData = useCallback(async () => {
    setLoading(true);
    try {
      await fetch('/api/auth/reset-demo', { method: 'POST' });
    } catch {
      // ignore if offline
    }
    const fresh = await resetDatabaseToSeed();
    setDb(fresh);
    if (currentUser) {
      const refreshedUser = fresh.users.find((u) => u.id === currentUser.id) ?? null;
      setCurrentUser(refreshedUser);
      if (refreshedUser) {
        syncSelectionForUser(fresh, refreshedUser);
        if (refreshedUser.demoPasscodeHint) {
          try {
            const resp = await fetch('/api/auth/demo-session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: refreshedUser.id }),
            });
            if (resp.ok) {
              const payload = (await resp.json()) as { token?: string };
              if (payload.token) setAuthToken(payload.token);
            }
          } catch {
            // ignore
          }
        } else {
          setAuthToken(null);
        }
      } else {
        setAuthToken(null);
        sessionStorage.removeItem(SESSION_USER_KEY);
      }
    } else {
      setSelectedProductId('prod-ev-chassis');
      setSelectedBatchId('batch-ev-b01');
    }
    setLoading(false);
    pushToast({
      title: 'Demo data reset',
      message: 'All batches, submissions, supply chain records, and SHA-256 ledger events restored.',
      type: 'success',
    });
  }, [currentUser, pushToast, syncSelectionForUser]);

  const fetchBusinessProfile = useCallback(async () => {
    if (!currentUser) {
      return { error: 'Not signed in.' };
    }
    if (!authToken) {
      return {
        error:
          'Active server session token unavailable. Please sign in with your business credentials to sync profile data.',
      };
    }
    try {
      const resp = await fetch('/api/business/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const payload = (await resp.json()) as BusinessProfileResponse & { error?: string };
      if (!resp.ok) {
        return { error: payload.error || 'Failed to load business profile.' };
      }
      if (db && payload.organization) {
        const nextDb = syncAuthenticatedOrgAndLogin(
          db,
          currentUser,
          payload.organization,
          payload.account?.lastLoginAt ?? undefined
        );
        setDb(nextDb);
      }
      return { data: payload };
    } catch {
      return { error: 'Network error while retrieving business profile.' };
    }
  }, [authToken, currentUser, db]);

  const updateBusinessProfile = useCallback(
    async (updates: BusinessProfileUpdateInput) => {
      if (!currentUser || !db) {
        return { error: 'Not signed in.' };
      }
      if (!authToken) {
        return {
          error:
            'Your session requires credential verification before saving profile changes. Please sign out and sign back in.',
        };
      }
      try {
        const resp = await fetch('/api/business/profile', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(updates),
        });
        const payload = (await resp.json()) as BusinessProfileResponse & { error?: string };
        if (!resp.ok) {
          return { error: payload.error || 'Failed to update business profile.' };
        }
        const nextDb = applyOrganizationProfileUpdate(db, currentUser, payload.organization);
        setDb(nextDb);
        pushToast({
          title: 'Business profile updated',
          message: `${payload.organization.name} details saved successfully.`,
          type: 'success',
        });
        return { data: payload };
      } catch {
        return { error: 'Network error while saving business profile.' };
      }
    },
    [authToken, currentUser, db, pushToast]
  );

  const resetAssistantChat = useCallback(() => {
    pendingAssistantDestRef.current = null;
    setAssistantMessages([createWelcomeMessage(currentUser?.role)]);
  }, [currentUser?.role]);

  const navigateToAssistantDestination = useCallback(
    (dest: AssistantDestination): boolean => {
      if (!currentUser) return false;
      const targetView = dest.view as NavView;
      const targetTab = dest.supplyTab;

      const isValidView = VALID_NAV_VIEWS.has(targetView);
      const isValidTab = !targetTab || VALID_SUPPLY_TABS.has(targetTab);
      if (!isValidView || !isValidTab) return false;

      const routeEntry = Object.values(ROUTE_KNOWLEDGE_BASE).find(
        (entry) => entry.view === targetView && (entry.supplyTab ?? undefined) === (targetTab ?? undefined)
      );
      if (!routeEntry) return false;

      const perm = isRolePermittedForRoute(routeEntry, currentUser.role);
      if (!perm.permitted) {
        pushToast({
          title: 'Access restricted',
          message: perm.reason || 'Your current role does not have access to that section.',
          type: 'warning',
        });
        return false;
      }

      navigateTo(targetView, targetTab);
      pendingAssistantDestRef.current = null;
      return true;
    },
    [currentUser, navigateTo, pushToast]
  );

  const sendAssistantMessage = useCallback(
    async (rawInput: string) => {
      const trimmed = rawInput.trim();
      if (!trimmed || !currentUser || assistantLoading) return;

      const userMsg: AssistantChatMessage = {
        id: `usr-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: trimmed,
        timestamp: new Date().toISOString(),
      };

      const historySnapshot = assistantMessages
        .filter((m) => !m.isError && m.id !== 'assistant-welcome')
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      setAssistantMessages((prev) => [...prev, userMsg]);

      // Level 1 & Level 2: Run local knowledge base & rule-based navigation matching first.
      // Works instantaneously with zero Gemini API calls and full offline support.
      const localMatch = matchLocalChatbotResponse({
        message: trimmed,
        currentView: activeView,
        currentSupplyTab: activeView === 'supply-chain-ledger' ? supplyLedgerTab : undefined,
        userRole: currentUser.role,
        userName: currentUser.name,
        pendingDestination: pendingAssistantDestRef.current,
      });

      if (localMatch.matched) {
        let navigatedDestination: AssistantDestination | null = null;
        if (localMatch.shouldNavigate && localMatch.destination) {
          const moved = navigateToAssistantDestination(localMatch.destination);
          if (moved) {
            navigatedDestination = localMatch.destination;
          }
        }
        pendingAssistantDestRef.current = localMatch.pendingDestination;

        setAssistantMessages((prev) => [
          ...prev,
          {
            id: `ast-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: localMatch.reply,
            timestamp: new Date().toISOString(),
            navigatedTo: navigatedDestination,
            breadcrumbDestination: localMatch.breadcrumbDestination,
            suggestions: localMatch.followUpSuggestions,
            source: localMatch.source,
          },
        ]);
        return;
      }

      // Check client-side cache for repeated standalone Gemini fallback queries
      const canCache = historySnapshot.length === 0 && !pendingAssistantDestRef.current;
      const cacheKey = canCache
        ? `${currentUser.role}|${activeView}|${activeView === 'supply-chain-ledger' ? supplyLedgerTab : ''}|${normalizeChatbotQuery(trimmed)}`
        : '';

      if (canCache) {
        const cached = clientGeminiCacheRef.current.get(cacheKey);
        if (cached && Date.now() <= cached.expiresAt) {
          const payload = cached.payload;
          let navigatedDestination: AssistantDestination | null = null;
          if (payload.shouldNavigate && payload.destination) {
            const moved = navigateToAssistantDestination(payload.destination);
            if (moved) navigatedDestination = payload.destination;
          }
          setAssistantMessages((prev) => [
            ...prev,
            {
              id: `ast-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role: 'assistant',
              text: payload.reply,
              timestamp: new Date().toISOString(),
              navigatedTo: navigatedDestination,
              breadcrumbDestination: payload.breadcrumbDestination ?? null,
              suggestions: payload.followUpSuggestions,
              source: payload.source ?? 'gemini',
            },
          ]);
          return;
        }
        if (cached) clientGeminiCacheRef.current.delete(cacheKey);
      }

      // Level 3: Escalate unmatched question to Gemini AI via authenticated backend endpoint
      setAssistantLoading(true);
      const fallbackPrompts = getContextualSuggestionsForPage(
        activeView,
        supplyLedgerTab,
        currentUser.role
      ).slice(0, 3);

      let activeToken = authToken;
      if (!activeToken && currentUser.demoPasscodeHint) {
        try {
          const demoResp = await fetch('/api/auth/demo-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id }),
          });
          if (demoResp.ok) {
            const demoPayload = (await demoResp.json()) as { token?: string };
            if (demoPayload.token) {
              activeToken = demoPayload.token;
              setAuthToken(demoPayload.token);
            }
          }
        } catch {
          // Handled cleanly below
        }
      }

      if (!activeToken) {
        setAssistantMessages((prev) => [
          ...prev,
          {
            id: `ast-err-${Date.now()}`,
            role: 'assistant',
            text: "That question isn't in the offline built-in guide, and an active server session is required to query Gemini AI. Please sign in with your business credentials — in the meantime, all built-in navigation commands and FAQs continue working below.",
            timestamp: new Date().toISOString(),
            suggestions: fallbackPrompts,
            isError: true,
          },
        ]);
        setAssistantLoading(false);
        return;
      }

      try {
        const resp = await fetch('/api/ai/navigate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            message: trimmed,
            currentView: activeView,
            currentSupplyTab: activeView === 'supply-chain-ledger' ? supplyLedgerTab : undefined,
            history: historySnapshot,
            pendingDestination: pendingAssistantDestRef.current
              ? {
                  view: pendingAssistantDestRef.current.view,
                  supplyTab: pendingAssistantDestRef.current.supplyTab,
                }
              : null,
          }),
        });

        const payload = (await resp.json()) as AssistantNavigationResponse & {
          error?: string;
          fallbackSuggestions?: string[];
        };
        if (!resp.ok) {
          setAssistantMessages((prev) => [
            ...prev,
            {
              id: `ast-err-${Date.now()}`,
              role: 'assistant',
              text:
                payload.error ||
                'Unable to reach Gemini AI right now. You can continue navigating with built-in commands and FAQs below.',
              timestamp: new Date().toISOString(),
              suggestions:
                payload.fallbackSuggestions && payload.fallbackSuggestions.length > 0
                  ? payload.fallbackSuggestions
                  : fallbackPrompts,
              isError: true,
            },
          ]);
          setAssistantLoading(false);
          return;
        }

        if (canCache) {
          const cache = clientGeminiCacheRef.current;
          if (cache.size >= CLIENT_GEMINI_CACHE_MAX) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(cacheKey, {
            expiresAt: Date.now() + CLIENT_GEMINI_CACHE_TTL_MS,
            payload,
          });
        }

        let navigatedDestination: AssistantDestination | null = null;
        if (payload.shouldNavigate && payload.destination) {
          const moved = navigateToAssistantDestination(payload.destination);
          if (moved) {
            navigatedDestination = payload.destination;
          }
        }

        if (payload.pendingDestination) {
          const matchedEntry = Object.values(ROUTE_KNOWLEDGE_BASE).find(
            (e) =>
              e.view === payload.pendingDestination!.view &&
              (e.supplyTab ?? undefined) === (payload.pendingDestination!.supplyTab ?? undefined)
          );
          pendingAssistantDestRef.current = matchedEntry
            ? {
                view: matchedEntry.view,
                supplyTab: matchedEntry.supplyTab,
                label: matchedEntry.pageName,
                section: matchedEntry.parentMenu,
                breadcrumb: matchedEntry.breadcrumb,
                routePath: matchedEntry.routePath,
              }
            : null;
        } else {
          pendingAssistantDestRef.current = null;
        }

        setAssistantMessages((prev) => [
          ...prev,
          {
            id: `ast-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: payload.reply,
            timestamp: new Date().toISOString(),
            navigatedTo: navigatedDestination,
            breadcrumbDestination: payload.breadcrumbDestination ?? payload.destination ?? null,
            suggestions: payload.followUpSuggestions,
            source: payload.source ?? 'gemini',
          },
        ]);
      } catch {
        setAssistantMessages((prev) => [
          ...prev,
          {
            id: `ast-err-${Date.now()}`,
            role: 'assistant',
            text: "You appear to be offline or the server couldn't be reached for Gemini AI fallback. Built-in navigation commands and FAQs still work right here.",
            timestamp: new Date().toISOString(),
            suggestions: fallbackPrompts,
            isError: true,
          },
        ]);
      } finally {
        setAssistantLoading(false);
      }
    },
    [
      activeView,
      assistantLoading,
      assistantMessages,
      authToken,
      currentUser,
      navigateToAssistantDestination,
      supplyLedgerTab,
    ]
  );

  const startTour = useCallback(() => {
    if (!currentUser && db) {
      const mfg = db.users.find((u) => u.role === 'manufacturer');
      if (mfg) setCurrentUser(mfg);
    }
    setTourStep(0);
    setSelectedProductId('prod-ev-chassis');
    setSelectedBatchId('batch-ev-b02');
    navigateTo('supplier');
  }, [currentUser, db, navigateTo]);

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

  const recordInventoryAction = useCallback(
    async (input: {
      productId?: string;
      batchId?: string;
      productCode: string;
      productName: string;
      category: Product['industry'];
      quantityProduced: number;
      availableStock: number;
      unit: string;
      productionDate: string;
      warehouseLocation: string;
      status: InventoryStatus;
    }) => {
      if (!db || !currentUser) return null;
      const res = await recordProductInventory(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: 'Product inventory recorded',
        message: `${res.record.productName} (${res.record.availableStock} ${res.record.unit}) sealed in SHA-256 ledger.`,
        type: 'success',
      });
      return res.record;
    },
    [db, currentUser, pushToast]
  );

  const updateInventoryStatusAction = useCallback(
    async (input: { inventoryId: string; availableStock?: number; status?: InventoryStatus }) => {
      if (!db || !currentUser) return false;
      const res = await updateInventoryStockOrStatus(db, currentUser, input);
      if (res.error) {
        pushToast({ title: 'Inventory error', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({
        title: 'Inventory updated',
        message: 'Stock/status change chained to ledger.',
        type: 'success',
      });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const recordProcurementAction = useCallback(
    async (input: {
      productId: string;
      bomComponentId?: string;
      materialName: string;
      materialGrade: string;
      quantity: number;
      unit: string;
      supplierOrgId: string;
      supplierName: string;
      originCountry: string;
      originLocation: string;
      isImported: boolean;
      importSourceDetails: string;
      purchaseOrderRef: string;
      purchaseDate: string;
      arrivalDate: string;
      status: RawMaterialProcurement['status'];
    }) => {
      if (!db || !currentUser) return null;
      const res = await recordRawMaterialProcurement(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: input.isImported ? 'Material import recorded' : 'Procurement recorded',
        message: `${res.procurement.materialName} (${res.procurement.originLocation}) added to supply chain ledger.`,
        type: 'success',
      });
      return res.procurement;
    },
    [db, currentUser, pushToast]
  );

  const recordIncomingDeliveryAction = useCallback(
    async (input: {
      procurementId?: string;
      supplierOrgId: string;
      supplierName: string;
      itemName: string;
      itemCategory: IncomingDelivery['itemCategory'];
      quantityReceived: number;
      unit: string;
      origin: string;
      destination: string;
      deliveryDate: string;
      transportMode: IncomingDelivery['transportMode'];
      carrierName: string;
      trackingRef: string;
      distanceKm: number;
      status: IncomingDeliveryStatus;
    }) => {
      if (!db || !currentUser) return null;
      const res = await recordIncomingDelivery(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: 'Incoming delivery logged',
        message: `${res.delivery.itemName} (${res.delivery.status}) hash-chained to ledger.`,
        type: 'success',
      });
      return res.delivery;
    },
    [db, currentUser, pushToast]
  );

  const updateIncomingStatusAction = useCallback(
    async (deliveryId: string, status: IncomingDeliveryStatus) => {
      if (!db || !currentUser) return false;
      const res = await updateIncomingDeliveryStatus(db, currentUser, deliveryId, status);
      if (res.error) {
        pushToast({ title: 'Delivery update failed', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({ title: `Incoming delivery marked ${status}`, type: 'success' });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const recordOutgoingDeliveryAction = useCallback(
    async (input: {
      productId: string;
      batchId?: string;
      inventoryId?: string;
      productName: string;
      quantity: number;
      unit: string;
      customerName: string;
      customerRegion: string;
      deliveryDestination: string;
      dispatchDate: string;
      transportMode: OutgoingDelivery['transportMode'];
      carrierName: string;
      trackingRef: string;
      distanceKm: number;
      status: OutgoingDeliveryStatus;
    }) => {
      if (!db || !currentUser) return null;
      const res = await recordOutgoingDelivery(db, currentUser, input);
      if (res.error || !res.delivery) {
        pushToast({ title: 'Dispatch blocked', message: res.error, type: 'error' });
        return null;
      }
      setDb(res.db);
      pushToast({
        title: 'Outgoing dispatch recorded',
        message: `${res.delivery.quantity} ${res.delivery.unit} → ${res.delivery.customerName} chained to ledger.`,
        type: 'success',
      });
      return res.delivery;
    },
    [db, currentUser, pushToast]
  );

  const updateOutgoingStatusAction = useCallback(
    async (deliveryId: string, status: OutgoingDeliveryStatus) => {
      if (!db || !currentUser) return false;
      const res = await updateOutgoingDeliveryStatus(db, currentUser, deliveryId, status);
      if (res.error) {
        pushToast({ title: 'Dispatch update failed', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({ title: `Outgoing delivery marked ${status}`, type: 'success' });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const createFactoryAction = useCallback(
    (input: {
      name: string;
      code: string;
      location: string;
      region: string;
      gridFactorId: string;
      industry: Product['industry'];
      operatingHoursPerDay: number;
    }) => {
      if (!db || !currentUser) return null;
      const res = createFactoryFacility(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: 'Factory facility added',
        message: `${res.factory.name} initialized with 9 standard production stages.`,
        type: 'success',
      });
      return res.factory;
    },
    [db, currentUser, pushToast]
  );

  const createDepartmentAction = useCallback(
    (input: { factoryId: string; name: string; code: string; managerName: string }) => {
      if (!db || !currentUser) return null;
      const res = createProductionDepartment(db, currentUser, input);
      setDb(res.db);
      pushToast({ title: 'Department added', message: res.department.name, type: 'success' });
      return res.department;
    },
    [db, currentUser, pushToast]
  );

  const addCustomStageAction = useCallback(
    (input: { factoryId: string; name: string; description: string; targetCo2ePerUnit?: number }) => {
      if (!db || !currentUser) return null;
      const res = createCustomProductionStage(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: 'Custom production stage added',
        message: res.stage.name,
        type: 'success',
      });
      return res.stage;
    },
    [db, currentUser, pushToast]
  );

  const createMachineAction = useCallback(
    (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      name: string;
      code: string;
      machineType: string;
      ratedPowerKw: number;
      fuelType: FactoryBillCategory;
      baselineKwhPerHour: number;
      baselineFuelPerHour: number;
    }) => {
      if (!db || !currentUser) return null;
      const res = createFactoryMachine(db, currentUser, input);
      setDb(res.db);
      pushToast({ title: 'Machine registered', message: `${res.machine.name} (${res.machine.code})`, type: 'success' });
      return res.machine;
    },
    [db, currentUser, pushToast]
  );

  const saveUtilityBillAction = useCallback(
    async (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      productId?: string;
      billCategory: FactoryBillCategory;
      providerName: string;
      fileName: string;
      fileType: string;
      fileSizeBytes: number;
      fileSha256: string;
      extractionMethod: UtilityBillRecord['extractionMethod'];
      extractionConfidence: number;
      extractedData: ExtractedBillData;
      verifiedData: ExtractedBillData;
      overrideFactorId?: string;
      confirmDuplicate?: boolean;
      duplicateOfBillId?: string;
      duplicateWarning?: string;
    }) => {
      if (!db || !currentUser) return null;
      const res = await saveVerifiedUtilityBill(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: `Bill verified · ${res.calculation.co2eKg.toFixed(1)} kg CO2e`,
        message:
          res.anomalies.length > 0
            ? `${res.calculation.scope} recorded in SHA-256 ledger · ${res.anomalies.length} anomaly flagged.`
            : `${res.calculation.scope} emission calculation chained to ledger.`,
        type: res.anomalies.length > 0 ? 'warning' : 'success',
      });
      return {
        bill: res.bill,
        calculation: res.calculation,
        anomalies: res.anomalies,
      };
    },
    [db, currentUser, pushToast]
  );

  const reverseCalculationAction = useCallback(
    async (input: {
      calculationId: string;
      correctedQuantity: number;
      correctedUnit: string;
      reason: string;
      overrideFactorId?: string;
    }) => {
      if (!db || !currentUser) return false;
      const res = await reverseAndCorrectFactoryCalculation(db, currentUser, input);
      if (res.error) {
        pushToast({ title: 'Reversal error', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({
        title: 'Calculation reversed & corrected',
        message: 'Original entry preserved; reversal + corrected entry sealed in SHA-256 ledger.',
        type: 'success',
      });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const importSensorBatchAction = useCallback(
    async (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      sensorId?: string;
      newSensorName?: string;
      newSensorCode?: string;
      sensorType: SensorType;
      dataOrigin: 'Historical / Imported' | 'IoT Webhook';
      readings: Array<{ timestamp: string; value: number; unit: string }>;
    }) => {
      if (!db || !currentUser) return null;
      const res = await importSensorReadingsBatch(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: `Imported ${res.importedCount} sensor readings`,
        message: `${res.skippedDuplicateCount} duplicates skipped · ${res.anomalies.length} anomalies detected.`,
        type: res.anomalies.length > 0 ? 'warning' : 'success',
      });
      return {
        importedCount: res.importedCount,
        skippedDuplicateCount: res.skippedDuplicateCount,
        anomalies: res.anomalies,
        calculation: res.calculation,
      };
    },
    [db, currentUser, pushToast]
  );

  const recordProductionLogAction = useCallback(
    (input: {
      factoryId: string;
      departmentId: string;
      stageId: string;
      machineId?: string;
      productId?: string;
      recordDate: string;
      quantityProduced: number;
      unit: string;
      operatingHours: number;
      seasonalFactor: FactoryProductionRecord['seasonalFactor'];
      notes?: string;
    }) => {
      if (!db || !currentUser) return null;
      const res = recordFactoryProductionLog(db, currentUser, input);
      setDb(res.db);
      pushToast({
        title: 'Production volume recorded',
        message: `${res.record.quantityProduced} ${res.record.unit} logged for intensity analysis.`,
        type: 'success',
      });
      return res.record;
    },
    [db, currentUser, pushToast]
  );

  const updateFactoryAnomalyAction = useCallback(
    async (input: {
      anomalyId: string;
      status: FactoryAnomalyStatus;
      assignedTo?: string;
      resolutionNotes?: string;
    }) => {
      if (!db || !currentUser) return false;
      const res = await updateFactoryAnomalyStatus(db, currentUser, input);
      if (res.error) {
        pushToast({ title: 'Update failed', message: res.error, type: 'error' });
        return false;
      }
      setDb(res.db);
      pushToast({
        title: `Anomaly marked ${input.status}`,
        message: 'Status transition chained to SHA-256 ledger.',
        type: 'success',
      });
      return true;
    },
    [db, currentUser, pushToast]
  );

  const saveFactoryReportAction = useCallback(
    async (report: GeneratedFactoryReport) => {
      if (!db || !currentUser) return;
      const next = await saveGeneratedFactoryReport(db, currentUser, report);
      setDb(next);
      pushToast({
        title: `Report ${report.id} archived`,
        message: `${report.format} snapshot saved & recorded on ledger.`,
        type: 'success',
      });
    },
    [db, currentUser, pushToast]
  );

  return (
    <AppContext.Provider
      value={{
        db,
        loading,
        currentUser,
        activeView,
        supplyLedgerTab,
        selectedProductId,
        selectedBatchId,
        passportToken,
        darkMode,
        toasts,
        tourStep,
        setActiveView,
        setSupplyLedgerTab,
        navigateTo,
        setSelectedProductId,
        setSelectedBatchId,
        openPublicPassport,
        exitPublicPassport,
        loginAsUser,
        loginWithCredentials,
        registerBusiness,
        logout,
        toggleDarkMode,
        pushToast,
        dismissToast,
        startTour,
        setTourStep,
        handleResetDemoData,
        fetchBusinessProfile,
        updateBusinessProfile,
        assistantOpen,
        assistantMinimized,
        assistantMessages,
        assistantLoading,
        setAssistantOpen,
        setAssistantMinimized,
        sendAssistantMessage,
        navigateToAssistantDestination,
        resetAssistantChat,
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
          recordInventory: recordInventoryAction,
          updateInventoryStatus: updateInventoryStatusAction,
          recordProcurement: recordProcurementAction,
          recordIncomingDelivery: recordIncomingDeliveryAction,
          updateIncomingStatus: updateIncomingStatusAction,
          recordOutgoingDelivery: recordOutgoingDeliveryAction,
          updateOutgoingStatus: updateOutgoingStatusAction,
          createFactory: createFactoryAction,
          createDepartment: createDepartmentAction,
          addCustomStage: addCustomStageAction,
          createMachine: createMachineAction,
          saveUtilityBill: saveUtilityBillAction,
          reverseCalculation: reverseCalculationAction,
          importSensorBatch: importSensorBatchAction,
          recordProductionLog: recordProductionLogAction,
          updateFactoryAnomaly: updateFactoryAnomalyAction,
          saveFactoryReport: saveFactoryReportAction,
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
