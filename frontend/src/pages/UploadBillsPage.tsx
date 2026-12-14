import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import {
  computeFactoryEmissionCalculation,
  normalizeEnergyQuantity,
  selectFactoryEmissionFactor,
} from '../services/factoryCalculationEngine';
import { sha256Hex } from '../services/ledgerService';
import {
  checkBillDuplicateCandidate,
  getVisibleDepartmentsForUser,
  getVisibleFactoriesForUser,
  getVisibleFactoryCalculationsForUser,
  getVisibleMachinesForUser,
  getVisibleProductsForUser,
  getVisibleStagesForUser,
  getVisibleUtilityBillsForUser,
} from '../services/repository';
import type { ExtractedBillData, FactoryBillCategory, UtilityBillRecord } from '../types/domain';

const BILL_CATEGORIES: FactoryBillCategory[] = [
  'Electricity',
  'Diesel',
  'Petrol',
  'Natural Gas',
  'LPG',
  'Water',
  'Other Fuel',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(file);
  });
}

export const UploadBillsPage: React.FC = () => {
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
  const bills = useMemo(
    () => (db && currentUser ? getVisibleUtilityBillsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const calculations = useMemo(
    () => (db && currentUser ? getVisibleFactoryCalculationsForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const [factoryId, setFactoryId] = useState<string>(factories[0]?.id ?? '');
  const activeFacDepts = departments.filter((d) => d.factoryId === (factoryId || factories[0]?.id));
  const activeFacStages = stages.filter((s) => s.factoryId === (factoryId || factories[0]?.id));

  const [departmentId, setDepartmentId] = useState<string>(activeFacDepts[0]?.id ?? '');
  const [stageId, setStageId] = useState<string>(activeFacStages[0]?.id ?? '');
  const [machineId, setMachineId] = useState<string>('');
  const [productId, setProductId] = useState<string>(products[0]?.id ?? '');
  const [billCategory, setBillCategory] = useState<FactoryBillCategory>('Electricity');
  const [providerHint, setProviderHint] = useState<string>('MSEDCL');
  const [overrideFactorId, setOverrideFactorId] = useState<string>('');

  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [uploadMeta, setUploadMeta] = useState<{
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    fileSha256: string;
    extractionMethod: UtilityBillRecord['extractionMethod'];
    confidence: number;
    serverNotice?: string;
  } | null>(null);

  const [extractedSnapshot, setExtractedSnapshot] = useState<ExtractedBillData | null>(null);
  const [formState, setFormState] = useState<ExtractedBillData>({
    billNumber: '',
    providerName: '',
    billingDate: new Date().toISOString().slice(0, 10),
    billingPeriodStart: new Date().toISOString().slice(0, 8) + '01',
    billingPeriodEnd: new Date().toISOString().slice(0, 10),
    totalConsumption: 0,
    consumptionUnit: 'kWh',
    totalBillAmount: 0,
    currency: 'INR',
    energyCategory: 'Electricity',
    rawNotes: '',
  });

  const [duplicateAlert, setDuplicateAlert] = useState<{
    duplicateOfId: string;
    reason: string;
  } | null>(null);
  const [confirmDuplicateOverride, setConfirmDuplicateOverride] = useState(false);

  // Reversal modal state
  const [reversingCalcId, setReversingCalcId] = useState<string | null>(null);
  const [revQty, setRevQty] = useState('');
  const [revUnit, setRevUnit] = useState('kWh');
  const [revReason, setRevReason] = useState('');

  if (!db || !currentUser) return null;

  const effectiveFactoryId = factoryId || factories[0]?.id || '';
  const effectiveDeptId =
    departments.find((d) => d.id === departmentId && d.factoryId === effectiveFactoryId)?.id ||
    departments.find((d) => d.factoryId === effectiveFactoryId)?.id ||
    '';
  const effectiveStageId =
    stages.find((s) => s.id === stageId && s.factoryId === effectiveFactoryId)?.id ||
    stages.find((s) => s.factoryId === effectiveFactoryId)?.id ||
    '';
  const facMachines = machines.filter((m) => m.factoryId === effectiveFactoryId);
  const activeFactory = factories.find((f) => f.id === effectiveFactoryId);

  const previewFactor = selectFactoryEmissionFactor(
    db.emissionFactors,
    formState.energyCategory,
    formState.consumptionUnit,
    activeFactory,
    overrideFactorId || undefined
  );
  const previewNorm = normalizeEnergyQuantity(
    Number(formState.totalConsumption) || 0,
    formState.consumptionUnit,
    formState.energyCategory,
    previewFactor.unit
  );
  const previewCalc = computeFactoryEmissionCalculation({
    id: 'preview',
    ownerOrgId: currentUser.organizationId,
    sourceType: 'Bill',
    sourceRecordId: 'preview',
    sourceReference: formState.billNumber || 'DRAFT',
    factoryId: effectiveFactoryId,
    departmentId: effectiveDeptId,
    stageId: effectiveStageId,
    machineId: machineId || undefined,
    billingOrReadingDate: formState.billingDate,
    periodStart: formState.billingPeriodStart,
    periodEnd: formState.billingPeriodEnd,
    energyCategory: formState.energyCategory,
    rawQuantity: Number(formState.totalConsumption) || 0,
    rawUnit: formState.consumptionUnit,
    factor: previewFactor,
    measurementQuality: 'Verified Measurement',
    ledgerEventId: 'preview',
  });

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'jpg', 'jpeg', 'png', 'csv', 'xlsx', 'xls'].includes(ext)) {
      pushToast({
        title: 'Unsupported file format',
        message: 'Allowed formats: PDF, JPG, PNG, CSV, XLSX.',
        type: 'error',
      });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      pushToast({ title: 'File too large', message: 'Maximum file size is 15 MB.', type: 'error' });
      return;
    }

    setExtracting(true);
    setDuplicateAlert(null);
    setConfirmDuplicateOverride(false);

    try {
      const base64Content = await fileToBase64(file);
      const res = await fetch('/api/factory/bills/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Content,
          hintCategory: billCategory,
          hintProvider: providerHint,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Bill extraction failed.');
      }

      const fallbackHash = data.fileSha256 || (await sha256Hex(`${file.name}:${file.size}:${Date.now()}`));
      const extracted: ExtractedBillData = data.extracted ?? {
        billNumber: '',
        providerName: providerHint || '',
        billingDate: new Date().toISOString().slice(0, 10),
        billingPeriodStart: new Date().toISOString().slice(0, 8) + '01',
        billingPeriodEnd: new Date().toISOString().slice(0, 10),
        totalConsumption: 0,
        consumptionUnit: billCategory === 'Electricity' ? 'kWh' : billCategory === 'Natural Gas' || billCategory === 'Water' ? 'm3' : 'L',
        totalBillAmount: 0,
        currency: 'INR',
        energyCategory: billCategory,
        rawNotes: data.reason || 'Please enter consumption values shown on your uploaded utility bill.',
      };

      setUploadMeta({
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSizeBytes: data.fileSizeBytes ?? file.size,
        fileSha256: fallbackHash,
        extractionMethod: data.extractionMethod || 'manual-verified',
        confidence: data.confidence ?? 0,
        serverNotice: data.fallbackManualRequired ? data.reason : undefined,
      });
      setExtractedSnapshot(extracted);
      setFormState(extracted);
      setBillCategory(extracted.energyCategory);

      const dupCheck = checkBillDuplicateCandidate(db, currentUser.organizationId, {
        fileSha256: fallbackHash,
        billNumber: extracted.billNumber,
        providerName: extracted.providerName || providerHint,
        factoryId: effectiveFactoryId,
        stageId: effectiveStageId,
        billCategory: extracted.energyCategory,
        billingPeriodStart: extracted.billingPeriodStart,
        billingPeriodEnd: extracted.billingPeriodEnd,
      });
      if (dupCheck.duplicateOf && dupCheck.reason) {
        setDuplicateAlert({
          duplicateOfId: dupCheck.duplicateOf.id,
          reason: dupCheck.reason,
        });
      }

      pushToast({
        title: data.available ? 'Bill data extracted' : 'Manual verification required',
        message: data.available
          ? `Review extracted values for "${file.name}" before confirming.`
          : data.reason,
        type: data.available ? 'success' : 'warning',
      });
    } catch (err) {
      pushToast({
        title: 'Extraction error',
        message: err instanceof Error ? err.message : 'Unable to parse bill.',
        type: 'error',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleLoadManualEntry = async () => {
    const hash = await sha256Hex(`manual:${effectiveFactoryId}:${Date.now()}`);
    const defaultUnit =
      billCategory === 'Electricity' ? 'kWh' : billCategory === 'Natural Gas' || billCategory === 'Water' ? 'm3' : 'L';
    const base: ExtractedBillData = {
      ...formState,
      providerName: formState.providerName || providerHint,
      energyCategory: billCategory,
      consumptionUnit: formState.consumptionUnit || defaultUnit,
    };
    setUploadMeta({
      fileName: `manual_${billCategory.toLowerCase().replace(/\s+/g, '_')}_record.txt`,
      fileType: 'text/plain',
      fileSizeBytes: 512,
      fileSha256: hash,
      extractionMethod: 'manual-verified',
      confidence: 1,
    });
    setExtractedSnapshot(base);
    setFormState(base);
  };

  const handleConfirmAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveFactoryId || !effectiveDeptId || !effectiveStageId) {
      pushToast({
        title: 'Select facility & stage',
        message: 'Factory, department, and production stage are required.',
        type: 'error',
      });
      return;
    }
    if (Number(formState.totalConsumption) <= 0) {
      pushToast({
        title: 'Invalid consumption',
        message: 'Total consumption must be greater than zero.',
        type: 'error',
      });
      return;
    }

    const activeMeta = uploadMeta ?? {
      fileName: `manual_${billCategory.toLowerCase().replace(/\s+/g, '_')}.txt`,
      fileType: 'text/plain',
      fileSizeBytes: 256,
      fileSha256: await sha256Hex(`manual:${formState.billNumber}:${Date.now()}`),
      extractionMethod: 'manual-verified' as const,
      confidence: 1,
    };

    // Final duplicate check against current user edits
    const dupCheck = checkBillDuplicateCandidate(db, currentUser.organizationId, {
      fileSha256: activeMeta.fileSha256,
      billNumber: formState.billNumber,
      providerName: formState.providerName || providerHint,
      factoryId: effectiveFactoryId,
      stageId: effectiveStageId,
      billCategory: formState.energyCategory,
      billingPeriodStart: formState.billingPeriodStart,
      billingPeriodEnd: formState.billingPeriodEnd,
    });

    if (dupCheck.duplicateOf && !confirmDuplicateOverride) {
      setDuplicateAlert({
        duplicateOfId: dupCheck.duplicateOf.id,
        reason: dupCheck.reason || 'Matching bill already exists.',
      });
      pushToast({
        title: 'Potential duplicate bill detected',
        message: 'Review the duplicate warning and check "Confirm upload anyway" if intentional.',
        type: 'warning',
      });
      return;
    }

    setSaving(true);
    try {
      await actions.saveUtilityBill({
        factoryId: effectiveFactoryId,
        departmentId: effectiveDeptId,
        stageId: effectiveStageId,
        machineId: machineId || undefined,
        productId: productId || undefined,
        billCategory: formState.energyCategory,
        providerName: formState.providerName || providerHint,
        fileName: activeMeta.fileName,
        fileType: activeMeta.fileType,
        fileSizeBytes: activeMeta.fileSizeBytes,
        fileSha256: activeMeta.fileSha256,
        extractionMethod: activeMeta.extractionMethod,
        extractionConfidence: activeMeta.confidence,
        extractedData: extractedSnapshot ?? formState,
        verifiedData: {
          ...formState,
          totalConsumption: Number(formState.totalConsumption),
          totalBillAmount: Number(formState.totalBillAmount) || 0,
        },
        overrideFactorId: overrideFactorId || undefined,
        confirmDuplicate: Boolean(dupCheck.duplicateOf && confirmDuplicateOverride),
        duplicateOfBillId: dupCheck.duplicateOf?.id,
        duplicateWarning: dupCheck.reason,
      });

      setUploadMeta(null);
      setExtractedSnapshot(null);
      setDuplicateAlert(null);
      setConfirmDuplicateOverride(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingCalcId || !revReason.trim() || Number(revQty) <= 0) return;
    const ok = await actions.reverseCalculation({
      calculationId: reversingCalcId,
      correctedQuantity: Number(revQty),
      correctedUnit: revUnit,
      reason: revReason.trim(),
    });
    if (ok) {
      setReversingCalcId(null);
      setRevQty('');
      setRevReason('');
    }
  };

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const stageMap = new Map(stages.map((s) => [s.id, s.name]));
  const calcMap = new Map(calculations.map((c) => [c.id, c]));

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
              Utility Bill Ingestion &amp; Calculation
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Upload Bills &amp; Calculate Emissions
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Upload PDF, JPG, PNG, CSV, or XLSX utility bills, verify extracted readings, prevent duplicates, and commit to the SHA-256 ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('sensor-monitoring')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Sensors &amp; IoT Ingestion</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('supplier')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <UploadCloud className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Supplier Activity Portal</span>
          </button>
        </div>
      </div>

      <CarbonSubNav />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Metadata & File Drop */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              1. Assign Factory, Stage &amp; Bill Metadata
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Factory / Facility
                </label>
                <select
                  value={effectiveFactoryId}
                  onChange={(e) => setFactoryId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {factories.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Production Department
                </label>
                <select
                  value={effectiveDeptId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {departments
                    .filter((d) => d.factoryId === effectiveFactoryId)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Production Stage
                </label>
                <select
                  value={effectiveStageId}
                  onChange={(e) => setStageId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {stages
                    .filter((s) => s.factoryId === effectiveFactoryId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.isCustom ? '(Custom)' : ''}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Machine (Optional)
                </label>
                <select
                  value={machineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Stage-Wide Allocation</option>
                  {facMachines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Bill Category
                </label>
                <select
                  value={billCategory}
                  onChange={(e) => {
                    const cat = e.target.value as FactoryBillCategory;
                    setBillCategory(cat);
                    const unit =
                      cat === 'Electricity' ? 'kWh' : cat === 'Natural Gas' || cat === 'Water' ? 'm3' : 'L';
                    setFormState((prev) => ({
                      ...prev,
                      energyCategory: cat,
                      consumptionUnit: unit,
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BILL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Utility Provider / Supplier
                </label>
                <input
                  value={providerHint}
                  onChange={(e) => setProviderHint(e.target.value)}
                  placeholder="e.g., MSEDCL / BPCL / MNGL"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Linked Product Line (Optional)
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Facility Overhead (Unallocated)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* File Dropzone */}
            <div className="pt-2">
              <label
                htmlFor="bill-file-upload"
                className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-emerald-300 dark:border-emerald-800 rounded-xl bg-emerald-50/40 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer transition-colors text-center"
              >
                {extracting ? (
                  <Loader2 className="w-7 h-7 text-emerald-600 animate-spin mb-2" />
                ) : (
                  <FileUp className="w-7 h-7 text-emerald-600 mb-2" />
                )}
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {extracting
                    ? 'Extracting bill fields & computing SHA-256 hash…'
                    : 'Click to upload utility bill (PDF, JPG, PNG, CSV, XLSX)'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Max 15 MB · Tabular files parsed directly · PDF/Images extracted via OCR when configured
                </span>
                <input
                  id="bill-file-upload"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.csv,.xlsx,.xls"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  className="hidden"
                />
              </label>

              <div className="mt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleLoadManualEntry}
                  className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
                >
                  Or verify &amp; log a manual utility bill entry →
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Editable Verification & Live Carbon Calculation Preview */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleConfirmAndSave}
            className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span>2. Verify Extracted Bill Data &amp; Confirm Emissions</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Review or edit every field before committing to the immutable ledger.
                </p>
              </div>
              {uploadMeta && (
                <span className="px-2.5 py-1 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {uploadMeta.extractionMethod} · SHA256 {uploadMeta.fileSha256.slice(0, 10)}…
                </span>
              )}
            </div>

            {uploadMeta?.serverNotice && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                {uploadMeta.serverNotice}
              </div>
            )}

            {duplicateAlert && (
              <div className="p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2">
                <div className="flex items-start gap-2 text-xs text-rose-800 dark:text-rose-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Potential Duplicate Bill Detected</p>
                    <p className="mt-0.5">{duplicateAlert.reason}</p>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-rose-900 dark:text-rose-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmDuplicateOverride}
                    onChange={(e) => setConfirmDuplicateOverride(e.target.checked)}
                    className="rounded border-rose-400"
                  />
                  <span>Confirm this is an intentional supplemental invoice and upload anyway</span>
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Bill / Invoice Number *
                </label>
                <input
                  required
                  value={formState.billNumber}
                  onChange={(e) => setFormState({ ...formState, billNumber: e.target.value })}
                  placeholder="e.g., MSEDCL-2026-12-104"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Provider Name *
                </label>
                <input
                  required
                  value={formState.providerName}
                  onChange={(e) => setFormState({ ...formState, providerName: e.target.value })}
                  placeholder="Utility Provider"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Energy / Fuel Category
                </label>
                <select
                  value={formState.energyCategory}
                  onChange={(e) =>
                    setFormState({ ...formState, energyCategory: e.target.value as FactoryBillCategory })
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BILL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Billing Date
                </label>
                <input
                  type="date"
                  required
                  value={formState.billingDate}
                  onChange={(e) => setFormState({ ...formState, billingDate: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Period Start
                </label>
                <input
                  type="date"
                  required
                  value={formState.billingPeriodStart}
                  onChange={(e) => setFormState({ ...formState, billingPeriodStart: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Period End
                </label>
                <input
                  type="date"
                  required
                  value={formState.billingPeriodEnd}
                  onChange={(e) => setFormState({ ...formState, billingPeriodEnd: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Total Consumption *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={formState.totalConsumption || ''}
                  onChange={(e) =>
                    setFormState({ ...formState, totalConsumption: Number(e.target.value) })
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Consumption Unit
                </label>
                <select
                  value={formState.consumptionUnit}
                  onChange={(e) => setFormState({ ...formState, consumptionUnit: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="kWh">kWh</option>
                  <option value="MWh">MWh (auto × 1,000 kWh)</option>
                  <option value="Wh">Wh (auto × 0.001 kWh)</option>
                  <option value="L">L (Liters)</option>
                  <option value="kL">kL (auto × 1,000 L)</option>
                  <option value="gal">gal (auto × 3.785 L)</option>
                  <option value="m3">m³</option>
                  <option value="ft3">ft³ (auto × 0.0283 m³)</option>
                  <option value="kg">kg</option>
                  <option value="tonne">tonne (auto × 1,000 kg)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Total Bill Amount ({formState.currency})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.totalBillAmount || ''}
                  onChange={(e) =>
                    setFormState({ ...formState, totalBillAmount: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Emission Factor Override (Default: {previewFactor.name} · {previewFactor.kgCo2ePerUnit} kg/{previewFactor.unit})
                </label>
                <select
                  value={overrideFactorId}
                  onChange={(e) => setOverrideFactorId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">
                    Auto-Select Regional / Category Standard ({previewFactor.name} · {previewFactor.version})
                  </option>
                  {db.emissionFactors
                    .filter((f) => !f.deprecated)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.region}) — {f.kgCo2ePerUnit} kg CO2e/{f.unit} ({f.version})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Live Calculation Preview Box */}
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Live Carbon Calculation Preview ({previewCalc.scope})
                </span>
                <span className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                  {previewCalc.co2eKg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg CO2e ({previewCalc.co2eTonnes.toFixed(4)} t)
                </span>
              </div>
              <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                {previewNorm.conversionNote} × {previewFactor.kgCo2ePerUnit} kg CO2e/{previewFactor.unit} ={' '}
                {previewCalc.co2eKg.toFixed(2)} kg CO2e
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Factor Source: {previewFactor.source} ({previewFactor.region}, {previewFactor.version}) · Quality: Verified Measurement
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Verify &amp; Commit to Carbon Ledger</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Reversal Modal */}
      {reversingCalcId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReversal}
            className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2 text-amber-600">
              <RotateCcw className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Ledger Reversal &amp; Correction
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Original verified records are never deleted or overwritten. Submitting creates an immutable reversal entry plus a corrected calculation chained by SHA-256.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Corrected Quantity *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={revQty}
                  onChange={(e) => setRevQty(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit</label>
                <input
                  required
                  value={revUnit}
                  onChange={(e) => setRevUnit(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Audit Reason for Correction *</label>
              <textarea
                required
                rows={2}
                value={revReason}
                onChange={(e) => setRevReason(e.target.value)}
                placeholder="e.g., Utility credit note issued for meter multiplier adjustment"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReversingCalcId(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white"
              >
                Append Reversal &amp; Correction
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upload History Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Uploaded Utility Bills &amp; Verification Audit Trail ({bills.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All verified calculations can be corrected via immutable reversal entries.
            </p>
          </div>
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Bill / File</th>
                <th className="py-2.5 px-4 font-semibold">Category &amp; Provider</th>
                <th className="py-2.5 px-4 font-semibold">Department / Stage</th>
                <th className="py-2.5 px-4 font-semibold">Period</th>
                <th className="py-2.5 px-4 font-semibold">Verified Activity</th>
                <th className="py-2.5 px-4 font-semibold">CO2e (kg)</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Ledger Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {bills.map((b) => {
                const calc = calcMap.get(b.emissionCalculationId);
                return (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        {b.fileName.endsWith('.csv') || b.fileName.endsWith('.xlsx') ? (
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-sky-600" />
                        )}
                        <span>{b.billNumber}</span>
                        {b.isDemoData && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500">{b.fileName}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium">{b.billCategory}</span>
                      <span className="block text-[11px] text-slate-500">{b.providerName}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span>{stageMap.get(b.stageId) ?? b.stageId}</span>
                      <span className="block text-[11px] text-slate-500">{deptMap.get(b.departmentId) ?? ''}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[11px]">
                      {b.billingPeriodStart} → {b.billingPeriodEnd}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">
                      {b.verifiedData.totalConsumption.toLocaleString()} {b.verifiedData.consumptionUnit}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {calc ? calc.co2eKg.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          b.verificationStatus === 'Duplicate Flagged'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : b.verificationStatus === 'Corrected'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {b.verificationStatus}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {calc && !calc.reversedCalculationId && !calc.isReversal && (
                        <button
                          type="button"
                          onClick={() => {
                            setReversingCalcId(calc.id);
                            setRevQty(String(calc.activityQuantity));
                            setRevUnit(calc.activityUnit);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reverse / Correct</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
