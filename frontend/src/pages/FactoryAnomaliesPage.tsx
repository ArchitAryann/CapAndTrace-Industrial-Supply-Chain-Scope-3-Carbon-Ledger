import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  Download,
  Sparkles,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import { getAnomalyCategorySummary } from '../services/factoryAnomalyEngine';
import {
  getVisibleDepartmentsForUser,
  getVisibleFactoryAnomaliesForUser,
  getVisibleStagesForUser,
} from '../services/repository';
import type {
  FactoryAnomalyCategory,
  FactoryAnomalyRecord,
  FactoryAnomalyStatus,
} from '../types/domain';

const CATEGORIES: Array<'ALL' | FactoryAnomalyCategory> = [
  'ALL',
  'High Energy Consumption',
  'Emission Spike',
  'Abnormal Fuel Usage',
  'Idle Machine Consumption',
  'Sensor Anomaly',
  'Bill Anomaly',
];

export const FactoryAnomaliesPage: React.FC = () => {
  const { db, currentUser, setActiveView, pushToast, actions } = useApp();

  const anomalies = useMemo(
    () => (db && currentUser ? getVisibleFactoryAnomaliesForUser(db, currentUser) : []),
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

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | FactoryAnomalyCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | FactoryAnomalyStatus>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [assigneeInput, setAssigneeInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [loadingExplainId, setLoadingExplainId] = useState<string | null>(null);

  if (!db || !currentUser) return null;

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const stageMap = new Map(stages.map((s) => [s.id, s.name]));
  const categoryCounts = getAnomalyCategorySummary(anomalies);

  const filtered = anomalies.filter((a) => {
    if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
    return true;
  });

  const handleTransition = async (
    anomaly: FactoryAnomalyRecord,
    nextStatus: FactoryAnomalyStatus
  ) => {
    await actions.updateFactoryAnomaly({
      anomalyId: anomaly.id,
      status: nextStatus,
      assignedTo: editingId === anomaly.id ? assigneeInput : anomaly.assignedTo,
      resolutionNotes: editingId === anomaly.id ? notesInput : anomaly.resolutionNotes,
    });
    if (editingId === anomaly.id) {
      setEditingId(null);
    }
  };

  const handleExplainAnomaly = async (a: FactoryAnomalyRecord) => {
    setLoadingExplainId(a.id);
    try {
      const res = await fetch('/api/explain-anomaly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flag: {
            title: `${a.category}: ${a.sourceLabel}`,
            severity: a.severity,
            explanation: a.explanation,
          },
          componentName: a.sourceLabel,
          industry: 'Factory Energy & Emissions',
          stage: stageMap.get(a.stageId) ?? a.stageId,
          reportedCo2eKg: a.observedValue,
          benchmarkRange: `Expected ${a.expectedValue} ${a.unit} (${a.productionContext})`,
        }),
      });
      const data = await res.json();
      if (data.available && data.explanation) {
        setAiExplanations((prev) => ({ ...prev, [a.id]: data.explanation }));
      } else {
        setAiExplanations((prev) => ({
          ...prev,
          [a.id]: `Root Cause Checklist (${a.category}): ${a.explanation} Recommended verification steps: (1) ${a.suggestedAction} (2) Cross-verify source meter or invoice against ${a.productionContext}. (3) Document corrective action in ledger resolution notes.`,
        }));
      }
    } catch {
      pushToast({ title: 'Could not reach explanation service', type: 'warning' });
    } finally {
      setLoadingExplainId(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Category',
      'Severity',
      'Status',
      'Source',
      'Expected',
      'Observed',
      'Unit',
      'Deviation%',
      'AssignedTo',
      'Explanation',
      'ResolutionNotes',
    ].join(',');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((a) =>
      [
        a.detectionDate,
        a.category,
        a.severity,
        a.status,
        a.sourceLabel,
        a.expectedValue,
        a.observedValue,
        a.unit,
        a.percentageDeviation,
        a.assignedTo ?? '',
        a.explanation,
        a.resolutionNotes ?? '',
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CapAndTrace_Factory_Anomalies_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openCount = anomalies.filter((a) => a.status === 'Open').length;
  const investigatingCount = anomalies.filter((a) => a.status === 'Investigating').length;
  const resolvedCount = anomalies.filter((a) => a.status === 'Resolved' || a.status === 'Dismissed').length;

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
              Automated Anomaly Detection
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Factory Anomaly Detection (Categories A–F)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Z-score, baseline, production-normalized, idle-load, sensor-quality, and bill discrepancy detection with audit-trail workflow.
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Anomalies CSV</span>
        </button>
      </div>

      <CarbonSubNav />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Total Detected</p>
          <p className="text-2xl font-bold font-mono tabular-nums mt-1">{anomalies.length}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Open Alerts</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-600 mt-1">{openCount}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Investigating</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 mt-1">{investigatingCount}</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Resolved / Dismissed</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-600 mt-1">{resolvedCount}</p>
        </div>
      </div>

      {/* Category & Status Filters */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const count = cat === 'ALL' ? anomalies.length : categoryCounts[cat] ?? 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  categoryFilter === cat
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat} ({count})
              </button>
            );
          })}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | FactoryAnomalyStatus)}
          className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Statuses</option>
          <option value="Open">Open</option>
          <option value="Investigating">Investigating</option>
          <option value="Resolved">Resolved</option>
          <option value="Dismissed">Dismissed</option>
        </select>
      </div>

      {/* Anomaly Cards List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            No anomalies match the selected category and status filters.
          </div>
        ) : (
          filtered.map((a) => (
            <div
              key={a.id}
              className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        a.severity === 'Critical' || a.severity === 'High'
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : a.severity === 'Medium'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                            : 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      {a.severity}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">{a.category}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-500">{a.detectionDate}</span>
                    {a.isDemoData && (
                      <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                        DEMO
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{a.sourceLabel}</h3>
                  <p className="text-xs text-slate-500">
                    {deptMap.get(a.departmentId) ?? ''} · {stageMap.get(a.stageId) ?? ''} · {a.productionContext}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right text-xs font-mono tabular-nums">
                    <p className="text-slate-500">
                      Expected: {a.expectedValue} {a.unit}
                    </p>
                    <p className="font-bold text-rose-600 dark:text-rose-400">
                      Observed: {a.observedValue} {a.unit} ({a.percentageDeviation > 0 ? '+' : ''}
                      {a.percentageDeviation}%)
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded text-xs font-semibold ${
                      a.status === 'Resolved'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : a.status === 'Investigating'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          : a.status === 'Dismissed'
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-600'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{a.explanation}</p>
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                <strong>Suggested Action:</strong> {a.suggestedAction}
              </p>

              {(a.assignedTo || a.resolutionNotes) && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs space-y-0.5">
                  {a.assignedTo && (
                    <p>
                      <strong>Assigned To:</strong> {a.assignedTo}
                    </p>
                  )}
                  {a.resolutionNotes && (
                    <p>
                      <strong>Resolution Notes:</strong> {a.resolutionNotes}
                    </p>
                  )}
                </div>
              )}

              {aiExplanations[a.id] && (
                <div className="p-3 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line">
                  {aiExplanations[a.id]}
                </div>
              )}

              {editingId === a.id && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={assigneeInput}
                    onChange={(e) => setAssigneeInput(e.target.value)}
                    placeholder="Assign engineer / owner"
                    className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="Resolution / root-cause note"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleExplainAnomaly(a)}
                  disabled={loadingExplainId === a.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{loadingExplainId === a.id ? 'Analyzing…' : 'Root Cause Checklist'}</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (editingId === a.id) {
                        setEditingId(null);
                      } else {
                        setEditingId(a.id);
                        setAssigneeInput(a.assignedTo ?? '');
                        setNotesInput(a.resolutionNotes ?? '');
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {editingId === a.id ? 'Close Notes' : 'Assign / Add Notes'}
                  </button>
                  {a.status === 'Open' && (
                    <button
                      type="button"
                      onClick={() => handleTransition(a, 'Investigating')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white"
                    >
                      Acknowledge
                    </button>
                  )}
                  {(a.status === 'Open' || a.status === 'Investigating') && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTransition(a, 'Resolved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTransition(a, 'Dismissed')}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
