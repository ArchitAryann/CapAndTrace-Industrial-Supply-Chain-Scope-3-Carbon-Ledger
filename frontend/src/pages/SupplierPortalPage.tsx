import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  History,
  Lock,
  Paperclip,
  Send,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  calculateSubmissionLines,
  convertGasesToCo2e,
  round2,
  type ActivityLineInput,
} from '../services/calculationEngine';
import { getVisibleComponentsForUser, getVisibleSubmissionsForUser } from '../services/repository';
import { getLatestSubmissionForComponent } from '../services/rollupEngine';
import { SeverityBadge, StatusBadge } from '../components/StatusBadge';
import type {
  Component,
  DataSourceType,
  EvidenceFile,
  Submission,
} from '../types/domain';

const DATA_SOURCES: DataSourceType[] = [
  'Measured primary data',
  'Utility bill or invoice',
  'IoT-meter',
  'Estimated secondary',
];

export const SupplierPortalPage: React.FC = () => {
  const { db, currentUser, actions } = useApp();

  const [selectedComp, setSelectedComp] = useState<Component | null>(null);
  const [isCorrectionMode, setIsCorrectionMode] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');
  const [dataSource, setDataSource] = useState<DataSourceType>('Measured primary data');
  const [reportingPeriodEnd, setReportingPeriodEnd] = useState('2026-11-22');
  const [outputUnits, setOutputUnits] = useState('1');
  const [outputUnit, setOutputUnit] = useState('kg');
  const [lineValues, setLineValues] = useState<Record<string, { value: string; factorId: string }>>({});
  const [gasCo2, setGasCo2] = useState('0');
  const [gasCh4, setGasCh4] = useState('0');
  const [gasN2o, setGasN2o] = useState('0');
  const [gasRef, setGasRef] = useState('0');
  const [gasRefType, setGasRefType] = useState('R-134a');
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>([]);
  const [lastResultSub, setLastResultSub] = useState<Submission | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleComponents = useMemo(() => {
    if (!db || !currentUser) return [];
    const allVisible = getVisibleComponentsForUser(db, currentUser);
    if (currentUser.role === 'manufacturer') {
      return allVisible.filter((c) => c.assignedSupplierId === currentUser.organizationId);
    }
    return allVisible;
  }, [db, currentUser]);

  const visibleSubmissions = useMemo(() => {
    if (!db || !currentUser) return [];
    return getVisibleSubmissionsForUser(db, currentUser);
  }, [db, currentUser]);

  const activeTemplate = useMemo(() => {
    if (!db || !selectedComp) return null;
    const prod = db.products.find((p) => p.id === selectedComp.productId);
    if (!prod) return null;
    return db.industryTemplates.find((t) => t.industry === prod.industry) ?? null;
  }, [db, selectedComp]);

  const stageDef = useMemo(() => {
    if (!activeTemplate || !selectedComp) return null;
    return activeTemplate.stages.find((s) => s.stageName === selectedComp.stage) ?? activeTemplate.stages[0] ?? null;
  }, [activeTemplate, selectedComp]);

  const liveLineInputs: ActivityLineInput[] = useMemo(() => {
    if (!stageDef) return [];
    return stageDef.fields.map((field) => {
      const entry = lineValues[field.key];
      const val = parseFloat(entry?.value ?? '0');
      return {
        fieldKey: field.key,
        label: field.label,
        activityValue: Number.isNaN(val) ? 0 : val,
        unit: field.unit,
        factorId: entry?.factorId || field.defaultFactorId,
      };
    });
  }, [stageDef, lineValues]);

  const livePreview = useMemo(() => {
    if (!db) return { lines: [], linesTotalCo2eKg: 0, gasTotal: 0, grandTotal: 0, gasText: '' };
    const calc = calculateSubmissionLines(liveLineInputs, db.emissionFactors);
    const gas = convertGasesToCo2e({
      co2Kg: parseFloat(gasCo2) || 0,
      ch4Kg: parseFloat(gasCh4) || 0,
      n2oKg: parseFloat(gasN2o) || 0,
      refrigerantKg: parseFloat(gasRef) || 0,
      refrigerantType: gasRefType,
    });
    return {
      lines: calc.lines,
      linesTotalCo2eKg: calc.linesTotalCo2eKg,
      gasTotal: gas.totalCo2eKg,
      gasText: gas.breakdownText,
      grandTotal: round2(calc.linesTotalCo2eKg + gas.totalCo2eKg),
    };
  }, [db, liveLineInputs, gasCo2, gasCh4, gasN2o, gasRef, gasRefType]);

  if (!db || !currentUser) return null;

  const orgName = db.organizations.find((o) => o.id === currentUser.organizationId)?.name ?? '';

  const openFormForComponent = (comp: Component, correction: boolean) => {
    const prod = db.products.find((p) => p.id === comp.productId);
    const tpl = prod ? db.industryTemplates.find((t) => t.industry === prod.industry) : null;
    const stage = tpl?.stages.find((s) => s.stageName === comp.stage) ?? tpl?.stages[0];
    const latest = getLatestSubmissionForComponent(visibleSubmissions, comp.batchId, comp.id);

    const initValues: Record<string, { value: string; factorId: string }> = {};
    if (stage) {
      for (const f of stage.fields) {
        const prevLine = latest?.lines.find((l) => l.fieldKey === f.key);
        initValues[f.key] = {
          value: prevLine ? String(prevLine.activityValue) : '0',
          factorId: prevLine ? prevLine.factorId : f.defaultFactorId,
        };
      }
    }

    setSelectedComp(comp);
    setIsCorrectionMode(correction);
    setCorrectionReason('');
    setDataSource(latest?.dataSource ?? 'Measured primary data');
    setReportingPeriodEnd(latest?.reportingPeriodEnd ?? '2026-11-22');
    setOutputUnits(String(latest?.productionOutputUnits ?? (comp.massKg > 0 ? comp.massKg : comp.quantity)));
    setOutputUnit(latest?.productionOutputUnit ?? (comp.massKg > 0 ? 'kg' : comp.unit));
    setLineValues(initValues);
    setGasCo2(String(latest?.gasBreakdown?.co2Kg ?? 0));
    setGasCh4(String(latest?.gasBreakdown?.ch4Kg ?? 0));
    setGasN2o(String(latest?.gasBreakdown?.n2oKg ?? 0));
    setGasRef(String(latest?.gasBreakdown?.refrigerantKg ?? 0));
    setGasRefType(latest?.gasBreakdown?.refrigerantType ?? 'R-134a');
    setEvidenceFiles(latest?.evidence ?? []);
    setLastResultSub(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const added: EvidenceFile[] = Array.from(files).map((f) => ({
      id: `evd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      fileName: f.name,
      fileSizeBytes: f.size,
      fileType: f.type || 'application/octet-stream',
      simulatedSha256: Array.from({ length: 64 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join(''),
      uploadedAt: new Date().toISOString(),
    }));
    setEvidenceFiles((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const attachSimulatedCertificate = () => {
    const compSlug = (selectedComp?.name ?? 'component').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    setEvidenceFiles((prev) => [
      ...prev,
      {
        id: `evd-${Date.now()}`,
        fileName: `${compSlug}_verified_utility_invoice_nov2026.pdf`,
        fileSizeBytes: 248320,
        fileType: 'application/pdf',
        simulatedSha256: Array.from({ length: 64 }, () =>
          Math.floor(Math.random() * 16).toString(16)
        ).join(''),
        uploadedAt: new Date().toISOString(),
      },
    ]);
  };

  const handleSubmit = async (asDraft: boolean) => {
    if (!selectedComp) return;
    if (isCorrectionMode && !asDraft && !correctionReason.trim()) {
      return;
    }

    setSubmitting(true);
    const latest = getLatestSubmissionForComponent(
      visibleSubmissions,
      selectedComp.batchId,
      selectedComp.id
    );

    const res = await actions.submitActivityData({
      batchId: selectedComp.batchId,
      componentId: selectedComp.id,
      dataSource,
      reportingPeriodEnd,
      productionOutputUnits: parseFloat(outputUnits) || 1,
      productionOutputUnit: outputUnit || 'kg',
      lineInputs: liveLineInputs,
      gasBreakdown: {
        co2Kg: parseFloat(gasCo2) || 0,
        ch4Kg: parseFloat(gasCh4) || 0,
        n2oKg: parseFloat(gasN2o) || 0,
        refrigerantKg: parseFloat(gasRef) || 0,
        refrigerantType: gasRefType,
      },
      evidence: evidenceFiles,
      isDraft: asDraft,
      parentSubmissionId: isCorrectionMode ? latest?.id ?? null : null,
      correctionReason: isCorrectionMode ? correctionReason : undefined,
    });
    setSubmitting(false);

    if (res) {
      setLastResultSub(res);
    }
  };

  const compHistory = selectedComp
    ? visibleSubmissions
        .filter((s) => s.batchId === selectedComp.batchId && s.componentId === selectedComp.id)
        .sort((a, b) => b.revision - a.revision)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {orgName} · Isolated Supplier Data Scope
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
          Supplier Assignments & Activity Data Portal
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Only components assigned to {orgName} are visible here. Other suppliers&apos; submissions are strictly isolated.
        </p>
      </div>

      {/* Assignments Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Assigned BOM Components ({visibleComponents.length})
          </h2>
        </div>

        {visibleComponents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No active BOM component assignments for {orgName}.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Component</th>
                <th className="py-3 px-4 font-medium">Batch / Product</th>
                <th className="py-3 px-4 font-medium">Stage</th>
                <th className="py-3 px-4 font-medium">Deadline</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Latest CO2e</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleComponents.map((comp) => {
                const batch = db.batches.find((b) => b.id === comp.batchId);
                const prod = db.products.find((p) => p.id === comp.productId);
                const latest = getLatestSubmissionForComponent(
                  visibleSubmissions,
                  comp.batchId,
                  comp.id
                );
                const status = latest ? latest.status : 'Pending';
                const isLocked = status === 'Locked';
                const needsCorrection = status === 'Needs Correction';

                return (
                  <tr
                    key={comp.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      selectedComp?.id === comp.id ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{comp.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {comp.massKg} kg · {comp.materialType}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {batch?.batchCode}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {prod?.name}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{comp.stage}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {comp.deadline ?? '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-col gap-1 items-start">
                        <StatusBadge status={status} />
                        {latest?.anomalyResult.flagged && latest.anomalyResult.highestSeverity && (
                          <SeverityBadge severity={latest.anomalyResult.highestSeverity} />
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {latest ? `${latest.totalCo2eKg.toFixed(2)} kg` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isLocked ? (
                        <button
                          onClick={() => openFormForComponent(comp, false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                        >
                          <Lock className="w-3 h-3" />
                          <span>View Locked</span>
                        </button>
                      ) : needsCorrection || (latest && latest.status !== 'Draft') ? (
                        <button
                          onClick={() => openFormForComponent(comp, true)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white whitespace-nowrap"
                        >
                          Submit Correction
                        </button>
                      ) : (
                        <button
                          onClick={() => openFormForComponent(comp, false)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                        >
                          Submit Data
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Dynamic Submission Form */}
      {selectedComp && stageDef && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {activeTemplate?.industry} Template · Stage: {stageDef.stageName}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedComp.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {stageDef.description}
                </p>
              </div>
              {compHistory[0]?.status === 'Locked' && (
                <StatusBadge status="Locked" />
              )}
            </div>

            {compHistory[0]?.reviewerComment && (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <strong>Manufacturer Comment:</strong> {compHistory[0].reviewerComment}
              </div>
            )}

            {isCorrectionMode && compHistory[0]?.status !== 'Locked' && (
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Correction Explanation * (creates new revision & immutable ledger event)
                </label>
                <input
                  required
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder="e.g., Updated steel emission factor from legacy v0.9 to active v1.0 and attached utility invoice."
                  className="w-full text-sm rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2"
                />
              </div>
            )}

            {/* Metadata Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Data Source Tier</label>
                <select
                  value={dataSource}
                  onChange={(e) => setDataSource(e.target.value as DataSourceType)}
                  disabled={compHistory[0]?.status === 'Locked'}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {DATA_SOURCES.map((ds) => (
                    <option key={ds} value={ds}>
                      {ds}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Production Output</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={outputUnits}
                    onChange={(e) => setOutputUnits(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-2/3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2"
                  />
                  <input
                    value={outputUnit}
                    onChange={(e) => setOutputUnit(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-1/3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Reporting Period End</label>
                <input
                  type="date"
                  value={reportingPeriodEnd}
                  onChange={(e) => setReportingPeriodEnd(e.target.value)}
                  disabled={compHistory[0]?.status === 'Locked'}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            </div>

            {/* Dynamic Template Fields */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Activity Data Inputs ({stageDef.stageName})
              </h3>
              {stageDef.fields.map((field) => {
                const entry = lineValues[field.key] ?? {
                  value: '0',
                  factorId: field.defaultFactorId,
                };
                const matchingFactors = db.emissionFactors.filter(
                  (f) => f.unit.toLowerCase() === field.unit.toLowerCase()
                );

                return (
                  <div
                    key={field.key}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1">
                        {field.label} ({field.unit}) {field.required ? '*' : ''}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        disabled={compHistory[0]?.status === 'Locked'}
                        value={entry.value}
                        onChange={(e) =>
                          setLineValues((prev) => ({
                            ...prev,
                            [field.key]: { ...entry, value: e.target.value },
                          }))
                        }
                        className="w-full text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                      />
                    </div>
                    <div className="sm:col-span-8">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Versioned Emission Factor
                      </label>
                      <select
                        disabled={compHistory[0]?.status === 'Locked'}
                        value={entry.factorId}
                        onChange={(e) =>
                          setLineValues((prev) => ({
                            ...prev,
                            [field.key]: { ...entry, factorId: e.target.value },
                          }))
                        }
                        className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                      >
                        {matchingFactors.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.version}) — {f.kgCo2ePerUnit} kg CO2e/{f.unit}
                            {f.deprecated ? ' [Deprecated]' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Direct GHG / Refrigerant GWP */}
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Optional Direct Process Gas / Refrigerant Leakage (GWP: CO2=1, CH4=28, N2O=265, R-134a=1300)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">CO2 (kg)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={gasCo2}
                    onChange={(e) => setGasCo2(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-full text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">CH4 (kg)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={gasCh4}
                    onChange={(e) => setGasCh4(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-full text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">N2O (kg)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={gasN2o}
                    onChange={(e) => setGasN2o(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-full text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Refrigerant (kg)</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={gasRef}
                    onChange={(e) => setGasRef(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-full text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Gas Type</label>
                  <select
                    value={gasRefType}
                    onChange={(e) => setGasRefType(e.target.value)}
                    disabled={compHistory[0]?.status === 'Locked'}
                    className="w-full text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                  >
                    <option value="R-134a">R-134a (1300)</option>
                    <option value="R-410A">R-410A (2088)</option>
                    <option value="R-404A">R-404A (3922)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Evidence Attachments */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Supporting Evidence ({evidenceFiles.length})
                </span>
                {compHistory[0]?.status !== 'Locked' && (
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Upload File</span>
                      <input type="file" multiple className="hidden" onChange={handleFileUpload} />
                    </label>
                    <button
                      type="button"
                      onClick={attachSimulatedCertificate}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>Attach Sample Invoice</span>
                    </button>
                  </div>
                )}
              </div>

              {evidenceFiles.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  {evidenceFiles.map((evd) => (
                    <div
                      key={evd.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {evd.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          {(evd.fileSizeBytes / 1024).toFixed(1)} KB · SHA-256:{' '}
                          {evd.simulatedSha256.slice(0, 16)}…
                        </p>
                      </div>
                      {compHistory[0]?.status !== 'Locked' && (
                        <button
                          type="button"
                          onClick={() =>
                            setEvidenceFiles((prev) => prev.filter((f) => f.id !== evd.id))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {compHistory[0]?.status !== 'Locked' && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={submitting || (isCorrectionMode && !correctionReason.trim())}
                  onClick={() => handleSubmit(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? 'Hashing & Submitting…'
                      : isCorrectionMode
                        ? 'Submit Correction Revision'
                        : 'Submit to Manufacturer & Ledger'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Right Panel: Live Calculation Preview, Immediate Validation/Anomaly & History */}
          <aside className="space-y-4">
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Live Calculation Preview
              </p>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {livePreview.grandTotal.toFixed(2)} kg CO2e
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {livePreview.lines.map((l) => (
                  <div key={l.id} className="text-[11px]">
                    <div className="flex justify-between font-medium text-slate-800 dark:text-slate-200">
                      <span>{l.label}</span>
                      <span className="font-mono tabular-nums">{l.co2eKg.toFixed(2)} kg</span>
                    </div>
                    <p className="font-mono text-slate-500 dark:text-slate-400 truncate">
                      {l.activityValue} {l.unit} × {l.factorKgCo2ePerUnit}
                    </p>
                  </div>
                ))}
                {livePreview.gasTotal > 0 && (
                  <div className="text-[11px] flex justify-between font-medium text-slate-800 dark:text-slate-200">
                    <span>Direct Gas / Refrigerant</span>
                    <span className="font-mono tabular-nums">{livePreview.gasTotal.toFixed(2)} kg</span>
                  </div>
                )}
              </div>
            </div>

            {lastResultSub && (
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  Immediate Validation & Anomaly Check
                </h3>
                {lastResultSub.validationResult.issues.length === 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>All validation checks passed.</span>
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {lastResultSub.validationResult.issues.map((iss, idx) => (
                      <li
                        key={idx}
                        className={`text-xs p-2 rounded border ${
                          iss.severity === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        {iss.message}
                      </li>
                    ))}
                  </ul>
                )}

                {lastResultSub.anomalyResult.flags.map((flag) => (
                  <div
                    key={flag.id}
                    className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        {flag.title}
                      </span>
                      <SeverityBadge severity={flag.severity} />
                    </div>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      {flag.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Submission Revision History */}
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <History className="w-4 h-4 text-slate-500" />
                <span>Revision History ({compHistory.length})</span>
              </div>
              {compHistory.length === 0 ? (
                <p className="text-xs text-slate-500">No submissions yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {compHistory.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold">Revision {rev.revision}</span>
                        <StatusBadge status={rev.status} />
                      </div>
                      <div className="flex justify-between font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <span>{rev.totalCo2eKg.toFixed(2)} kg CO2e</span>
                        <span>DQ {rev.dataQualityScore}/100</span>
                      </div>
                      {rev.correctionReason && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                          Reason: {rev.correctionReason}
                        </p>
                      )}
                      {rev.anomalyResult.flagged && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {rev.anomalyResult.flags.length} anomaly flag(s)
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
