import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Factory,
  FileText,
  Globe,
  Layers,
  Leaf,
  Lock,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { round2 } from '../services/calculationEngine';
import { computeBusinessCarbonAnalytics } from '../services/rollupEngine';
import type {
  BusinessProfileResponse,
  BusinessProfileUpdateInput,
  IndustryType,
  Organization,
} from '../types/domain';

const INDUSTRY_OPTIONS: IndustryType[] = [
  'Automotive',
  'Mining',
  'Electronics',
  'Textiles',
  'Food & Agriculture',
  'Construction',
  'Chemicals',
];

const MAX_LOGO_BYTES = 512 * 1024;

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'Not recorded';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso?: string | null): string {
  if (!iso) return 'Not recorded';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatCo2e(kg: number): string {
  return `${kg.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg CO2e`;
}

function getSafeExternalUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function getSafeLogoSrc(dataUrl?: string): string | null {
  if (!dataUrl) return null;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl.trim())) {
    return dataUrl.trim();
  }
  return null;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

function toFormState(org: Organization): BusinessProfileUpdateInput {
  return {
    name: org.name ?? '',
    contactEmail: org.contactEmail ?? '',
    contactNumber: org.contactNumber ?? '',
    website: org.website ?? '',
    industryFocus: org.industryFocus ?? 'Automotive',
    description: org.description ?? '',
    registeredAddress: org.registeredAddress ?? '',
    city: org.city ?? '',
    state: org.state ?? '',
    country: org.country ?? '',
    postalCode: org.postalCode ?? '',
    businessLocation: org.businessLocation ?? org.region ?? '',
    logoDataUrl: org.logoDataUrl ?? '',
  };
}

export const BusinessProfilePage: React.FC = () => {
  const {
    db,
    currentUser,
    navigateTo,
    fetchBusinessProfile,
    updateBusinessProfile,
    pushToast,
  } = useApp();

  const [serverProfile, setServerProfile] = useState<BusinessProfileResponse | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formState, setFormState] = useState<BusinessProfileUpdateInput>({
    name: '',
    contactEmail: '',
    contactNumber: '',
    website: '',
    industryFocus: 'Automotive',
    description: '',
    registeredAddress: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
    businessLocation: '',
    logoDataUrl: '',
  });
  const logoInputRef = useRef<HTMLInputElement>(null);

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setSyncNotice(null);
    const res = await fetchBusinessProfile();
    if (res.data) {
      setServerProfile(res.data);
      setFormState(toFormState(res.data.organization));
    } else if (res.error) {
      setSyncNotice(res.error);
    }
    setLoadingProfile(false);
  }, [fetchBusinessProfile]);

  useEffect(() => {
    setIsEditing(false);
    setFormError(null);
    void loadProfile();
  }, [currentUser?.id, loadProfile]);

  // Compute live operational & carbon metrics from the active client workspace
  // so any products, procurements, deliveries, bills, or submissions added in this
  // browser session stay synchronized with the authoritative server account metadata.
  const liveClientMetrics = useMemo(() => {
    if (!db || !currentUser) return null;
    const orgId = currentUser.organizationId;
    const org = db.organizations.find((o) => o.id === orgId);
    const isGlobalViewer = currentUser.role === 'auditor' || currentUser.role === 'admin';
    const isSupplier = currentUser.role === 'supplier';

    const products = isGlobalViewer
      ? db.products
      : isSupplier
        ? db.products.filter((p) =>
            db.components.some((c) => c.productId === p.id && c.assignedSupplierId === orgId)
          )
        : db.products.filter((p) => p.manufacturerOrgId === orgId);

    const productIds = new Set(products.map((p) => p.id));

    const procurements = isGlobalViewer
      ? db.rawMaterialProcurements
      : isSupplier
        ? db.rawMaterialProcurements.filter((p) => p.supplierOrgId === orgId || p.ownerOrgId === orgId)
        : db.rawMaterialProcurements.filter((p) => p.ownerOrgId === orgId);

    const incoming = isGlobalViewer
      ? db.incomingDeliveries
      : isSupplier
        ? db.incomingDeliveries.filter((d) => d.supplierOrgId === orgId || d.ownerOrgId === orgId)
        : db.incomingDeliveries.filter((d) => d.ownerOrgId === orgId);

    const outgoing = isGlobalViewer
      ? db.outgoingDeliveries
      : isSupplier
        ? db.outgoingDeliveries.filter((d) => d.ownerOrgId === orgId || d.customerOrgId === orgId)
        : db.outgoingDeliveries.filter((d) => d.ownerOrgId === orgId);

    const supplierIds = new Set<string>();
    procurements.forEach((p) => supplierIds.add(p.supplierOrgId));
    incoming.forEach((d) => supplierIds.add(d.supplierOrgId));
    db.components
      .filter((c) => productIds.has(c.productId) && c.assignedSupplierId && c.assignedSupplierId !== orgId)
      .forEach((c) => {
        if (c.assignedSupplierId) supplierIds.add(c.assignedSupplierId);
      });

    const analytics = computeBusinessCarbonAnalytics({
      organizationId: orgId,
      organizationName: org?.name ?? currentUser.name,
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

    const factoryCalcs = db.factoryCalculations.filter((c) => {
      if (c.isReversal || c.reversedCalculationId || c.doubleCountExcluded) return false;
      return isGlobalViewer ? true : c.ownerOrgId === orgId;
    });

    const scopedBatchIds = new Set(
      db.batches.filter((b) => productIds.has(b.productId)).map((b) => b.id)
    );
    const activeSubmissions = db.submissions.filter((s) => {
      if (s.status === 'Draft' || s.status === 'Rejected') return false;
      if (isGlobalViewer) return true;
      if (isSupplier) return s.supplierOrgId === orgId;
      return scopedBatchIds.has(s.batchId);
    });

    const fS1 = factoryCalcs.filter((c) => c.scope === 'Scope 1').reduce((s, c) => s + c.co2eKg, 0);
    const fS2 = factoryCalcs.filter((c) => c.scope === 'Scope 2').reduce((s, c) => s + c.co2eKg, 0);
    const fS3 = factoryCalcs.filter((c) => c.scope === 'Scope 3').reduce((s, c) => s + c.co2eKg, 0);

    const scope1Kg = round2(analytics.scope1Kg + fS1);
    const scope2Kg = round2(analytics.scope2Kg + fS2);
    const scope3Kg = round2(analytics.scope3Kg + fS3);
    const totalCo2eKg = round2(scope1Kg + scope2Kg + scope3Kg);
    const totalCarbonRecords = activeSubmissions.length + factoryCalcs.length;

    const datedEntries = [
      ...activeSubmissions.map((s) => ({
        date: s.updatedAt || s.submittedAt,
        label: `BOM Submission (${s.stage}) · ${s.totalCo2eKg.toFixed(1)} kg CO2e`,
      })),
      ...factoryCalcs.map((c) => ({
        date: c.createdAt || c.billingOrReadingDate,
        label: `${c.sourceType} (${c.energyCategory}) · ${c.co2eKg.toFixed(1)} kg CO2e`,
      })),
    ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

    const mostRecent = datedEntries[0] ?? null;

    return {
      operations: {
        totalProducts: products.length,
        totalRawMaterials: procurements.length,
        totalSuppliers: supplierIds.size,
        totalIncomingDeliveries: incoming.length,
        totalOutgoingDeliveries: outgoing.length,
        totalCarbonRecords,
        totalEmissionsKg: totalCo2eKg,
      },
      carbonSummary: {
        totalCo2eKg,
        scope1Kg,
        scope2Kg,
        scope3Kg,
        carbonRecordsCount: totalCarbonRecords,
        mostRecentEntryDate: mostRecent?.date ?? null,
        mostRecentEntryLabel: mostRecent?.label ?? null,
      },
    };
  }, [db, currentUser]);

  if (!db || !currentUser) return null;

  const localOrg = db.organizations.find((o) => o.id === currentUser.organizationId);
  const organization: Organization | undefined = serverProfile?.organization ?? localOrg;
  if (!organization) return null;

  const account = serverProfile?.account ?? {
    id: currentUser.id,
    name: currentUser.name,
    email: currentUser.email,
    role: currentUser.role,
    title: currentUser.title,
    organizationId: currentUser.organizationId,
    createdAt: currentUser.createdAt ?? organization.createdAt ?? '2025-03-14T09:00:00.000Z',
    lastLoginAt: currentUser.lastLoginAt ?? null,
    verificationStatus: organization.verificationStatus ?? 'Verified',
  };

  const operations = liveClientMetrics?.operations ?? serverProfile?.operations ?? {
    totalProducts: 0,
    totalRawMaterials: 0,
    totalSuppliers: 0,
    totalIncomingDeliveries: 0,
    totalOutgoingDeliveries: 0,
    totalCarbonRecords: 0,
    totalEmissionsKg: 0,
  };

  const carbonSummary = liveClientMetrics?.carbonSummary ?? serverProfile?.carbonSummary ?? {
    totalCo2eKg: 0,
    scope1Kg: 0,
    scope2Kg: 0,
    scope3Kg: 0,
    carbonRecordsCount: 0,
    mostRecentEntryDate: null,
    mostRecentEntryLabel: null,
  };

  const handleStartEdit = () => {
    setFormState(toFormState(organization));
    setFormError(null);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setFormState(toFormState(organization));
    setFormError(null);
    setIsEditing(false);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setFormError('Company logo must be a PNG, JPEG, or WebP image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setFormError('Company logo must be 512 KB or smaller.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (getSafeLogoSrc(result)) {
        setFormError(null);
        setFormState((prev) => ({ ...prev, logoDataUrl: result }));
      } else {
        setFormError('Unable to read logo image. Please choose a valid PNG, JPEG, or WebP file.');
      }
    };
    reader.readAsDataURL(file);
  };

  const validateClientForm = (): string | null => {
    if (formState.name.trim().length < 2 || formState.name.trim().length > 120) {
      return 'Business / Company Name must be between 2 and 120 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formState.contactEmail.trim())) {
      return 'Please enter a valid business email address.';
    }
    if (
      formState.contactNumber?.trim() &&
      !/^[+0-9()\-\s]{5,30}$/.test(formState.contactNumber.trim())
    ) {
      return 'Contact number may only contain digits, spaces, +, -, and parentheses (5–30 characters).';
    }
    if (formState.website?.trim() && !getSafeExternalUrl(formState.website)) {
      return 'Company website must be a valid URL starting with https:// or http://.';
    }
    if ((formState.description?.trim().length ?? 0) > 1000) {
      return 'Company description must be 1,000 characters or fewer.';
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateClientForm();
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSaving(true);
    setFormError(null);
    const res = await updateBusinessProfile({
      name: formState.name.trim(),
      contactEmail: formState.contactEmail.trim(),
      contactNumber: formState.contactNumber?.trim() ?? '',
      website: formState.website?.trim() ?? '',
      industryFocus: formState.industryFocus,
      description: formState.description?.trim() ?? '',
      registeredAddress: formState.registeredAddress?.trim() ?? '',
      city: formState.city?.trim() ?? '',
      state: formState.state?.trim() ?? '',
      country: formState.country?.trim() ?? '',
      postalCode: formState.postalCode?.trim() ?? '',
      businessLocation: formState.businessLocation?.trim() ?? '',
      logoDataUrl: formState.logoDataUrl ?? '',
    });
    setSaving(false);

    if (res.error) {
      setFormError(res.error);
      pushToast({
        title: 'Unable to update profile',
        message: res.error,
        type: 'error',
      });
      return;
    }

    if (res.data) {
      setServerProfile(res.data);
      setFormState(toFormState(res.data.organization));
    }
    setIsEditing(false);
  };

  const activeLogoSrc = getSafeLogoSrc(isEditing ? formState.logoDataUrl : organization.logoDataUrl);
  const safeWebsiteUrl = getSafeExternalUrl(organization.website);
  const accountStatus = organization.accountStatus ?? 'Active';
  const verificationStatus = account.verificationStatus ?? organization.verificationStatus ?? 'Verified';

  const statusColorClass =
    accountStatus === 'Active'
      ? 'text-emerald-700 dark:text-emerald-400'
      : accountStatus === 'Pending Verification'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-rose-700 dark:text-rose-400';

  const verificationColorClass =
    verificationStatus === 'Verified'
      ? 'text-emerald-700 dark:text-emerald-400'
      : verificationStatus === 'Pending Review'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-slate-600 dark:text-slate-400';

  const operationalCards = [
    {
      label: 'Total Products',
      value: operations.totalProducts.toString(),
      sublabel: 'Registered product lines',
      icon: <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      onClick: () => navigateTo('supply-chain-ledger', 'inventory'),
    },
    {
      label: 'Raw Materials',
      value: operations.totalRawMaterials.toString(),
      sublabel: 'Procurement & import lots',
      icon: <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      onClick: () => navigateTo('supply-chain-ledger', 'procurement'),
    },
    {
      label: 'Suppliers',
      value: operations.totalSuppliers.toString(),
      sublabel: 'Linked supply partners',
      icon: <Factory className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      onClick: () => navigateTo('supply-chain-ledger', 'procurement'),
    },
    {
      label: 'Incoming Deliveries',
      value: operations.totalIncomingDeliveries.toString(),
      sublabel: 'Inbound material shipments',
      icon: <ArrowDownToLine className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      onClick: () => navigateTo('supply-chain-ledger', 'incoming'),
    },
    {
      label: 'Outgoing Deliveries',
      value: operations.totalOutgoingDeliveries.toString(),
      sublabel: 'Dispatched product orders',
      icon: <ArrowUpFromLine className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      onClick: () => navigateTo('supply-chain-ledger', 'outgoing'),
    },
    {
      label: 'Carbon Records',
      value: operations.totalCarbonRecords.toString(),
      sublabel: 'BOM & factory entries',
      icon: <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      onClick: () => navigateTo('dashboard'),
    },
    {
      label: 'Total Emissions Recorded',
      value: `${operations.totalEmissionsKg.toLocaleString('en-US', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} kg`,
      sublabel: 'Cumulative CO2e footprint',
      icon: <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      onClick: () => navigateTo('dashboard'),
    },
  ];

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500';
  const readOnlyInputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 cursor-not-allowed';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Business Profile
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage your company information and account details.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!isEditing ? (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Profile</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
              <button
                type="submit"
                form="business-profile-edit-form"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving…' : 'Save Changes'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sync Notice (if offline or demo token unavailable) */}
      {syncNotice && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{syncNotice} Showing locally cached workspace profile.</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry sync</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton on initial fetch when no local fallback yet */}
      {loadingProfile && !serverProfile && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-52 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-3.5 w-72 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
          </div>
        </div>
      )}

      <form id="business-profile-edit-form" onSubmit={handleSave} className="space-y-6">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* Section 1: Profile Overview Card */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                {activeLogoSrc ? (
                  <img
                    src={activeLogoSrc}
                    alt={`${organization.name} logo`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-600 dark:text-slate-300">
                    <span className="text-lg font-bold tracking-tight">
                      {getInitials(organization.name) || <Building2 className="w-6 h-6" />}
                    </span>
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-1">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white truncate">
                  {isEditing ? formState.name || organization.name : organization.name}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {organization.industryFocus || 'Industrial Supply Chain'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{organization.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {organization.registrationCode || organization.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`inline-flex items-center gap-1 font-semibold ${statusColorClass}`}>
                    {accountStatus === 'Active' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>{accountStatus}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-0.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {organization.businessLocation ||
                      [organization.city, organization.state, organization.country]
                        .filter(Boolean)
                        .join(', ') ||
                      organization.region}
                  </span>
                </p>
              </div>
            </div>

            {isEditing && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 shrink-0">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{activeLogoSrc ? 'Replace Logo' : 'Upload Logo'}</span>
                </button>
                {activeLogoSrc && (
                  <button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, logoDataUrl: '' }))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  PNG, JPEG, WebP · Max 512 KB
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Section 2 & Section 3: Company Information & Registered Address */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Business Information Card */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Business Information
                </h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Registered Entity</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Business / Company Name
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                    className={inputClass}
                    placeholder="Registered legal business name"
                  />
                ) : (
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {organization.name}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Business Registration ID
                </label>
                {isEditing ? (
                  <div className="relative">
                    <input
                      type="text"
                      disabled
                      value={organization.registrationCode || organization.id}
                      className={`${readOnlyInputClass} font-mono pr-8`}
                    />
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                  </div>
                ) : (
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white">
                    {organization.registrationCode || organization.id}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Business Type / Industry
                </label>
                {isEditing ? (
                  <select
                    value={formState.industryFocus ?? 'Automotive'}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        industryFocus: e.target.value as IndustryType,
                      }))
                    }
                    className={inputClass}
                  >
                    {INDUSTRY_OPTIONS.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-sm font-medium text-slate-900 dark:text-white capitalize">
                    {organization.type} · {organization.industryFocus || 'General'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Business Email Address
                </label>
                {isEditing ? (
                  <input
                    type="email"
                    required
                    value={formState.contactEmail}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, contactEmail: e.target.value }))
                    }
                    className={inputClass}
                    placeholder="contact@company.com"
                  />
                ) : (
                  <p className="text-sm text-slate-900 dark:text-white flex items-center gap-1.5 break-all">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{organization.contactEmail}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Contact Number
                </label>
                {isEditing ? (
                  <input
                    type="tel"
                    value={formState.contactNumber ?? ''}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, contactNumber: e.target.value }))
                    }
                    className={inputClass}
                    placeholder="+1 (313) 555-0148"
                  />
                ) : (
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{organization.contactNumber || 'Not specified'}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Company Website
                </label>
                {isEditing ? (
                  <input
                    type="url"
                    value={formState.website ?? ''}
                    onChange={(e) => setFormState((prev) => ({ ...prev, website: e.target.value }))}
                    className={inputClass}
                    placeholder="https://company.example"
                  />
                ) : safeWebsiteUrl ? (
                  <a
                    href={safeWebsiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400 hover:underline break-all"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    <span>{safeWebsiteUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Not specified</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Date of Registration
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    disabled
                    value={formatDateOnly(organization.createdAt)}
                    className={readOnlyInputClass}
                  />
                ) : (
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatDateOnly(organization.createdAt)}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Account Status
                </label>
                <p className={`text-sm font-semibold flex items-center gap-1.5 ${statusColorClass}`}>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{accountStatus}</span>
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Company Description
                </label>
                {isEditing ? (
                  <textarea
                    rows={3}
                    value={formState.description ?? ''}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, description: e.target.value }))
                    }
                    className={inputClass}
                    placeholder="Brief description of manufacturing operations, products, or supply chain capabilities."
                  />
                ) : (
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {organization.description || 'No company description provided.'}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Business Address & Account Details Column */}
          <div className="space-y-6">
            {/* Section 3: Registered Address */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Business Address
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Headquarters & Site</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Registered Address
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.registeredAddress ?? ''}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, registeredAddress: e.target.value }))
                      }
                      className={inputClass}
                      placeholder="Street address, industrial zone, or suite"
                    />
                  ) : (
                    <p className="text-sm text-slate-900 dark:text-white">
                      {organization.registeredAddress || 'Not specified'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    City
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.city ?? ''}
                      onChange={(e) => setFormState((prev) => ({ ...prev, city: e.target.value }))}
                      className={inputClass}
                      placeholder="City"
                    />
                  ) : (
                    <p className="text-sm text-slate-900 dark:text-white">
                      {organization.city || 'Not specified'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    State / Province
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.state ?? ''}
                      onChange={(e) => setFormState((prev) => ({ ...prev, state: e.target.value }))}
                      className={inputClass}
                      placeholder="State or province"
                    />
                  ) : (
                    <p className="text-sm text-slate-900 dark:text-white">
                      {organization.state || 'Not specified'}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Country
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.country ?? ''}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, country: e.target.value }))
                      }
                      className={inputClass}
                      placeholder="Country"
                    />
                  ) : (
                    <p className="text-sm text-slate-900 dark:text-white">
                      {organization.country || organization.region}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Postal Code
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.postalCode ?? ''}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, postalCode: e.target.value }))
                      }
                      className={inputClass}
                      placeholder="Postal / ZIP code"
                    />
                  ) : (
                    <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white">
                      {organization.postalCode || 'Not specified'}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Business Location
                  </label>
                  {isEditing ? (
                    <input
                      type="text"
                      value={formState.businessLocation ?? ''}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, businessLocation: e.target.value }))
                      }
                      className={inputClass}
                      placeholder="Operational hub / corridor"
                    />
                  ) : (
                    <p className="text-sm text-slate-900 dark:text-white">
                      {organization.businessLocation || organization.region}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Section 4: Business Account Details (Read-Only) */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Business Account Details
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>System Managed</span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Account ID
                  </span>
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white break-all">
                    {account.id}
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Registered Login Email
                  </span>
                  <p className="text-sm text-slate-900 dark:text-white break-all">{account.email}</p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Account Creation Date
                  </span>
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatDateOnly(account.createdAt)}
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Last Login
                  </span>
                  <p className="text-sm font-mono tabular-nums text-slate-900 dark:text-white">
                    {account.lastLoginAt ? formatDateTime(account.lastLoginAt) : 'Current active session'}
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Account Verification Status
                  </span>
                  <p
                    className={`text-sm font-semibold inline-flex items-center gap-1.5 ${verificationColorClass}`}
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>{verificationStatus}</span>
                  </p>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Account Role / Type
                  </span>
                  <p className="text-sm font-medium text-slate-900 dark:text-white capitalize">
                    {account.role} · {account.title}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </form>

      {/* Section 5: Business Operations Overview */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Business Operations Overview</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live activity summary for {organization.name}. Select any metric to open its workspace.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {operationalCards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="group text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-emerald-400 dark:hover:border-emerald-700 hover:bg-white dark:hover:bg-slate-900 p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <span className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {card.icon}
                </span>
              </div>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {card.value}
              </p>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{card.sublabel}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-emerald-600 dark:text-emerald-400 transition-opacity" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Section 6: Carbon Monitoring Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Carbon Monitoring Summary</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated Scope 1, Scope 2, and Scope 3 emissions recorded for this business account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <span>View Carbon Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Recorded Emissions
            </span>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {formatCo2e(carbonSummary.totalCo2eKg)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
              {(carbonSummary.totalCo2eKg / 1000).toFixed(3)} t CO2e
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Scope 1 (Direct Fuel & Fleet)
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {formatCo2e(carbonSummary.scope1Kg)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              On-site combustion & process gas
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Scope 2 (Purchased Electricity)
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {formatCo2e(carbonSummary.scope2Kg)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Grid electricity & plant energy
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Scope 3 (Supply Chain & Logistics)
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {formatCo2e(carbonSummary.scope3Kg)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Upstream materials & freight
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Number of Carbon Records
            </span>
            <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {carbonSummary.carbonRecordsCount}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
              Most Recent Carbon Data Entry
            </span>
            <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
              {carbonSummary.mostRecentEntryLabel
                ? `${carbonSummary.mostRecentEntryLabel} (${formatDateOnly(carbonSummary.mostRecentEntryDate)})`
                : 'No carbon entries recorded yet'}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
