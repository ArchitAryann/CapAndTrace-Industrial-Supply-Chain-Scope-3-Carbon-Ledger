import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  ChevronRight,
  Layers,
  Plus,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import {
  getVisibleDepartmentsForUser,
  getVisibleFactoriesForUser,
  getVisibleFactoryCalculationsForUser,
  getVisibleMachinesForUser,
  getVisibleProductionRecordsForUser,
  getVisibleProductsForUser,
  getVisibleSensorReadingsForUser,
  getVisibleStagesForUser,
  getVisibleUtilityBillsForUser,
} from '../services/repository';
import type { FactoryBillCategory, FactoryProductionRecord } from '../types/domain';

const COLORS = ['#059669', '#0d9488', '#0284c7', '#4f46e5', '#d97706', '#64748b'];

export const ProductionAnalysisPage: React.FC = () => {
  const { db, currentUser, setActiveView, actions } = useApp();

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
  const calculations = useMemo(
    () => (db && currentUser ? getVisibleFactoryCalculationsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const productionRecords = useMemo(
    () => (db && currentUser ? getVisibleProductionRecordsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const bills = useMemo(
    () => (db && currentUser ? getVisibleUtilityBillsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const sensorReadings = useMemo(
    () => (db && currentUser ? getVisibleSensorReadingsForUser(db, currentUser) : []),
    [db, currentUser]
  );

  // Filters
  const [filterFactory, setFilterFactory] = useState('ALL');
  const [filterDept, setFilterDept] = useState('ALL');
  const [filterStage, setFilterStage] = useState('ALL');
  const [filterMachine, setFilterMachine] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState<'ALL' | FactoryBillCategory>('ALL');
  const [dateFrom, setDateFrom] = useState('2026-10-01');
  const [dateTo, setDateTo] = useState('2026-12-31');

  // Drilldown selected stage ID
  const [drillStageId, setDrillStageId] = useState<string>('');

  // Custom Stage + Production Output forms
  const [showCustomStageForm, setShowCustomStageForm] = useState(false);
  const [customStageName, setCustomStageName] = useState('');
  const [customStageDesc, setCustomStageDesc] = useState('');
  const [customStageTarget, setCustomStageTarget] = useState('15');

  const [showProdLogForm, setShowProdLogForm] = useState(false);
  const [prodFacId, setProdFacId] = useState(factories[0]?.id ?? '');
  const [prodDeptId, setProdDeptId] = useState(departments[0]?.id ?? '');
  const [prodStageId, setProdStageId] = useState(stages[0]?.id ?? '');
  const [prodProductId, setProdProductId] = useState(products[0]?.id ?? '');
  const [prodDate, setProdDate] = useState(new Date().toISOString().slice(0, 10));
  const [prodQty, setProdQty] = useState('100');
  const [prodHours, setProdHours] = useState('16');
  const [prodSeason, setProdSeason] = useState<FactoryProductionRecord['seasonalFactor']>('Normal');

  const filteredCalcs = useMemo(() => {
    return calculations.filter((c) => {
      if (c.isReversal || c.reversedCalculationId || c.doubleCountExcluded) return false;
      if (filterFactory !== 'ALL' && c.factoryId !== filterFactory) return false;
      if (filterDept !== 'ALL' && c.departmentId !== filterDept) return false;
      if (filterStage !== 'ALL' && c.stageId !== filterStage) return false;
      if (filterMachine !== 'ALL' && c.machineId !== filterMachine) return false;
      if (filterCategory !== 'ALL' && c.energyCategory !== filterCategory) return false;
      if (dateFrom && c.billingOrReadingDate < dateFrom) return false;
      if (dateTo && c.billingOrReadingDate > dateTo) return false;
      return true;
    });
  }, [calculations, filterFactory, filterDept, filterStage, filterMachine, filterCategory, dateFrom, dateTo]);

  const filteredProd = useMemo(() => {
    return productionRecords.filter((p) => {
      if (filterFactory !== 'ALL' && p.factoryId !== filterFactory) return false;
      if (filterDept !== 'ALL' && p.departmentId !== filterDept) return false;
      if (filterStage !== 'ALL' && p.stageId !== filterStage) return false;
      if (filterMachine !== 'ALL' && p.machineId !== filterMachine) return false;
      if (dateFrom && p.recordDate < dateFrom) return false;
      if (dateTo && p.recordDate > dateTo) return false;
      return true;
    });
  }, [productionRecords, filterFactory, filterDept, filterStage, filterMachine, dateFrom, dateTo]);

  if (!db || !currentUser) return null;

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const stageMap = new Map(stages.map((s) => [s.id, s.name]));
  const machineMap = new Map(machines.map((m) => [m.id, m.name]));
  const productMap = new Map(products.map((p) => [p.id, p.name]));

  // Aggregations
  const stageRows = useMemo(() => {
    const map = new Map<
      string,
      {
        stageId: string;
        stageName: string;
        totalCo2eKg: number;
        scope1: number;
        scope2: number;
        scope3: number;
        outputUnits: number;
      }
    >();
    for (const c of filteredCalcs) {
      const cur = map.get(c.stageId) ?? {
        stageId: c.stageId,
        stageName: stageMap.get(c.stageId) ?? c.stageId,
        totalCo2eKg: 0,
        scope1: 0,
        scope2: 0,
        scope3: 0,
        outputUnits: 0,
      };
      cur.totalCo2eKg += c.co2eKg;
      if (c.scope === 'Scope 1') cur.scope1 += c.co2eKg;
      if (c.scope === 'Scope 2') cur.scope2 += c.co2eKg;
      if (c.scope === 'Scope 3') cur.scope3 += c.co2eKg;
      map.set(c.stageId, cur);
    }
    for (const p of filteredProd) {
      const cur = map.get(p.stageId);
      if (cur) cur.outputUnits += p.quantityProduced;
    }
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        totalCo2eKg: Number(r.totalCo2eKg.toFixed(1)),
        scope1: Number(r.scope1.toFixed(1)),
        scope2: Number(r.scope2.toFixed(1)),
        scope3: Number(r.scope3.toFixed(1)),
        intensity: r.outputUnits > 0 ? Number((r.totalCo2eKg / r.outputUnits).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.totalCo2eKg - a.totalCo2eKg);
  }, [filteredCalcs, filteredProd, stageMap]);

  const deptChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of filteredCalcs) {
      const name = deptMap.get(c.departmentId) ?? c.departmentId;
      map.set(name, (map.get(name) ?? 0) + c.co2eKg);
    }
    return Array.from(map.entries()).map(([name, co2eKg]) => ({ name, co2eKg: Number(co2eKg.toFixed(1)) }));
  }, [filteredCalcs, deptMap]);

  const machineChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of filteredCalcs) {
      const name = c.machineId ? machineMap.get(c.machineId) ?? c.machineId : 'Stage Overhead';
      map.set(name, (map.get(name) ?? 0) + c.co2eKg);
    }
    return Array.from(map.entries()).map(([name, co2eKg]) => ({ name, co2eKg: Number(co2eKg.toFixed(1)) }));
  }, [filteredCalcs, machineMap]);

  const productChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of filteredCalcs) {
      const name = c.productId ? productMap.get(c.productId) ?? c.productId : 'Unallocated';
      map.set(name, (map.get(name) ?? 0) + c.co2eKg);
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Number(value.toFixed(1)) }));
  }, [filteredCalcs, productMap]);

  const monthlyTrend = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of filteredCalcs) {
      const ym = c.billingOrReadingDate.slice(0, 7);
      map.set(ym, (map.get(ym) ?? 0) + c.co2eKg);
    }
    return Array.from(map.entries())
      .map(([month, co2eKg]) => ({ month, co2eKg: Number(co2eKg.toFixed(1)) }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredCalcs]);

  const activeDrillStageId = drillStageId || stageRows[0]?.stageId || '';
  const drillCalcs = filteredCalcs.filter((c) => c.stageId === activeDrillStageId);
  const drillBills = bills.filter((b) => b.stageId === activeDrillStageId);
  const drillReadings = sensorReadings.filter((r) => r.stageId === activeDrillStageId);

  const handleAddCustomStage = (e: React.FormEvent) => {
    e.preventDefault();
    const targetFac = filterFactory !== 'ALL' ? filterFactory : factories[0]?.id;
    if (!targetFac || !customStageName.trim()) return;
    actions.addCustomStage({
      factoryId: targetFac,
      name: customStageName,
      description: customStageDesc,
      targetCo2ePerUnit: Number(customStageTarget) || undefined,
    });
    setCustomStageName('');
    setCustomStageDesc('');
    setShowCustomStageForm(false);
  };

  const handleLogProduction = (e: React.FormEvent) => {
    e.preventDefault();
    const fId = prodFacId || factories[0]?.id;
    const dId = prodDeptId || departments.find((d) => d.factoryId === fId)?.id || '';
    const sId = prodStageId || stages.find((s) => s.factoryId === fId)?.id || '';
    if (!fId || !dId || !sId) return;
    actions.recordProductionLog({
      factoryId: fId,
      departmentId: dId,
      stageId: sId,
      productId: prodProductId || undefined,
      recordDate: prodDate,
      quantityProduced: Number(prodQty) || 0,
      unit: 'unit',
      operatingHours: Number(prodHours) || 0,
      seasonalFactor: prodSeason,
    });
    setShowProdLogForm(false);
  };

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
              Production-Wise Granular Emissions
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Production-wise Emission Analysis
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Track emissions across 9 standard and custom production stages, departments, machines, and products with full formula drilldowns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCustomStageForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Stage</span>
          </button>
          <button
            onClick={() => setShowProdLogForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Log Production Volume</span>
          </button>
        </div>
      </div>

      <CarbonSubNav />

      {showCustomStageForm && (
        <form
          onSubmit={handleAddCustomStage}
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Custom Stage Name *</label>
            <input
              required
              value={customStageName}
              onChange={(e) => setCustomStageName(e.target.value)}
              placeholder="e.g., Laser Battery Welding"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Process Description</label>
            <input
              value={customStageDesc}
              onChange={(e) => setCustomStageDesc(e.target.value)}
              placeholder="Stage boundary and metered equipment notes"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              step="any"
              value={customStageTarget}
              onChange={(e) => setCustomStageTarget(e.target.value)}
              title="Target kg CO2e per unit"
              className="w-24 px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white">
              Add Stage
            </button>
          </div>
        </form>
      )}

      {showProdLogForm && (
        <form
          onSubmit={handleLogProduction}
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Stage</label>
            <select
              value={prodStageId}
              onChange={(e) => setProdStageId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Date</label>
            <input
              type="date"
              value={prodDate}
              onChange={(e) => setProdDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Output Units</label>
            <input
              type="number"
              min="0"
              value={prodQty}
              onChange={(e) => setProdQty(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Run Hours</label>
            <input
              type="number"
              min="0"
              value={prodHours}
              onChange={(e) => setProdHours(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Seasonal Mode</label>
            <select
              value={prodSeason}
              onChange={(e) => setProdSeason(e.target.value as FactoryProductionRecord['seasonalFactor'])}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="Normal">Normal</option>
              <option value="Peak Summer Cooling">Peak Summer Cooling</option>
              <option value="Winter Heating">Winter Heating</option>
            </select>
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white">
            Save Output
          </button>
        </form>
      )}

      {/* Multi-Filter Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
        <select
          value={filterFactory}
          onChange={(e) => setFilterFactory(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Factories</option>
          {factories.map((f) => (
            <option key={f.id} value={f.id}>
              {f.code}
            </option>
          ))}
        </select>
        <select
          value={filterDept}
          onChange={(e) => setFilterDept(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          value={filterStage}
          onChange={(e) => setFilterStage(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Stages</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={filterMachine}
          onChange={(e) => setFilterMachine(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Machines</option>
          {machines.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value as 'ALL' | FactoryBillCategory)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="ALL">All Energy / Fuel</option>
          <option value="Electricity">Electricity</option>
          <option value="Diesel">Diesel</option>
          <option value="Petrol">Petrol</option>
          <option value="Natural Gas">Natural Gas</option>
          <option value="LPG">LPG</option>
          <option value="Water">Water</option>
          <option value="Other Fuel">Other Fuel</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />
      </div>

      {/* 4 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Emissions by Production Stage (Scope 1 / 2 / 3)
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="stageName" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="scope1" stackId="a" fill="#0d9488" name="Scope 1" />
                <Bar dataKey="scope2" stackId="a" fill="#0284c7" name="Scope 2" />
                <Bar dataKey="scope3" stackId="a" fill="#4f46e5" name="Scope 3" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Department &amp; Machine Comparison
          </h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="co2eKg" fill="#059669" radius={[4, 4, 0, 0]} name="Dept CO2e (kg)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Monthly Production Emissions Trend
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="co2eKg" stroke="#059669" strokeWidth={2} name="Total CO2e (kg)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            Emissions by Product Line &amp; Equipment ({machineChartData.length} machines)
          </h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={productChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                  {productChartData.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Stage Intensity Table + Interactive Drilldown Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Stage Intensity Leaderboard (Click Stage to Drill Down)
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stageRows.map((row) => (
              <button
                key={row.stageId}
                type="button"
                onClick={() => setDrillStageId(row.stageId)}
                className={`w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                  activeDrillStageId === row.stageId ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">{row.stageName}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Output: {row.outputUnits} units · Intensity: {row.intensity} kg CO2e/unit
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {row.totalCo2eKg.toLocaleString()} kg
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Stage Drilldown
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {stageMap.get(activeDrillStageId) ?? 'Select a Stage'} — Linked Bills, Sensors &amp; Formulas
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <span className="text-[11px] text-slate-500">Calculations</span>
              <p className="font-bold font-mono tabular-nums mt-0.5">{drillCalcs.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <span className="text-[11px] text-slate-500">Utility Bills</span>
              <p className="font-bold font-mono tabular-nums mt-0.5">{drillBills.length}</p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70">
              <span className="text-[11px] text-slate-500">Sensor Logs</span>
              <p className="font-bold font-mono tabular-nums mt-0.5">{drillReadings.length}</p>
            </div>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {drillCalcs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No calculation entries match the selected filters for this stage.
              </p>
            ) : (
              drillCalcs.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {c.sourceType}: {c.sourceReference}
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {c.co2eKg.toFixed(2)} kg CO2e
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    {c.calculationBreakdown}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
