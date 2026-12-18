import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { PageInfoButton, PageInfoPanel } from '../components/PageInfoPanel';
import { useApp } from '../context/AppContext';
import { rollupBatchEmissions } from '../services/rollupEngine';

export const PublicPassportPage: React.FC = () => {
  const { db, passportToken, exitPublicPassport, openPublicPassport } = useApp();
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);

  const matched = useMemo(() => {
    if (!db || !passportToken) return null;
    const batch = db.batches.find((b) => b.traceabilityToken === passportToken);
    if (!batch) return null;
    const product = db.products.find((p) => p.id === batch.productId);
    if (!product) return null;
    const rollup = rollupBatchEmissions(
      batch,
      product,
      db.components,
      db.bomEdges,
      db.submissions,
      db.organizations
    );
    const materialCategories = Array.from(
      new Set(
        db.components
          .filter((c) => c.batchId === batch.id && c.materialType)
          .map((c) => c.materialType)
      )
    );
    return { batch, product, rollup, materialCategories };
  }, [db, passportToken]);

  if (!db) return null;

  if (!matched) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
          <div className="flex justify-end -mt-1 -mr-1">
            <PageInfoButton
              onClick={() => setInfoPanelOpen((prev) => !prev)}
              isOpen={infoPanelOpen}
            />
          </div>
          <h1 className="text-lg font-bold">Product Passport Not Found</h1>
          <p className="text-xs text-slate-500">
            No batch matched traceability token &ldquo;{passportToken}&rdquo;.
          </p>
          <button
            onClick={exitPublicPassport}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
          >
            Return to CapAndTrace
          </button>
        </div>
        <PageInfoPanel
          isOpen={infoPanelOpen}
          onClose={() => setInfoPanelOpen(false)}
          guideKey="public-passport"
        />
      </div>
    );
  }

  const { batch, product, rollup, materialCategories } = matched;

  let verificationStatus: 'Verified' | 'Partially verified' | 'Unverified' = 'Unverified';
  if (
    rollup.completenessPct === 100 &&
    rollup.approvedNodesCount === rollup.assignedNodesCount &&
    rollup.criticalAnomaliesCount === 0
  ) {
    verificationStatus = 'Verified';
  } else if (rollup.reportedNodesCount > 0) {
    verificationStatus = 'Partially verified';
  }

  const currentUrl = `${window.location.origin}/passport/${batch.traceabilityToken}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={exitPublicPassport}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Workspace</span>
          </button>
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Public Digital Product Passport
            </span>
            <PageInfoButton
              onClick={() => setInfoPanelOpen((prev) => !prev)}
              isOpen={infoPanelOpen}
            />
          </div>
        </div>

        <article className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {product.industry} · Batch {batch.batchCode}
              </p>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {product.name}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Report Date: {batch.productionDate} · Declared Unit Mass: {product.massKg} kg
              </p>
            </div>
            <div className="p-2.5 bg-white rounded-xl border border-slate-200 shrink-0 self-start">
              <QRCodeSVG value={currentUrl} size={84} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Product Carbon Intensity
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {rollup.intensityKgCo2ePerKg.toFixed(3)} kg CO2e/kg
              </p>
              <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                {rollup.totalCo2eKg.toFixed(1)} kg CO2e per {product.unit}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verification Status
              </p>
              <div className="mt-2 flex items-center gap-2">
                {verificationStatus === 'Verified' && (
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Verified</span>
                  </span>
                )}
                {verificationStatus === 'Partially verified' && (
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-5 h-5" />
                    <span>Partially verified ({rollup.completenessPct}% BOM reported)</span>
                  </span>
                )}
                {verificationStatus === 'Unverified' && (
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-400">
                    <Clock className="w-5 h-5" />
                    <span>Unverified</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Material Categories Declared
            </h2>
            <p className="text-sm text-slate-800 dark:text-slate-200">
              {materialCategories.join(' · ')}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p>
              This public passport discloses aggregated carbon intensity and verification state only. Confidential supplier identities, commercial pricing, and proprietary process parameters are excluded.
            </p>
          </div>
        </article>

        {/* Quick switch between public batches */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          <span className="text-slate-500">Switch public batch:</span>
          {db.batches.map((b) => (
            <button
              key={b.id}
              onClick={() => openPublicPassport(b.traceabilityToken)}
              className={`px-2.5 py-1 rounded-md border ${
                b.id === batch.id
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 font-semibold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {b.batchCode}
            </button>
          ))}
        </div>
      </div>

      <PageInfoPanel
        isOpen={infoPanelOpen}
        onClose={() => setInfoPanelOpen(false)}
        guideKey="public-passport"
      />
    </div>
  );
};
