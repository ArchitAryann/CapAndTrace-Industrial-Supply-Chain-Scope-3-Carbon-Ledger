import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileCheck,
  HelpCircle,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { explainAnomaly } from '../services/anomalyEngine';
import { getVisibleSubmissionsForUser } from '../services/repository';
import { SeverityBadge, StatusBadge } from '../components/StatusBadge';
import type { AnomalyFlag, Submission, SubmissionStatus } from '../types/domain';

type QueueFilter = 'all' | 'pending' | 'anomalies' | 'approved' | 'correction';

export const ReviewQueuePage: React.FC = () => {
  const { db, currentUser, selectedBatchId, setActiveView, actions } = useApp();
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [batchScopeOnly, setBatchScopeOnly] = useState(false);
  const [selectedSubId, setSelectedSubId] = useState<string>('');
  const [reviewComment, setReviewComment] = useState('');
  const [aiExplanations, setAiExplanations] = useState<
    Record<string, { source: 'gemini' | 'deterministic'; text: string; loading?: boolean }>
  >({});

  const isAuditor = currentUser?.role === 'auditor';

  const submissions = useMemo(() => {
    if (!db || !currentUser) return [];
    let list = [...getVisibleSubmissionsForUser(db, currentUser)].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
    if (batchScopeOnly) {
      list = list.filter((s) => s.batchId === selectedBatchId);
    }
    if (filter === 'pending') {
      list = list.filter((s) => s.status === 'Submitted' || s.status === 'Under Review');
    } else if (filter === 'anomalies') {
      list = list.filter((s) => s.anomalyResult.flagged);
    } else if (filter === 'approved') {
      list = list.filter((s) => s.status === 'Approved' || s.status === 'Locked');
    } else if (filter === 'correction') {
      list = list.filter((s) => s.status === 'Needs Correction' || s.status === 'Rejected');
    }
    return list;
  }, [db, currentUser, batchScopeOnly, selectedBatchId, filter]);

  const activeSub: Submission | null = useMemo(() => {
    if (submissions.length === 0) return null;
    return submissions.find((s) => s.id === selectedSubId) ?? submissions[0];
  }, [submissions, selectedSubId]);

  if (!db || !currentUser) return null;

  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));
  const compMap = new Map(db.components.map((c) => [c.id, c]));
  const batchMap = new Map(db.batches.map((b) => [b.id, b]));
  const prodMap = new Map(db.products.map((p) => [p.id, p]));

  const activeComp = activeSub ? compMap.get(activeSub.componentId) : undefined;
  const activeBatch = activeSub ? batchMap.get(activeSub.batchId) : undefined;
  const activeProd = activeBatch ? prodMap.get(activeBatch.productId) : undefined;
  const activeOrg = activeSub ? orgMap.get(activeSub.supplierOrgId) : undefined;

  const handleExplainFlag = async (flag: AnomalyFlag) => {
    if (!activeSub || !activeComp || !activeProd) return;
    setAiExplanations((prev) => ({
      ...prev,
      [flag.id]: { source: 'deterministic', text: '', loading: true },
    }));
    const res = await explainAnomaly(flag, {
      componentName: activeComp.name,
      industry: activeProd.industry,
      stage: activeSub.stage,
      reportedCo2eKg: activeSub.totalCo2eKg,
    });
    setAiExplanations((prev) => ({
      ...prev,
      [flag.id]: { source: res.source, text: res.text, loading: false },
    }));
  };

  const handleTransition = async (nextStatus: SubmissionStatus) => {
    if (!activeSub) return;
    if (
      (nextStatus === 'Needs Correction' || nextStatus === 'Rejected') &&
      !reviewComment.trim()
    ) {
      return;
    }
    const ok = await actions.transitionStatus(
      activeSub.id,
      nextStatus,
      reviewComment.trim() || `Status updated to ${nextStatus}`
    );
    if (ok) {
      setReviewComment('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {isAuditor ? 'Read-Only Assurance & Lineage Inspection' : 'Approval Workflow & Anomaly Resolution'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            {isAuditor ? 'Audit Review & Anomaly Evidence' : 'Manufacturer Review Queue'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveView('factory-anomalies')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Factory &amp; Sensor Anomalies</span>
          </button>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={batchScopeOnly}
            onChange={(e) => setBatchScopeOnly(e.target.checked)}
            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
            <span>Filter to active batch only</span>
          </label>
        </div>
      </div>

      {/* Filter Segmented Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'all', label: 'All Submissions' },
            { id: 'pending', label: 'Pending Review' },
            { id: 'anomalies', label: 'Anomalies Flagged' },
            { id: 'correction', label: 'Needs Correction' },
            { id: 'approved', label: 'Approved / Locked' },
          ] as Array<{ id: QueueFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List */}
        <section className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden h-fit">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Submissions ({submissions.length})
          </div>
          {submissions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No submissions match the selected filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[70vh] overflow-y-auto">
              {submissions.map((sub) => {
                const comp = compMap.get(sub.componentId);
                const batch = batchMap.get(sub.batchId);
                const org = orgMap.get(sub.supplierOrgId);
                const isSelected = activeSub?.id === sub.id;

                return (
                  <button
                    key={sub.id}
                    onClick={() => setSelectedSubId(sub.id)}
                    className={`w-full text-left p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/25' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {comp?.name ?? sub.componentId}
                      </span>
                      <StatusBadge status={sub.status} />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-2">
                      <span>{org?.name}</span>
                      <span>·</span>
                      <span>{batch?.batchCode}</span>
                      <span>·</span>
                      <span>Rev {sub.revision}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {sub.totalCo2eKg.toFixed(2)} kg CO2e
                      </span>
                      <div className="flex items-center gap-2">
                        {sub.anomalyResult.flagged && sub.anomalyResult.highestSeverity && (
                          <SeverityBadge severity={sub.anomalyResult.highestSeverity} />
                        )}
                        <span className="text-[11px] font-mono tabular-nums text-slate-500">
                          DQ {sub.dataQualityScore}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Panel */}
        <section className="lg:col-span-7 space-y-4">
          {!activeSub ? (
            <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
              Select a submission to inspect calculation traces, validation, and anomaly flags.
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {activeComp?.name ?? activeSub.componentId}
                    </h2>
                    <StatusBadge status={activeSub.status} />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeOrg?.name} · {activeProd?.name} ({activeBatch?.batchCode}) · Stage:{' '}
                    {activeSub.stage} · Rev {activeSub.revision}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {activeSub.totalCo2eKg.toFixed(2)} kg CO2e
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeSub.dataSource} · Output {activeSub.productionOutputUnits}{' '}
                    {activeSub.productionOutputUnit}
                  </p>
                </div>
              </div>

              {/* Data Quality Score Breakdown */}
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Data-Quality Score
                  </span>
                  <span className="font-mono tabular-nums">{activeSub.dataQualityScore} / 100</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div>
                    <span className="text-slate-500">Source:</span>{' '}
                    <strong>
                      {activeSub.dataQualityBreakdown.sourceScore}/
                      {activeSub.dataQualityBreakdown.sourceMax}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Evidence:</span>{' '}
                    <strong>
                      {activeSub.dataQualityBreakdown.evidenceScore}/
                      {activeSub.dataQualityBreakdown.evidenceMax}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Recency:</span>{' '}
                    <strong>
                      {activeSub.dataQualityBreakdown.recencyScore}/
                      {activeSub.dataQualityBreakdown.recencyMax}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Validation:</span>{' '}
                    <strong>
                      {activeSub.dataQualityBreakdown.validationScore}/
                      {activeSub.dataQualityBreakdown.validationMax}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Anomaly Flags */}
              {activeSub.anomalyResult.flagged && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Abnormal-Emissions Flags ({activeSub.anomalyResult.flags.length})</span>
                  </h3>
                  {activeSub.anomalyResult.flags.map((flag) => {
                    const explain = aiExplanations[flag.id];
                    return (
                      <div
                        key={flag.id}
                        className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {flag.title}
                          </span>
                          <SeverityBadge severity={flag.severity} />
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {flag.explanation}
                        </p>
                        <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                          Observed: {flag.metricObserved} · {flag.benchmarkContext}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            onClick={() => handleExplainFlag(flag)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
                          >
                            <HelpCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              {explain?.loading ? 'Analyzing…' : 'Explain this flag'}
                            </span>
                          </button>

                          {!isAuditor && (
                            <button
                              disabled={flag.evidenceRequested}
                              onClick={() =>
                                actions.requestEvidence(
                                  activeSub.id,
                                  flag.id,
                                  `Please upload supporting evidence for "${flag.title}" (${flag.metricObserved}).`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                              <span>
                                {flag.evidenceRequested ? 'Evidence Requested' : 'Request Evidence'}
                              </span>
                            </button>
                          )}
                        </div>

                        {explain && !explain.loading && explain.text && (
                          <div className="mt-2 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                              {explain.source === 'gemini'
                                ? 'AI Verification Guidance'
                                : 'Automated Verification Guidance'}
                            </p>
                            {explain.text}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Validation Checks */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Validation Engine Checks
                </h3>
                {activeSub.validationResult.issues.length === 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Passed all unit, mass-balance, factor-version, and completeness rules.</span>
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {activeSub.validationResult.issues.map((iss, idx) => (
                      <li
                        key={idx}
                        className="text-xs p-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
                      >
                        [{iss.code}] {iss.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Calculation Traces */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Step-by-Step Calculation Trace
                </h3>
                <div className="space-y-1.5">
                  {activeSub.lines.map((line) => (
                    <div
                      key={line.id}
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                        <span>{line.label}</span>
                        <span className="font-mono tabular-nums">{line.co2eKg.toFixed(2)} kg CO2e</span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {line.calculationTrace}
                      </p>
                    </div>
                  ))}
                  {activeSub.gasCo2eKg > 0 && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>Direct Gas / Refrigerant (GWP)</span>
                        <span className="font-mono tabular-nums">
                          {activeSub.gasCo2eKg.toFixed(2)} kg CO2e
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Evidence List */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Supporting Evidence ({activeSub.evidence.length})
                </h3>
                {activeSub.evidence.length === 0 ? (
                  <p className="text-xs text-slate-500">No evidence documents attached.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
                    {activeSub.evidence.map((evd) => (
                      <div key={evd.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium truncate">{evd.fileName}</p>
                            <p className="text-[11px] font-mono text-slate-500 truncate">
                              {(evd.fileSizeBytes / 1024).toFixed(1)} KB · SHA-256:{' '}
                              {evd.simulatedSha256.slice(0, 20)}…
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manufacturer Approval Actions */}
              {!isAuditor && activeSub.status !== 'Locked' && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Reviewer Comment (required for Request Correction or Reject)
                    </label>
                    <input
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Enter audit note, correction instructions, or approval confirmation..."
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeSub.status === 'Submitted' && (
                      <button
                        onClick={() => handleTransition('Under Review')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Mark Under Review</span>
                      </button>
                    )}

                    {(activeSub.status === 'Submitted' || activeSub.status === 'Under Review') && (
                      <>
                        <button
                          onClick={() => handleTransition('Approved')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          disabled={!reviewComment.trim()}
                          onClick={() => handleTransition('Needs Correction')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Request Correction</span>
                        </button>
                        <button
                          disabled={!reviewComment.trim()}
                          onClick={() => handleTransition('Rejected')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {activeSub.status === 'Approved' && (
                      <button
                        onClick={() => handleTransition('Locked')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Seal & Lock Record</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeSub.status === 'Locked' && (
                <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    This record is permanently Locked and sealed in the SHA-256 ledger. No further edits are permitted.
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
