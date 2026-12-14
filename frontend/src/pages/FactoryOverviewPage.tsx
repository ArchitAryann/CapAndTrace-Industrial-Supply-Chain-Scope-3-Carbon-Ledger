import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Factory,
  FileDown,
  FileUp,
  Flame,
  Plus,
  Zap,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import {
  getVisibleDepartmentsForUser,
  getVisibleFactoriesForUser,
  getVisibleFactoryAnomaliesForUser,
  getVisibleFactoryCalculationsForUser,
  getVisibleMachinesForUser,
  getVisibleProductionRecordsForUser,
  getVisibleStagesForUser,
  getVisibleUtilityBillsForUser,
} from '../services/repository';

const SCOPE_COLORS = ['#0d9488', '#0284c7', '#4f46e5'];
const SOURCE_COLORS = ['#059669', '#d97706', '#2563eb', '#6366f1', '#14b8a6', '#64748b'];

export const FactoryOverviewPage: React.FC = () => {
  const { db, currentUser, setActiveView, actions } = useApp();

  const [selectedFactoryId, setSelectedFactoryId] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('2026-10-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-31');
  const [showNewFactory, setShowNewFactory] = useState(false);

  const [newFacName, setNewFacName] = useState('');
  const [newFacCode, setNewFacCode] = useState('');
  const [newFacLocation, setNewFacLocation] = useState('');
  const [newFacGridId, setNewFacGridId] = useState('ef-elec-in-v1');
  const [newFacHours, setNewFacHours] = useState('16');

  const visibleFactories = useMemo(
    () => (db && currentUser ? getVisibleFactoriesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleDepartments = useMemo(
    () => (db && currentUser ? getVisibleDepartmentsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleStages = useMemo(
    () => (db && currentUser ? getVisibleStagesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleMachines = useMemo(
    () => (db && currentUser ? getVisibleMachinesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleBills = useMemo(
    () => (db && currentUser ? getVisibleUtilityBillsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleCalcs = useMemo(
    () => (db && currentUser ? getVisibleFactoryCalculationsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleProd = useMemo(
    () => (db && currentUser ? getVisibleProductionRecordsForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleAnomalies = useMemo(
    () => (db && currentUser ? getVisibleFactoryAnomaliesForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const filteredCalcs = useMemo(() => {
    return visibleCalcs.filter((c) => {
      if (c.isReversal || c.reversedCalculationId || c.doubleCountExcluded) return false;
      if (selectedFactoryId !== 'ALL' && c.factoryId !== selectedFactoryId) return false;
      if (dateFrom && c.billingOrReadingDate < dateFrom) return false;
      if (dateTo && c.billingOrReadingDate > dateTo) return false;
      return true;
    });
  }, [visibleCalcs, selectedFactoryId, dateFrom, dateTo]);

  const filteredProd = useMemo(() => {
    return visibleProd.filter((p) => {
      if (selectedFactoryId !== 'ALL' && p.factoryId !== selectedFactoryId) return false;
      if (dateFrom && p.recordDate < dateFrom) return false;
      if (dateTo && p.recordDate > dateTo) return false;
      return true;
    });
  }, [visibleProd, selectedFactoryId, dateFrom, dateTo]);

  const filteredAnomalies = useMemo(() => {
    return visibleAnomalies.filter((a) => {
      if (selectedFactoryId !== 'ALL' && a.factoryId !== selectedFactoryId) return false;
      if (dateFrom && a.detectionDate < dateFrom) return false;
      if (dateTo && a.detectionDate > dateTo) return false;
      return true;
    });
  }, [visibleAnomalies, selectedFactoryId, dateFrom, dateTo]);

  if (!db || !currentUser) return null;

  const org = db.organizations.find((o) => o.id === currentUser.organizationId);
  const elecFactors = db.emissionFactors.filter((f) => f.category === 'Electricity' && !f.deprecated);

  const totalCo2eKg = filteredCalcs.reduce((s, c) => s + c.co2eKg, 0);
  const totalCo2eTonnes = totalCo2eKg / 1000;
  const scope1Kg = filteredCalcs.filter((c) => c.scope === 'Scope 1').reduce((s, c) => s + c.co2eKg, 0);
  const scope2Kg = filteredCalcs.filter((c) => c.scope === 'Scope 2').reduce((s, c) => s + c.co2eKg, 0);
  const scope3Kg = filteredCalcs.filter((c) => c.scope === 'Scope 3').reduce((s, c) => s + c.co2eKg, 0);

  const totalElectricityKwh = filteredCalcs
    .filter((c) => c.energyCategory === 'Electricity')
    .reduce((s, c) => s + c.normalizedQuantity, 0);
  const totalFuelUnits = filteredCalcs
    .filter((c) => ['Diesel', 'Petrol', 'Natural Gas', 'LPG', 'Other Fuel'].includes(c.energyCategory))
    .reduce((s, c) => s + c.normalizedQuantity, 0);

  const totalProducedUnits = filteredProd.reduce((s, p) => s + p.quantityProduced, 0);
  const emissionsPerUnit = totalProducedUnits > 0 ? totalCo2eKg / totalProducedUnits : 0;

  const openAnomalies = filteredAnomalies.filter(
    (a) => a.status === 'Open' || a.status === 'Investigating'
  );

  // Top Stage & Top Machine
  const stageMap = new Map(visibleStages.map((s) => [s.id, s.name]));
  const machineMap = new Map(visibleMachines.map((m) => [m.id, m.name]));
  const deptMap = new Map(visibleDepartments.map((d) => [d.id, d.name]));

  const stageTotals = new Map<string, number>();
  const machineTotals = new Map<string, number>();
  const categoryTotals = new Map<string, number>();
  const monthlyMap = new Map<
    string,
    { month: string; scope1: number; scope2: number; scope3: number; total: number }
  >();

  for (const c of filteredCalcs) {
    const stName = stageMap.get(c.stageId) ?? c.stageId;
    stageTotals.set(stName, (stageTotals.get(stName) ?? 0) + c.co2eKg);

    if (c.machineId) {
      const mName = machineMap.get(c.machineId) ?? c.machineId;
      machineTotals.set(mName, (machineTotals.get(mName) ?? 0) + c.co2eKg);
    }

    categoryTotals.set(c.energyCategory, (categoryTotals.get(c.energyCategory) ?? 0) + c.co2eKg);

    const ym = c.billingOrReadingDate.slice(0, 7);
    const cur = monthlyMap.get(ym) ?? { month: ym, scope1: 0, scope2: 0, scope3: 0, total: 0 };
    if (c.scope === 'Scope 1') cur.scope1 += c.co2eKg;
    if (c.scope === 'Scope 2') cur.scope2 += c.co2eKg;
    if (c.scope === 'Scope 3') cur.scope3 += c.co2eKg;
    cur.total += c.co2eKg;
    monthlyMap.set(ym, cur);
  }

  const stageChartData = Array.from(stageTotals.entries())
    .map(([name, co2eKg]) => ({ name, co2eKg: Number(co2eKg.toFixed(1)) }))
    .sort((a, b) => b.co2eKg - a.co2eKg);

  const machineChartData = Array.from(machineTotals.entries())
    .map(([name, co2eKg]) => ({ name, co2eKg: Number(co2eKg.toFixed(1)) }))
    .sort((a, b) => b.co2eKg - a.co2eKg);

  const sourceBreakdownData = Array.from(categoryTotals.entries()).map(([name, value]) => ({
    name,
    value: Number(value.toFixed(1)),
  }));

  const scopePieData = [
    { name: 'Scope 1 (Fuel)', value: Number(scope1Kg.toFixed(1)) },
    { name: 'Scope 2 (Power)', value: Number(scope2Kg.toFixed(1)) },
    { name: 'Scope 3 (Water/Other)', value: Number(scope3Kg.toFixed(1)) },
  ].filter((d) => d.value > 0);

  const monthlyTrendData = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  // Month-over-Month comparison
  let momDeltaPct: number | null = null;
  if (monthlyTrendData.length >= 2) {
    const prev = monthlyTrendData[monthlyTrendData.length - 2].total;
    const latest = monthlyTrendData[monthlyTrendData.length - 1].total;
    if (prev > 0) momDeltaPct = ((latest - prev) / prev) * 100;
  }

  const topStage = stageChartData[0];
  const topMachine = machineChartData[0];
  const hasDemoItems = filteredCalcs.some((c) => c.isDemoData);

  const handleCreateFactory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFacName.trim() || !newFacCode.trim()) return;
    actions.createFactory({
      name: newFacName,
      code: newFacCode,
      location: newFacLocation || 'Industrial Park',
      region: org?.region || 'India',
      gridFactorId: newFacGridId,
      industry: org?.industryFocus || 'Automotive',
      operatingHoursPerDay: Number(newFacHours) || 16,
    });
    setNewFacName('');
    setNewFacCode('');
    setNewFacLocation('');
    setShowNewFactory(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => setActiveView('business-home')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Business Hub</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Factory Carbon Monitoring
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Factory Emission Overview
            </h1>
            {hasDemoItems && (
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                DEMO DATA INCLUDED
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Unified factory-level carbon accounting across verified utility bills and metered sensor batches for {org?.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowNewFactory((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Factory</span>
          </button>
          <button
            onClick={() => setActiveView('bill-upload')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Upload Bill</span>
          </button>
          <button
            onClick={() => setActiveView('factory-reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      <CarbonSubNav />

      {showNewFactory && (
        <form
          onSubmit={handleCreateFactory}
          className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Factory Name *
            </label>
            <input
              required
              value={newFacName}
              onChange={(e) => setNewFacName(e.target.value)}
              placeholder="e.g., Hosur Battery Pack Plant 2"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Facility Code *
            </label>
            <input
              required
              value={newFacCode}
              onChange={(e) => setNewFacCode(e.target.value)}
              placeholder="APX-FAC-02"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Grid Region Factor
            </label>
            <select
              value={newFacGridId}
              onChange={(e) => setNewFacGridId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {elecFactors.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.region} ({f.kgCo2ePerUnit} kg/kWh)
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              value={newFacLocation}
              onChange={(e) => setNewFacLocation(e.target.value)}
              placeholder="Location"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="number"
              min={1}
              max={24}
              value={newFacHours}
              onChange={(e) => setNewFacHours(e.target.value)}
              title="Operating hours/day"
              className="w-16 px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
            />
            <button
              type="submit"
              className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white shrink-0"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Factory className="w-4 h-4 text-emerald-600" />
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Facility:</span>
          <select
            value={selectedFactoryId}
            onChange={(e) => setSelectedFactoryId(e.target.value)}
            className="text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          >
            <option value="ALL">All Organization Facilities ({visibleFactories.length})</option>
            {visibleFactories.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.code})
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">From:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          />
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">To:</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
          />
        </div>
        <div className="ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {filteredCalcs.length} active emission records · {visibleBills.length} bills · {visibleDepartments.length} depts
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Factory Emissions
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {totalCo2eKg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {totalCo2eTonnes.toFixed(3)} tonnes CO2e
            {momDeltaPct !== null && (
              <span className="ml-2 text-slate-500 dark:text-slate-400">
                ({momDeltaPct >= 0 ? '+' : ''}
                {momDeltaPct.toFixed(1)}% vs prior month)
              </span>
            )}
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Scope 1 / 2 / 3 Split
          </p>
          <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            S1 {scope1Kg.toFixed(0)} · S2 {scope2Kg.toFixed(0)} kg
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Scope 3 Utilities: {scope3Kg.toFixed(1)} kg CO2e
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Energy &amp; Fuel Consumed
            </p>
            <Zap className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {totalElectricityKwh.toLocaleString()} kWh
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-600" />
            <span>{totalFuelUnits.toLocaleString()} L/m³ fuels · {emissionsPerUnit.toFixed(2)} kg/unit</span>
          </p>
        </div>

        <div
          onClick={() => setActiveView('factory-anomalies')}
          className="cursor-pointer p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Anomalies &amp; Hotspots
            </p>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {openAnomalies.length} Open
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            Top stage: {topStage ? `${topStage.name} (${topStage.co2eKg} kg)` : 'No stage data'}
          </p>
        </div>
      </div>

      {/* Top Contributors Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Highest-Emitting Stage</p>
          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {topStage ? topStage.name : '—'}
          </p>
          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
            {topStage ? `${topStage.co2eKg.toLocaleString()} kg CO2e` : '0 kg CO2e'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Highest-Emitting Machine</p>
          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {topMachine ? topMachine.name : '—'}
          </p>
          <p className="text-xs font-mono text-sky-700 dark:text-sky-400 tabular-nums">
            {topMachine ? `${topMachine.co2eKg.toLocaleString()} kg CO2e` : '0 kg CO2e'}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Production Intensity Benchmark</p>
          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
            {emissionsPerUnit.toFixed(2)} kg CO2e / produced unit
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Across {totalProducedUnits.toLocaleString()} logged units
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Scope Trend */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Monthly Scope 1 / 2 / 3 Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aggregated from verified bills and deduplicated sensor imports
              </p>
            </div>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="scope2" stackId="1" stroke="#0284c7" fill="#0284c7" fillOpacity={0.35} name="Scope 2 (kg)" />
                <Area type="monotone" dataKey="scope1" stackId="1" stroke="#0d9488" fill="#0d9488" fillOpacity={0.45} name="Scope 1 (kg)" />
                <Area type="monotone" dataKey="scope3" stackId="1" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.35} name="Scope 3 (kg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Emissions by Production Stage */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Emissions by Production Stage (kg CO2e)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click &quot;Production Analysis&quot; for stage-level bills, sensors &amp; formulas
              </p>
            </div>
            <button
              onClick={() => setActiveView('production-analysis')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Drill Down →
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stageChartData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="co2eKg" fill="#059669" radius={[0, 4, 4, 0]} name="CO2e (kg)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Source Category Breakdown */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Emissions by Energy / Fuel Source
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Electricity, Diesel, Natural Gas, Petrol, LPG &amp; Water breakdown
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sourceBreakdownData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={84} label>
                  {sourceBreakdownData.map((_, idx) => (
                    <Cell key={idx} fill={SOURCE_COLORS[idx % SOURCE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Scope 1 / 2 / 3 & Machine Comparison */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
            Machine-Level Carbon Footprint
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Scope proportions: {scopePieData.map((s) => `${s.name}: ${s.value} kg`).join(' · ')}
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="co2eKg" radius={[4, 4, 0, 0]} name="CO2e (kg)">
                  {machineChartData.map((_, idx) => (
                    <Cell key={idx} fill={SCOPE_COLORS[idx % SCOPE_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Verified Calculations Ledger Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Verified Emission Calculations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every row maps to an immutable SHA-256 ledger event with exact emission factor provenance.
            </p>
          </div>
          <button
            onClick={() => setActiveView('ledger')}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            Inspect SHA-256 Ledger →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-4 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold">Department / Stage</th>
                <th className="py-2.5 px-4 font-semibold">Category</th>
                <th className="py-2.5 px-4 font-semibold">Normalized Activity</th>
                <th className="py-2.5 px-4 font-semibold">Factor</th>
                <th className="py-2.5 px-4 font-semibold">Scope</th>
                <th className="py-2.5 px-4 font-semibold text-right">CO2e (kg)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCalcs.slice(0, 10).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-mono tabular-nums">{c.billingOrReadingDate}</td>
                  <td className="py-2.5 px-4">
                    <span className="font-medium text-slate-900 dark:text-white">{c.sourceReference}</span>
                    <span className="block text-[11px] text-slate-500">{c.sourceType}</span>
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="text-slate-800 dark:text-slate-200">{stageMap.get(c.stageId) ?? c.stageId}</span>
                    <span className="block text-[11px] text-slate-500">{deptMap.get(c.departmentId) ?? ''}</span>
                  </td>
                  <td className="py-2.5 px-4">{c.energyCategory}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">
                    {c.normalizedQuantity.toLocaleString()} {c.normalizedUnit}
                  </td>
                  <td className="py-2.5 px-4 text-[11px]">
                    {c.factorKgCo2ePerUnit} / {c.normalizedUnit} ({c.factorVersion})
                  </td>
                  <td className="py-2.5 px-4 font-medium">{c.scope}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {c.co2eKg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
