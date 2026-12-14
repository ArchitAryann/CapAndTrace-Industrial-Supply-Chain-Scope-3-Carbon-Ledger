import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  FileUp,
  Loader2,
  Radio,
  Send,
} from 'lucide-react';
import { CarbonSubNav } from '../components/CarbonSubNav';
import { useApp } from '../context/AppContext';
import {
  getVisibleDepartmentsForUser,
  getVisibleFactoriesForUser,
  getVisibleMachinesForUser,
  getVisibleSensorDevicesForUser,
  getVisibleSensorReadingsForUser,
  getVisibleStagesForUser,
} from '../services/repository';
import type { SensorType } from '../types/domain';
import type { ParsedSensorCandidate } from '../../../backend/src/services/factoryProcessingService';

const SENSOR_TYPES: SensorType[] = [
  'Electricity Smart Meter',
  'Fuel Flow Meter',
  'Gas Meter',
  'Machine Energy Sensor',
  'Temperature Sensor',
  'Water Flow Sensor',
  'Production Line Sensor',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read sensor file.'));
    reader.readAsDataURL(file);
  });
}

export const SensorMonitoringPage: React.FC = () => {
  const { db, currentUser, setActiveView, pushToast, actions } = useApp();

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
  const sensors = useMemo(
    () => (db && currentUser ? getVisibleSensorDevicesForUser(db, currentUser) : []),
    [db, currentUser]
  );
  const readings = useMemo(
    () => (db && currentUser ? getVisibleSensorReadingsForUser(db, currentUser) : []),
    [db, currentUser]
  );

  const [factoryId, setFactoryId] = useState(factories[0]?.id ?? '');
  const [departmentId, setDepartmentId] = useState('');
  const [stageId, setStageId] = useState('');
  const [machineId, setMachineId] = useState('');
  const [sensorId, setSensorId] = useState(sensors[0]?.id ?? '');
  const [newSensorCode, setNewSensorCode] = useState('');
  const [newSensorName, setNewSensorName] = useState('');
  const [sensorType, setSensorType] = useState<SensorType>('Electricity Smart Meter');
  const [trendBucket, setTrendBucket] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<{
    fileName: string;
    totalRows: number;
    validCount: number;
    errorCount: number;
    rows: ParsedSensorCandidate[];
  } | null>(null);

  // IoT Webhook test payload state
  const [webhookValue, setWebhookValue] = useState('42.5');
  const [webhookUnit, setWebhookUnit] = useState('kWh');
  const [sendingWebhook, setSendingWebhook] = useState(false);

  if (!db || !currentUser) return null;

  const effectiveFacId = factoryId || factories[0]?.id || '';
  const facDepts = departments.filter((d) => d.factoryId === effectiveFacId);
  const facStages = stages.filter((s) => s.factoryId === effectiveFacId);
  const facMachines = machines.filter((m) => m.factoryId === effectiveFacId);

  const effectiveDeptId = facDepts.find((d) => d.id === departmentId)?.id || facDepts[0]?.id || '';
  const effectiveStageId = facStages.find((s) => s.id === stageId)?.id || facStages[0]?.id || '';

  const handleUploadSensorFile = async (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['csv', 'xlsx', 'json'].includes(ext)) {
      pushToast({
        title: 'Unsupported sensor format',
        message: 'Upload CSV, XLSX, or JSON telemetry files.',
        type: 'error',
      });
      return;
    }
    setParsing(true);
    try {
      const base64Content = await fileToBase64(file);
      const res = await fetch('/api/factory/sensors/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64Content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Parse failed.');
      setParsedPreview(data);
      pushToast({
        title: `Parsed ${data.validCount} valid rows`,
        message: `${data.errorCount} malformed rows flagged before import.`,
        type: data.errorCount > 0 ? 'warning' : 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Sensor file parse error',
        message: err instanceof Error ? err.message : 'Unable to parse file.',
        type: 'error',
      });
    } finally {
      setParsing(false);
    }
  };

  const handleCommitParsedBatch = async () => {
    if (!parsedPreview) return;
    const validRows = parsedPreview.rows.filter(
      (r) => !r.parseError && r.value !== null && Number.isFinite(r.value)
    );
    if (validRows.length === 0) {
      pushToast({ title: 'No valid rows to import', type: 'error' });
      return;
    }

    setImporting(true);
    try {
      await actions.importSensorBatch({
        factoryId: effectiveFacId,
        departmentId: effectiveDeptId,
        stageId: effectiveStageId,
        machineId: machineId || undefined,
        sensorId: sensorId === '__NEW__' ? undefined : sensorId || undefined,
        newSensorCode: sensorId === '__NEW__' ? newSensorCode : undefined,
        newSensorName: sensorId === '__NEW__' ? newSensorName : undefined,
        sensorType,
        dataOrigin: 'Historical / Imported',
        readings: validRows.map((r) => ({
          timestamp: r.timestamp,
          value: Number(r.value),
          unit: r.unit,
        })),
      });
      setParsedPreview(null);
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = [
      'timestamp,sensor_code,sensor_type,value,unit',
      '2026-12-05T08:00:00Z,SENS-APX-ELEC-01,Machine Energy Sensor,36.2,kWh',
      '2026-12-05T09:00:00Z,SENS-APX-ELEC-01,Machine Energy Sensor,38.4,kWh',
      '2026-12-05T10:00:00Z,SENS-APX-ELEC-01,Machine Energy Sensor,108.5,kWh',
      '2026-12-05T14:00:00Z,SENS-APX-ELEC-01,Machine Energy Sensor,-5.0,kWh',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_factory_sensor_batch.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTestIoTWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedDevice = sensors.find((s) => s.id === sensorId) ?? sensors[0];
    const code = selectedDevice?.sensorCode || newSensorCode || 'SENS-IOT-TEST-01';
    setSendingWebhook(true);
    try {
      const res = await fetch('/api/factory/iot/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sandboxTest: true,
          sensorCode: code,
          sensorType: selectedDevice?.sensorType ?? sensorType,
          timestamp: new Date().toISOString(),
          value: Number(webhookValue),
          unit: webhookUnit,
          factoryId: effectiveFacId,
          departmentId: effectiveDeptId,
          stageId: effectiveStageId,
          machineId: machineId || selectedDevice?.machineId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Webhook failed');

      await actions.importSensorBatch({
        factoryId: effectiveFacId,
        departmentId: effectiveDeptId,
        stageId: effectiveStageId,
        machineId: machineId || selectedDevice?.machineId,
        sensorId: selectedDevice?.id,
        newSensorCode: selectedDevice ? undefined : code,
        sensorType: selectedDevice?.sensorType ?? sensorType,
        dataOrigin: 'IoT Webhook',
        readings: [
          {
            timestamp: data.reading.timestamp,
            value: data.reading.value,
            unit: data.reading.unit,
          },
        ],
      });
    } catch (err) {
      pushToast({
        title: 'IoT ingestion error',
        message: err instanceof Error ? err.message : 'Unable to send IoT payload.',
        type: 'error',
      });
    } finally {
      setSendingWebhook(false);
    }
  };

  // Aggregations (Historical / Imported + IoT)
  const validReadings = readings.filter((r) => r.qualityFlag !== 'Invalid Negative' && r.normalizedValue >= 0);
  const flaggedReadings = readings.filter((r) => r.qualityFlag !== 'Valid');

  const bucketedTrends = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of validReadings) {
      const d = r.timestamp.slice(0, 10);
      let key = d;
      if (trendBucket === 'monthly') {
        key = d.slice(0, 7);
      } else if (trendBucket === 'weekly') {
        const dt = new Date(d);
        const weekStart = new Date(dt);
        weekStart.setDate(dt.getDate() - dt.getDay());
        key = weekStart.toISOString().slice(0, 10);
      }
      map.set(key, (map.get(key) ?? 0) + r.normalizedValue);
    }
    return Array.from(map.entries())
      .map(([period, total]) => ({ period, total: Number(total.toFixed(2)) }))
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [validReadings, trendBucket]);

  const machineMap = new Map(machines.map((m) => [m.id, m.name]));
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const machineEnergyData = useMemo(() => {
    const mMap = new Map<string, number>();
    for (const r of validReadings) {
      const label = r.machineId ? machineMap.get(r.machineId) ?? r.machineId : 'Unassigned';
      mMap.set(label, (mMap.get(label) ?? 0) + r.normalizedValue);
    }
    return Array.from(mMap.entries()).map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }));
  }, [validReadings, machineMap]);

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
              Metered Telemetry &amp; Batch Import
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Sensor Data Monitoring
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
              HISTORICAL / IMPORTED &amp; REST WEBHOOK
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Import CSV, XLSX, or JSON meter logs with SHA-256 deduplication and automated anomaly screening, or push standardized IoT webhook readings.
          </p>
        </div>

        <button
          onClick={handleDownloadSampleCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <span>Download Sample Sensor CSV</span>
        </button>
      </div>

      <CarbonSubNav />

      {/* Sensor Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Registered Sensors</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {sensors.length}
          </p>
          <p className="text-[11px] text-slate-500">Historical / Imported &amp; IoT Ready</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Ingested Readings</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {readings.length}
          </p>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
            {validReadings.length} valid · SHA-256 deduplicated
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Flagged Quality / Spikes</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {flaggedReadings.length}
          </p>
          <p className="text-[11px] text-slate-500">Negative, Gap, Spike, Stuck Constant</p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Metered Energy Sum</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400 mt-1">
            {validReadings.reduce((s, r) => s + r.normalizedValue, 0).toFixed(1)}
          </p>
          <p className="text-[11px] text-slate-500">Normalized kWh / L / m³</p>
        </div>
      </div>

      {/* Ingestion Grid: Batch File Upload + IoT REST Webhook */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileUp className="w-4 h-4 text-emerald-600" />
            <span>Batch Sensor Upload (CSV, XLSX, JSON)</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Factory
              </label>
              <select
                value={effectiveFacId}
                onChange={(e) => setFactoryId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {factories.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Department
              </label>
              <select
                value={effectiveDeptId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {facDepts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Production Stage
              </label>
              <select
                value={effectiveStageId}
                onChange={(e) => setStageId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {facStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Sensor Device
              </label>
              <select
                value={sensorId}
                onChange={(e) => setSensorId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {sensors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sensorCode} · {s.name}
                  </option>
                ))}
                <option value="__NEW__">+ Register New Sensor Device</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Machine Link
              </label>
              <select
                value={machineId}
                onChange={(e) => setMachineId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="">Use Sensor Default / Stage</option>
                {facMachines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Sensor Category
              </label>
              <select
                value={sensorType}
                onChange={(e) => setSensorType(e.target.value as SensorType)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {SENSOR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {sensorId === '__NEW__' && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <input
                value={newSensorCode}
                onChange={(e) => setNewSensorCode(e.target.value)}
                placeholder="Sensor Code (e.g., SENS-BOILER-07)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                value={newSensorName}
                onChange={(e) => setNewSensorName(e.target.value)}
                placeholder="Sensor Friendly Name"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          <label
            htmlFor="sensor-batch-input"
            className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-sky-300 dark:border-sky-800 rounded-xl bg-sky-50/40 dark:bg-sky-950/20 hover:bg-sky-50 cursor-pointer text-center"
          >
            {parsing ? (
              <Loader2 className="w-6 h-6 text-sky-600 animate-spin mb-1.5" />
            ) : (
              <FileUp className="w-6 h-6 text-sky-600 mb-1.5" />
            )}
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {parsing ? 'Parsing telemetry batch…' : 'Upload Sensor Log File (CSV / XLSX / JSON)'}
            </span>
            <span className="text-[11px] text-slate-500 mt-0.5">
              Validates timestamps, numeric values, negative/spike faults &amp; deduplicates hashes
            </span>
            <input
              id="sensor-batch-input"
              type="file"
              accept=".csv,.xlsx,.json"
              onChange={(e) => handleUploadSensorFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>

          {parsedPreview && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Preview: {parsedPreview.fileName} ({parsedPreview.validCount} valid / {parsedPreview.errorCount} parse errors)
                </span>
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleCommitParsedBatch}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Import &amp; Calculate Emissions</span>
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto text-[11px] font-mono divide-y divide-slate-200 dark:divide-slate-700">
                {parsedPreview.rows.slice(0, 12).map((row) => (
                  <div key={row.rowNumber} className="py-1.5 flex items-center justify-between gap-2">
                    <span>
                      #{row.rowNumber} · {row.timestamp || 'No TS'} · {row.value ?? 'NaN'} {row.unit}
                    </span>
                    {row.parseError ? (
                      <span className="text-rose-600">{row.parseError}</span>
                    ) : (
                      <span className="text-emerald-600">OK</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: IoT REST / MQTT Gateway */}
        <div className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-teal-600" />
              <span>IoT REST Webhook &amp; MQTT Bridge</span>
            </h2>
            <span className="text-[11px] font-mono text-slate-500">POST /api/factory/iot/ingest</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Edge PLCs and MQTT bridges can push JSON readings directly to the ingestion endpoint. Test a standardized webhook payload below:
          </p>

          <form onSubmit={handleTestIoTWebhook} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Reading Value
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={webhookValue}
                  onChange={(e) => setWebhookValue(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Unit
                </label>
                <select
                  value={webhookUnit}
                  onChange={(e) => setWebhookUnit(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="kWh">kWh</option>
                  <option value="MWh">MWh</option>
                  <option value="L">L</option>
                  <option value="m3">m³</option>
                </select>
              </div>
            </div>
            <pre className="p-3 rounded-lg bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto">
{`POST /api/factory/iot/ingest
{
  "sensorCode": "${(sensors.find((s) => s.id === sensorId) ?? sensors[0])?.sensorCode || 'SENS-APX-ELEC-01'}",
  "value": ${webhookValue || 0},
  "unit": "${webhookUnit}",
  "timestamp": "<ISO-8601 UTC>"
}`}
            </pre>
            <button
              type="submit"
              disabled={sendingWebhook}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white"
            >
              {sendingWebhook ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>Push Standardized IoT Reading</span>
            </button>
          </form>
        </div>
      </div>

      {/* Charts: Consumption Trends + Machine Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Metered Consumption Trend (Historical / Imported)
              </h2>
              <p className="text-xs text-slate-500">Grouped across ingested valid sensor intervals</p>
            </div>
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
              {(['daily', 'weekly', 'monthly'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setTrendBucket(b)}
                  className={`px-2.5 py-1 capitalize ${
                    trendBucket === b
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={bucketedTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="total" stroke="#0284c7" strokeWidth={2} name="Normalized Energy" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Machine-Wise Metered Usage
              </h2>
              <p className="text-xs text-slate-500">Aggregated normalized consumption per equipment asset</p>
            </div>
            <Cpu className="w-4 h-4 text-sky-600" />
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineEnergyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0d9488" radius={[4, 4, 0, 0]} name="Normalized Consumption" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sensor Connectivity & Reading Quality Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Registered Meter &amp; Sensor Inventory ({sensors.length})
            </h2>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sensors.map((s) => (
              <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {s.name} <span className="font-mono text-slate-500">({s.sensorCode})</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {s.sensorType} · {deptMap.get(s.departmentId) ?? ''} · {s.protocol}
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                  {s.connectivityStatus}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Meter Readings &amp; Data Quality Flags
            </h2>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {readings.slice(0, 15).map((r) => (
              <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {r.rawValue} {r.rawUnit}
                    <span className="text-slate-400 ml-2">({r.dataOrigin})</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {r.timestamp.slice(0, 16).replace('T', ' ')} · {r.machineId ? machineMap.get(r.machineId) : r.sensorType}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                    r.qualityFlag === 'Valid'
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {r.qualityFlag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
