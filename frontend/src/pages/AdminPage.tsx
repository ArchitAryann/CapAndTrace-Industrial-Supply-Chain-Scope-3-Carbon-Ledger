import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AdminThresholds, IndustryTemplate, Organization } from '../types/domain';

type AdminTab = 'factors' | 'templates' | 'thresholds' | 'orgs' | 'audit';

export const AdminPage: React.FC = () => {
  const { db, actions } = useApp();
  const [tab, setTab] = useState<AdminTab>('factors');

  // New factor form
  const [fCode, setFCode] = useState('GRID_IN');
  const [fName, setFName] = useState('');
  const [fCat, setFCat] = useState('Electricity');
  const [fUnit, setFUnit] = useState('kWh');
  const [fRate, setFRate] = useState('0.65');
  const [fRegion, setFRegion] = useState('India');
  const [fSource, setFSource] = useState('CEA v20');
  const [fVersion, setFVersion] = useState('v2.0');
  const [deprecateId, setDeprecateId] = useState('');

  // Template editor state
  const [selectedTplId, setSelectedTplId] = useState('tpl-automotive');
  const [newFieldStage, setNewFieldStage] = useState('Material Production');
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldUnit, setNewFieldUnit] = useState('kg');
  const [newFieldDefaultFactor, setNewFieldDefaultFactor] = useState('ef-steel-virgin-v1');
  const [newFieldRequired, setNewFieldRequired] = useState(false);

  // Thresholds editor state
  const [thresholdsDraft, setThresholdsDraft] = useState<AdminThresholds | null>(null);

  // New Org/User state
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<Organization['type']>('supplier');
  const [orgRegion, setOrgRegion] = useState('India / Pune');
  const [orgEmail, setOrgEmail] = useState('');
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userTitle, setUserTitle] = useState('Carbon Data Lead');

  if (!db) return null;

  const activeThresholds = thresholdsDraft ?? db.thresholds;
  const activeTemplate: IndustryTemplate =
    db.industryTemplates.find((t) => t.id === selectedTplId) ?? db.industryTemplates[0];

  const handlePublishFactor = (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseFloat(fRate);
    if (!fName.trim() || Number.isNaN(rate) || rate < 0) return;
    actions.publishEmissionFactor(
      {
        code: fCode.trim().toUpperCase(),
        name: fName.trim(),
        category: fCat,
        unit: fUnit.trim(),
        kgCo2ePerUnit: rate,
        region: fRegion.trim(),
        source: fSource.trim(),
        version: fVersion.trim(),
        validFrom: new Date().toISOString().slice(0, 10),
        deprecated: false,
      },
      deprecateId || undefined
    );
    setFName('');
    setDeprecateId('');
  };

  const handleAddTemplateField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldKey.trim() || !newFieldLabel.trim()) return;
    const updated: IndustryTemplate = {
      ...activeTemplate,
      stages: activeTemplate.stages.map((st) =>
        st.stageName === newFieldStage
          ? {
              ...st,
              fields: [
                ...st.fields,
                {
                  key: newFieldKey.trim().toLowerCase().replace(/\s+/g, '_'),
                  label: newFieldLabel.trim(),
                  unit: newFieldUnit.trim(),
                  factorCategory:
                    db.emissionFactors.find((f) => f.id === newFieldDefaultFactor)?.category ??
                    'Metals',
                  defaultFactorId: newFieldDefaultFactor,
                  required: newFieldRequired,
                },
              ],
            }
          : st
      ),
    };
    actions.saveTemplate(updated);
    setNewFieldKey('');
    setNewFieldLabel('');
  };

  const handleRemoveTemplateField = (stageName: string, fieldKey: string) => {
    const updated: IndustryTemplate = {
      ...activeTemplate,
      stages: activeTemplate.stages.map((st) =>
        st.stageName === stageName
          ? { ...st, fields: st.fields.filter((f) => f.key !== fieldKey) }
          : st
      ),
    };
    actions.saveTemplate(updated);
  };

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    actions.saveThresholds(activeThresholds);
  };

  const handleCreateOrgUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !userName.trim() || !userEmail.trim()) return;
    actions.addOrgUser({
      orgName,
      orgType,
      region: orgRegion,
      contactEmail: orgEmail || userEmail,
      userName,
      userEmail,
      userTitle,
    });
    setOrgName('');
    setOrgEmail('');
    setUserName('');
    setUserEmail('');
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          Platform Governance & Calibration
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
          Admin Console
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-fit">
        {(
          [
            { id: 'factors', label: 'Emission Factors' },
            { id: 'templates', label: 'Industry Templates' },
            { id: 'thresholds', label: 'Validation & Anomaly Thresholds' },
            { id: 'orgs', label: 'Organizations & Users' },
            { id: 'audit', label: 'Activity Log & Tamper Demo' },
          ] as Array<{ id: AdminTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Emission Factors */}
      {tab === 'factors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Versioned Emission Factor Library ({db.emissionFactors.length})
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Factor Name</th>
                  <th className="py-2 px-3 font-medium">Category</th>
                  <th className="py-2 px-3 font-medium">Version</th>
                  <th className="py-2 px-3 font-medium text-right">kg CO2e / Unit</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 pl-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.emissionFactors.map((f) => (
                  <tr key={f.id} className={f.deprecated ? 'opacity-60' : ''}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900 dark:text-white">{f.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {f.code} · {f.region} · {f.source}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">{f.category}</td>
                    <td className="py-2.5 px-3 font-mono">{f.version}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                      {f.kgCo2ePerUnit} / {f.unit}
                    </td>
                    <td className="py-2.5 px-3">
                      {f.deprecated ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          Deprecated
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        onClick={() => actions.toggleFactorDeprecation(f.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {f.deprecated ? (
                          <>
                            <RotateCcw className="w-3 h-3" /> Restore
                          </>
                        ) : (
                          <>
                            <Archive className="w-3 h-3" /> Deprecate
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <form
            onSubmit={handlePublishFactor}
            className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Publish New Emission Factor Version
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">Code *</label>
                <input
                  required
                  value={fCode}
                  onChange={(e) => setFCode(e.target.value)}
                  className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Version *</label>
                <input
                  required
                  value={fVersion}
                  onChange={(e) => setFVersion(e.target.value)}
                  className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Factor Name *</label>
              <input
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                placeholder="e.g. Grid Electricity (India CEA 2027)"
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">Category</label>
                <input
                  value={fCat}
                  onChange={(e) => setFCat(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit *</label>
                <input
                  required
                  value={fUnit}
                  onChange={(e) => setFUnit(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">kg CO2e / Unit *</label>
                <input
                  required
                  type="number"
                  step="0.001"
                  min="0"
                  value={fRate}
                  onChange={(e) => setFRate(e.target.value)}
                  className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Region</label>
                <input
                  value={fRegion}
                  onChange={(e) => setFRegion(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Source Reference</label>
              <input
                value={fSource}
                onChange={(e) => setFSource(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Supersede / Deprecate Prior Factor</label>
              <select
                value={deprecateId}
                onChange={(e) => setDeprecateId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              >
                <option value="">None</option>
                {db.emissionFactors
                  .filter((f) => !f.deprecated)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.version})
                    </option>
                  ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Publish Factor Version</span>
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Industry Templates */}
      {tab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Industry Template Stages & Fields
              </h2>
              <select
                value={activeTemplate.id}
                onChange={(e) => {
                  const tpl = db.industryTemplates.find((t) => t.id === e.target.value);
                  setSelectedTplId(e.target.value);
                  if (tpl?.stages[0]) setNewFieldStage(tpl.stages[0].stageName);
                }}
                className="text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5"
              >
                {db.industryTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.industry} ({t.version})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {activeTemplate.stages.map((st) => (
                <div
                  key={st.stageName}
                  className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                    {st.stageName}
                  </p>
                  <div className="space-y-1.5">
                    {st.fields.map((f) => (
                      <div
                        key={f.key}
                        className="flex items-center justify-between text-xs bg-white dark:bg-slate-900 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <div>
                          <span className="font-medium">{f.label}</span>{' '}
                          <span className="text-slate-500 font-mono">
                            ({f.key} · {f.unit}) {f.required ? '[Required]' : '[Optional]'}
                          </span>
                        </div>
                        <button
                          onClick={() => handleRemoveTemplateField(st.stageName, f.key)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          aria-label={`Remove ${f.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <form
            onSubmit={handleAddTemplateField}
            className="lg:col-span-4 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Field to {activeTemplate.industry}
            </h2>
            <div>
              <label className="block text-xs font-medium mb-1">Stage</label>
              <select
                value={newFieldStage}
                onChange={(e) => setNewFieldStage(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {activeTemplate.stages.map((s) => (
                  <option key={s.stageName} value={s.stageName}>
                    {s.stageName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Field Label *</label>
              <input
                required
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="e.g. Compressed Air Electricity"
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">Field Key *</label>
                <input
                  required
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                  placeholder="air_kwh"
                  className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Unit *</label>
                <input
                  required
                  value={newFieldUnit}
                  onChange={(e) => setNewFieldUnit(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Default Emission Factor</label>
              <select
                value={newFieldDefaultFactor}
                onChange={(e) => setNewFieldDefaultFactor(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              >
                {db.emissionFactors
                  .filter((f) => !f.deprecated)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.unit})
                    </option>
                  ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={newFieldRequired}
                onChange={(e) => setNewFieldRequired(e.target.checked)}
              />
              <span>Required field</span>
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Template Field</span>
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Validation & Anomaly Thresholds */}
      {tab === 'thresholds' && (
        <form
          onSubmit={handleSaveThresholds}
          className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5 max-w-3xl"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Configurable Anomaly & Validation Thresholds
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes immediately affect subsequent submissions evaluated by validationEngine and anomalyEngine.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                ['infoDeviationPct', 'Info Deviation Above Benchmark (%)'],
                ['warningBelowBenchmarkPct', 'Warning Below Benchmark (%)'],
                ['criticalBelowBenchmarkPct', 'Critical Below Benchmark (%)'],
                ['highPeerDeviationPct', 'High Peer Deviation Warning (%)'],
                ['spikeVsHistoryPct', 'Historical Spike/Drop Threshold (%)'],
                ['highImpactEvidenceKg', 'Evidence Required Above (kg CO2e)'],
                ['maxUnrealisticLineCo2eKg', 'Single-Line Sanity Ceiling (kg CO2e)'],
                ['minElectricityPerOutputKwh', 'Min Electricity / Unit (kWh)'],
              ] as Array<[keyof AdminThresholds, string]>
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium mb-1">{label}</label>
                <input
                  type="number"
                  step="0.01"
                  value={activeThresholds[key]}
                  onChange={(e) =>
                    setThresholdsDraft({
                      ...activeThresholds,
                      [key]: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Thresholds</span>
          </button>
        </form>
      )}

      {/* Tab 4: Organizations & Users */}
      {tab === 'orgs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Organizations & Demo Users
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Organization</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Region</th>
                  <th className="py-2 pl-3 font-medium">Primary Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.organizations.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-semibold">{o.name}</td>
                    <td className="py-2.5 px-3 capitalize">{o.type}</td>
                    <td className="py-2.5 px-3">{o.region}</td>
                    <td className="py-2.5 pl-3 font-mono text-slate-500">{o.contactEmail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <form
            onSubmit={handleCreateOrgUser}
            className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Onboard Organization & User
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">Organization Name *</label>
                <input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Role Type</label>
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value as Organization['type'])}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                >
                  <option value="supplier">Supplier</option>
                  <option value="manufacturer">Manufacturer</option>
                  <option value="auditor">Auditor</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">Region</label>
                <input
                  value={orgRegion}
                  onChange={(e) => setOrgRegion(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Org Email</label>
                <input
                  type="email"
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1">User Full Name *</label>
                <input
                  required
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">User Email *</label>
                <input
                  required
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Title</label>
              <input
                value={userTitle}
                onChange={(e) => setUserTitle(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Organization & User</span>
            </button>
          </form>
        </div>
      )}

      {/* Tab 5: Audit Logs & Tamper Demo */}
      {tab === 'audit' && (
        <div className="space-y-6">
          {/* Tamper Demo Tool */}
          <section className="p-5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-rose-950 dark:text-rose-200">
                  Tamper Demo (Integrity Failure Simulation)
                </h2>
                <p className="text-xs text-rose-800 dark:text-rose-300 mt-0.5 max-w-2xl">
                  Directly alters a stored ledger event payload in localStorage without updating its SHA-256 hashes. Switch to the Auditor role and run &ldquo;Verify Integrity&rdquo; in Ledger Explorer to observe exact broken-event detection.
                </p>
              </div>
            </div>
            <button
              onClick={actions.triggerTamperDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white shrink-0"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Tamper Stored Ledger Payload</span>
            </button>
          </section>

          {/* System Audit Logs */}
          <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              System Activity Log (audit_logs · {db.auditLogs.length})
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Timestamp</th>
                  <th className="py-2 px-3 font-medium">Actor</th>
                  <th className="py-2 px-3 font-medium">Action</th>
                  <th className="py-2 pl-3 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {db.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-3 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{log.action}</td>
                    <td className="py-2.5 pl-3 text-slate-700 dark:text-slate-300">
                      {log.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
};
