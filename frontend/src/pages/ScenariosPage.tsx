import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GitBranch, Plus, Save, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getVisibleBatchesForUser } from '../services/repository';
import { buildSavedScenario, simulateScenario } from '../services/reportService';
import type { ScenarioAdjustment } from '../types/domain';

export const ScenariosPage: React.FC = () => {
  const { db, currentUser, selectedBatchId, actions } = useApp();

  const [adjustments, setAdjustments] = useState<ScenarioAdjustment[]>([]);
  const [scenarioName, setScenarioName] = useState('Recycled Steel + Renewable Power Pathway');
  const [scenarioNotes, setScenarioNotes] = useState('');

  // Quick builder state
  const [targetCompId, setTargetCompId] = useState('');
  const [adjType, setAdjType] = useState<ScenarioAdjustment['adjustmentType']>('switch_factor');
  const [newFactorId, setNewFactorId] = useState('ef-steel-recycled-v1');
  const [wastePct, setWastePct] = useState('30');
  const [newSupplierId, setNewSupplierId] = useState('');

  const visibleBatches = useMemo(
    () => (db && currentUser ? getVisibleBatchesForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const batch = useMemo(
    () => visibleBatches.find((b) => b.id === selectedBatchId) ?? visibleBatches[0] ?? null,
    [visibleBatches, selectedBatchId]
  );

  const product = useMemo(
    () => (db && batch ? db.products.find((p) => p.id === batch.productId) ?? null : null),
    [db, batch]
  );

  const batchComponents = useMemo(
    () => (db && batch ? db.components.filter((c) => c.batchId === batch.id) : []),
    [db, batch]
  );

  const simulation = useMemo(() => {
    if (!db || !batch || !product) return null;
    return simulateScenario({
      batch,
      product,
      components: db.components,
      bomEdges: db.bomEdges,
      submissions: db.submissions,
      organizations: db.organizations,
      factors: db.emissionFactors,
      adjustments,
    });
  }, [db, batch, product, adjustments]);

  if (!db || !currentUser) return null;
  if (!batch || !product || !simulation) {
    return (
      <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
        <GitBranch className="w-6 h-6 text-slate-400 mx-auto" />
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          No product batch available for scenario simulation
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Create or select a product batch under BOM Emissions to simulate factor and transport reductions.
        </p>
      </div>
    );
  }

  const effectiveTargetCompId = targetCompId || batchComponents[0]?.id || '';
  const suppliers = db.organizations.filter((o) => o.type === 'supplier');

  const addAdjustment = () => {
    const comp = batchComponents.find((c) => c.id === effectiveTargetCompId);
    if (!comp) return;
    const factor = db.emissionFactors.find((f) => f.id === newFactorId);
    const sup = suppliers.find((s) => s.id === newSupplierId);

    let description = '';
    if (adjType === 'switch_factor' || adjType === 'switch_transport') {
      description = `Switch emission factor to ${factor?.name ?? newFactorId} (${factor?.kgCo2ePerUnit ?? ''} kg CO2e/${factor?.unit ?? ''})`;
    } else if (adjType === 'reduce_waste') {
      description = `Reduce activity/waste volume by ${wastePct}%`;
    } else {
      description = `Switch supplier to ${sup?.name ?? 'alternate partner'}`;
    }

    const item: ScenarioAdjustment = {
      id: `adj-${Date.now()}`,
      componentId: comp.id,
      componentName: comp.name,
      adjustmentType: adjType,
      description,
      targetLineFieldKey:
        adjType === 'switch_factor' && factor?.category === 'Electricity'
          ? 'electricity_kwh'
          : adjType === 'switch_factor' && factor?.category === 'Metals'
            ? factor.unit === 'kg' && comp.name.toLowerCase().includes('alum')
              ? 'aluminium_kg'
              : 'steel_kg'
            : undefined,
      newFactorId: adjType === 'switch_factor' || adjType === 'switch_transport' ? newFactorId : undefined,
      reductionPct: adjType === 'reduce_waste' ? parseFloat(wastePct) || 0 : undefined,
      newSupplierOrgId: adjType === 'switch_supplier' ? newSupplierId || suppliers[0]?.id : undefined,
    };

    setAdjustments((prev) => [...prev, item]);
  };

  const applyPresetRecycledSteelAndSolar = () => {
    const steelComp = batchComponents.find((c) => c.name.toLowerCase().includes('steel') || c.stage === 'Material Production');
    const assemblyComp = batchComponents.find((c) => c.isManufacturerOwnStage || c.parentId === null);
    const transportComp = batchComponents.find((c) => c.stage.toLowerCase().includes('transport'));
    const next: ScenarioAdjustment[] = [];
    if (steelComp) {
      next.push({
        id: `adj-pre-1`,
        componentId: steelComp.id,
        componentName: steelComp.name,
        adjustmentType: 'switch_factor',
        description: 'Virgin Steel (2.0) -> Recycled EAF Steel (0.6)',
        targetLineFieldKey: 'steel_kg',
        newFactorId: 'ef-steel-recycled-v1',
      });
    }
    if (assemblyComp) {
      next.push({
        id: `adj-pre-2`,
        componentId: assemblyComp.id,
        componentName: assemblyComp.name,
        adjustmentType: 'switch_factor',
        description: 'Grid India (0.7) -> Solar PPA Electricity (0.04)',
        targetLineFieldKey: 'electricity_kwh',
        newFactorId: 'ef-elec-re-v1',
      });
    }
    if (transportComp) {
      next.push({
        id: `adj-pre-3`,
        componentId: transportComp.id,
        componentName: transportComp.name,
        adjustmentType: 'switch_transport',
        description: 'Road Freight (0.10) -> Electric Rail Freight (0.03)',
        newFactorId: 'ef-rail-freight-v1',
      });
    }
    setAdjustments(next);
  };

  const handleSave = () => {
    if (!scenarioName.trim()) return;
    const saved = buildSavedScenario({
      name: scenarioName.trim(),
      notes: scenarioNotes.trim(),
      userId: currentUser.id,
      sim: simulation,
      adjustments,
    });
    actions.saveScenario(saved);
  };

  const chartData = simulation.componentDeltas.map((d) => ({
    name: d.componentName.length > 18 ? d.componentName.slice(0, 18) + '…' : d.componentName,
    Baseline: d.baselineCo2eKg,
    Simulated: d.simulatedCo2eKg,
  }));

  const savedForBatch = db.scenarios.filter((s) => s.batchId === batch.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Decarbonization What-If Simulator · {product.name} ({batch.batchCode})
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Scenario Modeling & Material Substitution
          </h1>
        </div>
        <button
          onClick={applyPresetRecycledSteelAndSolar}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Load Preset: Recycled Steel + Solar + Rail</span>
        </button>
      </div>

      {/* Before / After KPI Comparison */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Baseline Total</p>
          <p className="text-xl font-bold font-mono tabular-nums mt-1">
            {simulation.baselineTotalCo2eKg.toFixed(2)} kg CO2e
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            Intensity: {simulation.baselineIntensity.toFixed(3)} kg/kg
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Simulated Total</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {simulation.simulatedTotalCo2eKg.toFixed(2)} kg CO2e
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            Intensity: {simulation.simulatedIntensity.toFixed(3)} kg/kg
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Absolute Delta</p>
          <p className="text-xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400 mt-1">
            {simulation.deltaCo2eKg > 0 ? '+' : ''}
            {simulation.deltaCo2eKg.toFixed(2)} kg
          </p>
          <p className="text-[11px] text-slate-500">Per batch unit</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500">Reduction Achieved</p>
          <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {simulation.reductionPct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-slate-500">{adjustments.length} intervention(s)</p>
        </div>
      </div>

      {/* Intervention Builder + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Configure What-If Interventions
          </h2>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Target BOM Component</label>
              <select
                value={effectiveTargetCompId}
                onChange={(e) => setTargetCompId(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                {batchComponents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.stage})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Intervention Type</label>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as ScenarioAdjustment['adjustmentType'])}
                className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              >
                <option value="switch_factor">Switch Material / Energy Factor</option>
                <option value="switch_transport">Switch Transport Mode (Road → Rail)</option>
                <option value="reduce_waste">Reduce Activity / Waste by %</option>
                <option value="switch_supplier">Switch Supplier Partner</option>
              </select>
            </div>

            {(adjType === 'switch_factor' || adjType === 'switch_transport') && (
              <div>
                <label className="block text-xs font-medium mb-1">Replacement Emission Factor</label>
                <select
                  value={newFactorId}
                  onChange={(e) => setNewFactorId(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {db.emissionFactors
                    .filter((f) => !f.deprecated)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} — {f.kgCo2ePerUnit} kg/{f.unit}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {adjType === 'reduce_waste' && (
              <div>
                <label className="block text-xs font-medium mb-1">Reduction Percentage (%)</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={wastePct}
                  onChange={(e) => setWastePct(e.target.value)}
                  className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
            )}

            {adjType === 'switch_supplier' && (
              <div>
                <label className="block text-xs font-medium mb-1">Alternate Supplier</label>
                <select
                  value={newSupplierId || suppliers[0]?.id || ''}
                  onChange={(e) => setNewSupplierId(e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.region})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={addAdjustment}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Intervention</span>
            </button>
          </div>

          {adjustments.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Active Interventions ({adjustments.length})</span>
                <button
                  onClick={() => setAdjustments([])}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-normal"
                >
                  Clear all
                </button>
              </div>
              {adjustments.map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {a.componentName}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {a.description}
                    </p>
                  </div>
                  <button
                    onClick={() => setAdjustments((prev) => prev.filter((x) => x.id !== a.id))}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Save Scenario */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <input
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario title..."
              className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            />
            <input
              value={scenarioNotes}
              onChange={(e) => setScenarioNotes(e.target.value)}
              placeholder="Optional engineering assumptions..."
              className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
            />
            <button
              onClick={handleSave}
              disabled={!scenarioName.trim() || adjustments.length === 0}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Scenario</span>
            </button>
          </div>
        </section>

        {/* Chart + Per-Component Delta */}
        <section className="lg:col-span-7 space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Baseline vs Simulated Component Footprint
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              kg CO2e per component before and after selected substitutions
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Baseline" fill="#64748b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Simulated" fill="#059669" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Per-Component Delta Breakdown
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Component</th>
                  <th className="py-2 px-3 font-medium text-right">Baseline</th>
                  <th className="py-2 px-3 font-medium text-right">Simulated</th>
                  <th className="py-2 pl-3 font-medium text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {simulation.componentDeltas.map((d) => (
                  <tr key={d.componentId}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                      {d.componentName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {d.baselineCo2eKg.toFixed(2)} kg
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {d.simulatedCo2eKg.toFixed(2)} kg
                    </td>
                    <td
                      className={`py-2.5 pl-3 text-right font-mono tabular-nums font-semibold ${
                        d.deltaCo2eKg < 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {d.deltaCo2eKg.toFixed(2)} kg ({d.deltaPct.toFixed(1)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Saved Scenarios */}
      <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
          Saved Scenarios for {batch.batchCode} ({savedForBatch.length})
        </h2>
        {savedForBatch.length === 0 ? (
          <p className="text-xs text-slate-500">No saved scenarios for this batch yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savedForBatch.map((s) => (
              <div
                key={s.id}
                className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{s.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {s.notes || `${s.adjustments.length} interventions`}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1.5">
                    {s.baselineTotalCo2eKg.toFixed(1)} → {s.simulatedTotalCo2eKg.toFixed(1)} kg CO2e (-
                    {s.reductionPct.toFixed(1)}%)
                  </p>
                </div>
                <button
                  onClick={() => setAdjustments(s.adjustments)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  Load
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
