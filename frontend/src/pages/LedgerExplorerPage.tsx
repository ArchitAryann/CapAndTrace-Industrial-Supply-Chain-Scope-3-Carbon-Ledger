import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { verifyLedgerIntegrity } from '../services/ledgerService';
import { getVisibleLedgerEventsForUser } from '../services/repository';
import type { LedgerVerificationResult } from '../types/domain';

export const LedgerExplorerPage: React.FC = () => {
  const { db, currentUser, selectedBatchId, pushToast } = useApp();
  const [batchFilter, setBatchFilter] = useState<'all' | 'active'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [verification, setVerification] = useState<LedgerVerificationResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  const isSupplier = currentUser?.role === 'supplier';

  const events = useMemo(() => {
    if (!db || !currentUser) return [];
    const sorted = [...getVisibleLedgerEventsForUser(db, currentUser)].sort(
      (a, b) => b.sequence - a.sequence
    );
    if (batchFilter === 'active') {
      return sorted.filter((e) => e.batchId === selectedBatchId);
    }
    return sorted;
  }, [db, currentUser, batchFilter, selectedBatchId]);

  if (!db || !currentUser) return null;

  const compMap = new Map(db.components.map((c) => [c.id, c]));
  const batchMap = new Map(db.batches.map((b) => [b.id, b]));
  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));

  const verificationMap = new Map(
    verification?.details.map((d) => [d.eventId, d]) ?? []
  );

  const handleVerifyIntegrity = async () => {
    setVerifying(true);
    const res = await verifyLedgerIntegrity(db.ledgerEvents);
    setVerification(res);
    setVerifying(false);
    pushToast({
      title: res.isValid ? 'Ledger Integrity Verified' : 'Integrity Check Failed',
      message: res.isValid
        ? `All ${res.totalEvents} SHA-256 hash-chained events verified.`
        : `Tampering detected on ${res.brokenCount} event(s). First broken: ${res.firstBrokenEventId}.`,
      type: res.isValid ? 'success' : 'error',
    });
  };

  const copyHash = (hash: string, label: string) => {
    navigator.clipboard?.writeText(hash);
    pushToast({ title: `${label} copied`, message: hash.slice(0, 24) + '…', type: 'info' });
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Append-Only Cryptographic Audit Trail · Web Crypto SHA-256
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Immutable Carbon Ledger Explorer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Every submission, correction, approval, and lock event is hash-chained. Corrections append new events; history is never mutated.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <button
              onClick={() => setBatchFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                batchFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All Events
            </button>
            <button
              onClick={() => setBatchFilter('active')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                batchFilter === 'active'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Active Batch
            </button>
          </div>

          <button
            onClick={handleVerifyIntegrity}
            disabled={verifying}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{verifying ? 'Verifying SHA-256…' : 'Verify Integrity'}</span>
          </button>
        </div>
      </div>

      {/* Verification Banner */}
      {verification && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            verification.isValid
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start gap-3">
            {verification.isValid ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertOctagon className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="text-xs">
              <p className="font-bold text-sm">
                {verification.isValid
                  ? `Chain Integrity Passed (${verification.validCount}/${verification.totalEvents} events verified)`
                  : `Chain Integrity Failed (${verification.brokenCount} broken event(s) detected)`}
              </p>
              <p className="mt-0.5 opacity-90">
                {verification.isValid
                  ? `Recomputed canonical SHA-256 payload hashes and previousEventHash pointers match stored digests at ${new Date(verification.verifiedAt).toLocaleTimeString()}.`
                  : `Mismatch isolated starting at event ${verification.firstBrokenEventId}. Compare expected vs stored hashes below.`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Event Chain Timeline */}
      <div className="space-y-3">
        {events.map((evt, idx) => {
          const check = verificationMap.get(evt.eventId);
          const comp = compMap.get(evt.componentId);
          const batch = batchMap.get(evt.batchId);
          const supOrg = orgMap.get(evt.supplierId);
          const isExpanded = expandedIds.has(evt.eventId);

          // Supplier isolation: hide other suppliers' confidential payload details
          const canViewPayload =
            !isSupplier || evt.supplierId === currentUser.organizationId;

          return (
            <div key={evt.eventId} className="relative">
              <div
                className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-colors ${
                  check && !check.valid
                    ? 'border-rose-400 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/20'
                    : check && check.valid
                      ? 'border-emerald-300 dark:border-emerald-800'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                      #{evt.sequence}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {evt.eventType}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {batch?.batchCode ?? evt.batchId} ·{' '}
                          {canViewPayload ? comp?.name ?? evt.componentId : 'Protected BOM Node'}
                        </span>
                        {check && (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              check.valid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {check.valid ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                              </>
                            ) : (
                              <>
                                <AlertOctagon className="w-3.5 h-3.5" /> Broken Hash
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Actor: {canViewPayload ? evt.actorName : 'Supply Chain Partner'} (
                        {canViewPayload ? supOrg?.name ?? evt.supplierId : 'Masked Org'}) ·{' '}
                        {new Date(evt.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleExpand(evt.eventId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white self-start md:self-center shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                    <span>{isExpanded ? 'Hide Proof' : 'Inspect Hashes & Payload'}</span>
                  </button>
                </div>

                {/* Hash Strip */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono">
                  <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded">
                    <span className="text-slate-500 shrink-0">Event:</span>
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {evt.eventHash}
                    </span>
                    <button
                      onClick={() => copyHash(evt.eventHash, 'Event Hash')}
                      aria-label="Copy event hash"
                      className="text-slate-400 hover:text-emerald-600 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded">
                    <span className="text-slate-500 shrink-0">Payload:</span>
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {evt.payloadHash}
                    </span>
                    <button
                      onClick={() => copyHash(evt.payloadHash, 'Payload Hash')}
                      aria-label="Copy payload hash"
                      className="text-slate-400 hover:text-emerald-600 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded">
                    <span className="text-slate-500 shrink-0">Prev:</span>
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {evt.previousEventHash}
                    </span>
                    <button
                      onClick={() => copyHash(evt.previousEventHash, 'Previous Hash')}
                      aria-label="Copy previous hash"
                      className="text-slate-400 hover:text-emerald-600 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {check && !check.valid && (
                  <div className="mt-3 p-3 rounded-lg bg-rose-100/80 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 space-y-1">
                    <p className="font-semibold">{check.failureReason}</p>
                    <p className="font-mono text-[11px] break-all">
                      Expected Payload Hash: {check.expectedPayloadHash}
                    </p>
                    <p className="font-mono text-[11px] break-all">
                      Stored Payload Hash:   {check.actualPayloadHash}
                    </p>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-3 p-3 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto">
                    {canViewPayload ? (
                      <pre>{JSON.stringify(evt.payload, null, 2)}</pre>
                    ) : (
                      <p className="text-slate-400">
                        Payload redacted under supplier data isolation policy. Hash commitment remains publicly verifiable.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {idx < events.length - 1 && (
                <div className="flex justify-center py-1 text-slate-300 dark:text-slate-700">
                  <Link2 className="w-4 h-4" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
