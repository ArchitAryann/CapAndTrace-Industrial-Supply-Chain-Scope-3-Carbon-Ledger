import React from 'react';
import { Database, Layers, Lock, Server, ShieldCheck } from 'lucide-react';

export const ArchitecturePage: React.FC = () => {
  const endpoints = [
    {
      method: 'GET / POST',
      path: '/api/v1/products',
      service: 'repository.ts -> createProductAndInitialBatch()',
      desc: 'Create products bound to versioned Industry Templates and initialize BOM root nodes.',
    },
    {
      method: 'GET / POST / PATCH',
      path: '/api/v1/batches/:id/bom',
      service: 'repository.ts -> addOrUpdateBomComponent(), deleteBomComponent()',
      desc: 'Manage hierarchical BOM trees, mass-balance constraints, and supplier invitations.',
    },
    {
      method: 'POST',
      path: '/api/v1/submissions',
      service: 'calculationEngine.ts + validationEngine.ts + anomalyEngine.ts',
      desc: 'Compute CO2e = activity × pinned factor + GWP gases, validate rules, detect anomalies, and score data quality (0–100).',
    },
    {
      method: 'GET',
      path: '/api/v1/batches/:id/rollup',
      service: 'rollupEngine.ts -> rollupBatchEmissions()',
      desc: 'Recursively sum own-stage + child BOM emissions, calculate intensity (kg CO2e/kg), and compute stage/supplier/hotspot breakdowns.',
    },
    {
      method: 'POST',
      path: '/api/v1/submissions/:id/transition',
      service: 'workflowService.ts -> transitionSubmissionStatus()',
      desc: 'Enforce Draft -> Submitted -> Under Review -> Needs Correction/Approved/Rejected -> Locked state machine.',
    },
    {
      method: 'GET / POST',
      path: '/api/v1/ledger/verify',
      service: 'ledgerService.ts -> verifyLedgerIntegrity()',
      desc: 'Recompute canonical JSON SHA-256 payload and event hash chains across append-only carbon_events.',
    },
    {
      method: 'POST',
      path: '/api/v1/scenarios/simulate',
      service: 'reportService.ts -> simulateScenario()',
      desc: 'Clone batch activity lines, substitute factors/transport/waste/suppliers, and return before/after BOM deltas.',
    },
    {
      method: 'GET',
      path: '/api/v1/passports/:token',
      service: 'PublicPassportPage.tsx',
      desc: 'Unauthenticated QR passport endpoint exposing only product name, carbon intensity, material categories, and verification state.',
    },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          System Design & Production Migration Blueprint
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
          About CapAndTrace — Service Layer & Production Architecture
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          This interactive prototype implements all core Scope 3 calculation, validation, anomaly detection, workflow, and SHA-256 ledger logic inside pure TypeScript modules under <code className="font-mono text-xs">frontend/src/services</code> backed by an in-memory + <code className="font-mono text-xs">localStorage</code> repository and <code className="font-mono text-xs">database/seeds/seed.ts</code>.
        </p>
      </div>

      {/* Prototype -> Production Stack Mapping */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold">Frontend (React → Next.js)</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Prototype React + Tailwind SPA maps directly to Next.js App Router with SSR for public <code className="font-mono">/passport/[token]</code> pages and role-gated client workspaces.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Server className="w-5 h-5 text-teal-600 dark:text-teal-400" />
          <h2 className="text-sm font-semibold">Services → NestJS / FastAPI</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Pure domain engines (<code className="font-mono">calculationEngine</code>, <code className="font-mono">rollupEngine</code>, <code className="font-mono">validationEngine</code>, <code className="font-mono">anomalyEngine</code>) port 1:1 into NestJS services or FastAPI workers.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Database className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <h2 className="text-sm font-semibold">Storage → PostgreSQL + Redis</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <code className="font-mono">localStorage</code> store maps to PostgreSQL (relational BOM adjacency + append-only <code className="font-mono">carbon_events</code> table with DB triggers blocking UPDATE/DELETE) plus Redis for rollup caching.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <Lock className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-sm font-semibold">Evidence → S3 + KMS Signing</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Simulated evidence file hashes map to pre-signed S3 object uploads with server-side SHA-256 verification and optional KMS/HSM anchoring of batch root hashes.
          </p>
        </div>
      </div>

      {/* REST API Mapping Table */}
      <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Service-to-REST API Contract (/api/v1/*)
          </h2>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3 font-medium">Method</th>
              <th className="py-2 px-3 font-medium">REST Endpoint</th>
              <th className="py-2 px-3 font-medium">Prototype Service Implementation</th>
              <th className="py-2 pl-3 font-medium">Responsibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {endpoints.map((ep) => (
              <tr key={ep.path}>
                <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  {ep.method}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">{ep.path}</td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {ep.service}
                </td>
                <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-400">{ep.desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
