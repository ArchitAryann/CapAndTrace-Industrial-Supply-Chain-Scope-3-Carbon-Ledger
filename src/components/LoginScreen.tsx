import React from 'react';
import {
  ArrowRight,
  Compass,
  Factory,
  QrCode,
  ShieldCheck,
  Sliders,
  Truck,
  Moon,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Role } from '../types/domain';

const ROLE_META: Record<
  Role,
  { label: string; summary: string; icon: React.ReactNode }
> = {
  manufacturer: {
    label: 'Manufacturer',
    summary: 'Create products & BOMs, review submissions, run scenarios, export reports',
    icon: <Factory className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
  },
  supplier: {
    label: 'Supplier',
    summary: 'View own assignments only, submit activity data & evidence, resolve corrections',
    icon: <Truck className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  auditor: {
    label: 'Auditor',
    summary: 'Read-only lineage, calculation traces, anomaly reviews, SHA-256 integrity checks',
    icon: <ShieldCheck className="w-5 h-5 text-sky-600 dark:text-sky-400" />,
  },
  admin: {
    label: 'Admin',
    summary: 'Manage versioned emission factors, industry templates, thresholds & tamper demo',
    icon: <Sliders className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
  },
  public: {
    label: 'Public Viewer',
    summary: 'Scan QR product passport with non-confidential carbon intensity only',
    icon: <QrCode className="w-5 h-5 text-slate-600 dark:text-slate-400" />,
  },
};

export const LoginScreen: React.FC = () => {
  const { db, loginAsUser, openPublicPassport, startTour, darkMode, toggleDarkMode } = useApp();

  if (!db) return null;

  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            CapAndTrace
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={startTour}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4" />
              <span>Start Guided Tour</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        <div className="max-w-3xl mb-10">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-2">
            Industrial Supply Chain Scope 3 Carbon Ledger
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance mb-3">
            Measure, verify, and trace product carbon footprints from tier-N extraction to finished batch
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Select a demo role below to enter the workspace. Suppliers only see their own assigned BOM nodes; all submissions, corrections, and approvals are sealed in a Web Crypto SHA-256 hash chain.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
          {db.users.map((user) => {
            const org = orgMap.get(user.organizationId);
            const meta = ROLE_META[user.role];
            return (
              <button
                key={user.id}
                onClick={() => loginAsUser(user.id)}
                className="group text-left p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-500 transition-colors flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                      {meta.icon}
                    </div>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {meta.label}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-0.5">
                    {user.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    {org?.name} · {org?.region}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {meta.summary}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <span>Enter as {meta.label}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>

        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
              Public QR Product Passport (No Login Required)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Inspect public non-confidential carbon intensity and verification status for any product batch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => openPublicPassport('pass-ev-2026-b01')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>EV Chassis (EV-2026-B01)</span>
            </button>
            <button
              onClick={() => openPublicPassport('pass-food-2026-b01')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Tomato Sauce (FOOD-2026-B01)</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
