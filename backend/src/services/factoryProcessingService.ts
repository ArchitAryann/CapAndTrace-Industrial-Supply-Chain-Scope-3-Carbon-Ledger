import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ENV } from '../config/env.ts';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export type SupportedBillCategory =
  | 'Electricity'
  | 'Diesel'
  | 'Petrol'
  | 'Natural Gas'
  | 'LPG'
  | 'Water'
  | 'Other Fuel';

export interface BillExtractionRequest {
  fileName: string;
  mimeType: string;
  base64Content: string;
  hintCategory?: SupportedBillCategory;
  hintProvider?: string;
}

export interface ExtractedBillPayload {
  billNumber: string;
  providerName: string;
  billingDate: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  totalConsumption: number;
  consumptionUnit: string;
  totalBillAmount: number;
  currency: string;
  energyCategory: SupportedBillCategory;
  rawNotes: string;
}

export interface BillExtractionResult {
  available: boolean;
  fallbackManualRequired: boolean;
  extractionMethod: 'gemini-ocr' | 'tabular-parser' | 'manual-verified';
  confidence: number;
  fileSha256: string;
  fileSizeBytes: number;
  extracted?: ExtractedBillPayload;
  reason?: string;
}

export interface ParsedSensorCandidate {
  rowNumber: number;
  timestamp: string;
  sensorCode: string;
  sensorType: string;
  value: number | null;
  unit: string;
  machineRef?: string;
  stageRef?: string;
  departmentRef?: string;
  parseError?: string;
}

export interface SensorParseResult {
  fileName: string;
  fileSizeBytes: number;
  fileSha256: string;
  totalRows: number;
  validCount: number;
  errorCount: number;
  rows: ParsedSensorCandidate[];
}

export interface ReportWorkbookPayload {
  reportId: string;
  title: string;
  organizationName: string;
  reportScopeLabel: string;
  emissionScopeFilter: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  generatedByName: string;
  summary: {
    totalCo2eKg: number;
    totalCo2eTonnes: number;
    scope1Kg: number;
    scope2Kg: number;
    scope3Kg: number;
    billCount: number;
    sensorCalculationCount: number;
    anomalyCount: number;
    openAnomalyCount: number;
    ledgerVerified: boolean;
  };
  stages: Array<{
    stageName: string;
    departmentName: string;
    totalCo2eKg: number;
    scope1Kg: number;
    scope2Kg: number;
    scope3Kg: number;
    productionUnits: number;
    productionUnitLabel: string;
    intensityPerUnit: number;
  }>;
  sources: Array<{
    sourceType: string;
    sourceReference: string;
    date: string;
    factoryName: string;
    departmentName: string;
    stageName: string;
    machineName: string;
    energyCategory: string;
    scope: string;
    activityQuantity: number;
    activityUnit: string;
    factorName: string;
    factorValue: number;
    factorVersion: string;
    co2eKg: number;
    measurementQuality: string;
    breakdown: string;
  }>;
  anomalies: Array<{
    detectionDate: string;
    category: string;
    severity: string;
    status: string;
    sourceLabel: string;
    expectedValue: number;
    observedValue: number;
    unit: string;
    percentageDeviation: number;
    explanation: string;
  }>;
  ledgerEntries: Array<{
    sequence: number;
    eventType: string;
    createdAt: string;
    actorName: string;
    eventHash: string;
    previousEventHash: string;
  }>;
}

function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function decodeBase64Buffer(base64Content: string): Buffer {
  const cleaned = base64Content.includes(',') ? base64Content.split(',')[1] : base64Content;
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0) {
    throw new Error('Uploaded file appears empty.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds maximum allowed size of 15 MB.');
  }
  return buffer;
}

function normalizeCategory(raw: string, fallback: SupportedBillCategory = 'Electricity'): SupportedBillCategory {
  const v = raw.toLowerCase();
  if (v.includes('elec') || v.includes('kwh') || v.includes('mwh') || v.includes('power')) return 'Electricity';
  if (v.includes('diesel') || v.includes('hsd')) return 'Diesel';
  if (v.includes('petrol') || v.includes('gasoline') || v.includes('motor spirit')) return 'Petrol';
  if (v.includes('natural gas') || v.includes('png') || v.includes('cng') || v.includes('methane')) return 'Natural Gas';
  if (v.includes('lpg') || v.includes('propane') || v.includes('butane')) return 'LPG';
  if (v.includes('water') || v.includes('effluent')) return 'Water';
  if (v.includes('fuel') || v.includes('furnace') || v.includes('coal') || v.includes('biomass')) return 'Other Fuel';
  return fallback;
}

function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' && !inQuotes) {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function safeNumeric(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildExtractedFromTabularRows(
  matrix: string[][],
  hintCategory?: SupportedBillCategory,
  hintProvider?: string
): { payload: ExtractedBillPayload; confidence: number } {
  if (matrix.length === 0) {
    return {
      confidence: 0,
      payload: {
        billNumber: '',
        providerName: hintProvider || '',
        billingDate: '',
        billingPeriodStart: '',
        billingPeriodEnd: '',
        totalConsumption: 0,
        consumptionUnit: hintCategory === 'Electricity' ? 'kWh' : hintCategory === 'Water' || hintCategory === 'Natural Gas' ? 'm3' : 'L',
        totalBillAmount: 0,
        currency: 'INR',
        energyCategory: hintCategory || 'Electricity',
        rawNotes: 'Uploaded tabular file contained no readable rows. Please verify and complete values manually.',
      },
    };
  }

  const kv: Record<string, string> = {};
  const headers = matrix[0].map((h) => h.toLowerCase().trim());

  // Case A: header row + data rows
  if (matrix.length >= 2 && headers.length >= 2) {
    const firstData = matrix[1];
    headers.forEach((h, idx) => {
      if (h && firstData[idx] !== undefined) {
        kv[h] = firstData[idx];
      }
    });
  }

  // Case B: 2-column key-value pairs across rows
  if (matrix.every((r) => r.length >= 2)) {
    for (const r of matrix) {
      const k = r[0].toLowerCase().trim();
      const v = r[1].trim();
      if (k && v && !kv[k]) {
        kv[k] = v;
      }
    }
  }

  const findField = (patterns: string[]): string => {
    for (const [k, v] of Object.entries(kv)) {
      if (patterns.some((p) => k.includes(p)) && v) return v;
    }
    return '';
  };

  // Sum consumption across multiple data rows if header has a consumption column
  let summedConsumption = 0;
  let summedAmount = 0;
  const consumptionColIdx = headers.findIndex((h) =>
    ['consumption', 'quantity', 'units', 'kwh', 'mwh', 'liters', 'litres', 'volume', 'usage'].some((p) => h.includes(p))
  );
  const amountColIdx = headers.findIndex((h) =>
    ['amount', 'total_bill', 'bill_amount', 'cost', 'charge', 'price'].some((p) => h.includes(p))
  );

  if (matrix.length >= 2 && consumptionColIdx >= 0) {
    for (let r = 1; r < matrix.length; r += 1) {
      summedConsumption += safeNumeric(matrix[r][consumptionColIdx]);
      if (amountColIdx >= 0) {
        summedAmount += safeNumeric(matrix[r][amountColIdx]);
      }
    }
  }

  const rawBillNumber = findField(['bill_no', 'bill number', 'billnumber', 'invoice', 'meter_bill', 'ref']);
  const rawProvider = findField(['provider', 'supplier', 'utility', 'vendor', 'company']) || hintProvider || '';
  const rawBillingDate = findField(['billing_date', 'bill_date', 'invoice_date', 'date']);
  const rawPeriodStart = findField(['period_start', 'start_date', 'from_date', 'from']);
  const rawPeriodEnd = findField(['period_end', 'end_date', 'to_date', 'to']);
  const rawUnit = findField(['unit', 'uom']);
  const rawCurrency = findField(['currency', 'curr']) || 'INR';
  const rawCategory = findField(['category', 'energy_type', 'fuel_type', 'type']);

  const parsedConsumption =
    summedConsumption > 0
      ? Number(summedConsumption.toFixed(4))
      : safeNumeric(findField(['consumption', 'quantity', 'usage', 'units', 'kwh', 'mwh', 'liters', 'volume']));
  const parsedAmount =
    summedAmount > 0
      ? Number(summedAmount.toFixed(2))
      : safeNumeric(findField(['amount', 'total_amount', 'bill_total', 'cost', 'charge']));

  const category = normalizeCategory(rawCategory || rawUnit, hintCategory || 'Electricity');
  const defaultUnit =
    category === 'Electricity' ? 'kWh' : category === 'Natural Gas' || category === 'Water' ? 'm3' : 'L';

  let populatedFields = 0;
  if (rawBillNumber) populatedFields += 1;
  if (rawProvider) populatedFields += 1;
  if (rawBillingDate || rawPeriodStart) populatedFields += 1;
  if (parsedConsumption > 0) populatedFields += 2;
  if (parsedAmount > 0) populatedFields += 1;

  const confidence = Math.min(0.98, Math.max(0.25, Number((populatedFields / 6).toFixed(2))));

  return {
    confidence,
    payload: {
      billNumber: rawBillNumber,
      providerName: rawProvider,
      billingDate: rawBillingDate,
      billingPeriodStart: rawPeriodStart || rawBillingDate,
      billingPeriodEnd: rawPeriodEnd || rawBillingDate,
      totalConsumption: parsedConsumption,
      consumptionUnit: rawUnit || defaultUnit,
      totalBillAmount: parsedAmount,
      currency: rawCurrency,
      energyCategory: category,
      rawNotes:
        matrix.length > 2 && consumptionColIdx >= 0
          ? `Aggregated consumption across ${matrix.length - 1} data rows from uploaded tabular file.`
          : 'Parsed directly from uploaded tabular utility bill. Please verify values before saving.',
    },
  };
}

export async function extractBillDocument(input: BillExtractionRequest): Promise<BillExtractionResult> {
  const ext = getFileExtension(input.fileName);
  const allowed = new Set(['pdf', 'jpg', 'jpeg', 'png', 'csv', 'xlsx', 'xls']);
  if (!allowed.has(ext)) {
    throw new Error(`Unsupported bill file format ".${ext || 'unknown'}". Allowed: PDF, JPG, PNG, CSV, XLSX.`);
  }

  const buffer = decodeBase64Buffer(input.base64Content);
  const fileSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  if (ext === 'csv') {
    const matrix = parseCsvMatrix(buffer.toString('utf8'));
    const { payload, confidence } = buildExtractedFromTabularRows(
      matrix,
      input.hintCategory,
      input.hintProvider
    );
    return {
      available: true,
      fallbackManualRequired: false,
      extractionMethod: 'tabular-parser',
      confidence,
      fileSha256,
      fileSizeBytes: buffer.length,
      extracted: payload,
    };
  }

  if (ext === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    const matrix: string[][] = [];
    if (worksheet) {
      worksheet.eachRow((row) => {
        const values = (row.values as unknown[]).slice(1).map((v) => {
          if (v === null || v === undefined) return '';
          if (v instanceof Date) return v.toISOString().slice(0, 10);
          if (typeof v === 'object' && 'result' in (v as Record<string, unknown>)) {
            return String((v as { result: unknown }).result ?? '');
          }
          return String(v).trim();
        });
        if (values.some((c) => c.length > 0)) matrix.push(values);
      });
    }
    const { payload, confidence } = buildExtractedFromTabularRows(
      matrix,
      input.hintCategory,
      input.hintProvider
    );
    return {
      available: true,
      fallbackManualRequired: false,
      extractionMethod: 'tabular-parser',
      confidence,
      fileSha256,
      fileSizeBytes: buffer.length,
      extracted: payload,
    };
  }

  if (ext === 'xls') {
    return {
      available: false,
      fallbackManualRequired: true,
      extractionMethod: 'manual-verified',
      confidence: 0,
      fileSha256,
      fileSizeBytes: buffer.length,
      reason:
        'Legacy binary .xls format cannot be auto-parsed directly; please save as .xlsx/.csv or enter the extracted bill values manually below.',
    };
  }

  // PDF / JPG / PNG via Gemini Vision/Document Extraction
  const apiKey = ENV.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      available: false,
      fallbackManualRequired: true,
      extractionMethod: 'manual-verified',
      confidence: 0,
      fileSha256,
      fileSizeBytes: buffer.length,
      reason:
        'GEMINI_API_KEY is not configured on the server for PDF/image OCR. File hash is verified; please verify/enter the bill fields manually below.',
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
  };
  const resolvedMime = mimeMap[ext] || input.mimeType || 'application/pdf';
  const cleanedBase64 = input.base64Content.includes(',')
    ? input.base64Content.split(',')[1]
    : input.base64Content;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          inlineData: {
            mimeType: resolvedMime,
            data: cleanedBase64,
          },
        },
        {
          text: [
            'Extract structured utility/fuel bill details from this factory document.',
            `User-selected category hint: ${input.hintCategory ?? 'Not specified'}`,
            `User-selected provider hint: ${input.hintProvider ?? 'Not specified'}`,
            'Rules:',
            '- Extract ONLY values printed in the document. Never invent or fabricate numbers.',
            '- Dates must use YYYY-MM-DD format when present, or empty string if missing.',
            '- If a numeric value cannot be read reliably, return 0 and explain in rawNotes.',
            '- Return energyCategory as one of: Electricity, Diesel, Petrol, Natural Gas, LPG, Water, Other Fuel.',
          ].join('\n'),
        },
      ],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            billNumber: { type: Type.STRING },
            providerName: { type: Type.STRING },
            billingDate: { type: Type.STRING },
            billingPeriodStart: { type: Type.STRING },
            billingPeriodEnd: { type: Type.STRING },
            totalConsumption: { type: Type.NUMBER },
            consumptionUnit: { type: Type.STRING },
            totalBillAmount: { type: Type.NUMBER },
            currency: { type: Type.STRING },
            energyCategory: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            rawNotes: { type: Type.STRING },
          },
          required: [
            'billNumber',
            'providerName',
            'billingDate',
            'billingPeriodStart',
            'billingPeriodEnd',
            'totalConsumption',
            'consumptionUnit',
            'totalBillAmount',
            'currency',
            'energyCategory',
            'confidence',
            'rawNotes',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Partial<ExtractedBillPayload> & {
      confidence?: number;
    };

    return {
      available: true,
      fallbackManualRequired: false,
      extractionMethod: 'gemini-ocr',
      confidence: Number(parsed.confidence ?? 0.85),
      fileSha256,
      fileSizeBytes: buffer.length,
      extracted: {
        billNumber: parsed.billNumber || '',
        providerName: parsed.providerName || input.hintProvider || '',
        billingDate: parsed.billingDate || '',
        billingPeriodStart: parsed.billingPeriodStart || parsed.billingDate || '',
        billingPeriodEnd: parsed.billingPeriodEnd || parsed.billingDate || '',
        totalConsumption: Number(parsed.totalConsumption ?? 0),
        consumptionUnit: parsed.consumptionUnit || 'kWh',
        totalBillAmount: Number(parsed.totalBillAmount ?? 0),
        currency: parsed.currency || 'INR',
        energyCategory: normalizeCategory(parsed.energyCategory || '', input.hintCategory || 'Electricity'),
        rawNotes: parsed.rawNotes || 'Extracted by document OCR. Please review before confirming.',
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Document OCR failed.';
    return {
      available: false,
      fallbackManualRequired: true,
      extractionMethod: 'manual-verified',
      confidence: 0,
      fileSha256,
      fileSizeBytes: buffer.length,
      reason: `Automated OCR could not parse this document (${errMsg}). File SHA-256 is verified; enter or confirm the bill fields manually below.`,
    };
  }
}

export async function parseSensorUploadFile(input: {
  fileName: string;
  base64Content: string;
}): Promise<SensorParseResult> {
  const ext = getFileExtension(input.fileName);
  const allowed = new Set(['csv', 'xlsx', 'json']);
  if (!allowed.has(ext)) {
    throw new Error(`Unsupported sensor file format ".${ext || 'unknown'}". Allowed: CSV, XLSX, JSON.`);
  }

  const buffer = decodeBase64Buffer(input.base64Content);
  const fileSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  const candidates: ParsedSensorCandidate[] = [];

  if (ext === 'json') {
    const parsedJson = JSON.parse(buffer.toString('utf8')) as unknown;
    const rawArray = Array.isArray(parsedJson)
      ? parsedJson
      : typeof parsedJson === 'object' && parsedJson !== null && Array.isArray((parsedJson as { readings?: unknown[] }).readings)
        ? (parsedJson as { readings: unknown[] }).readings
        : [];
    rawArray.forEach((item, idx) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const rawTimestamp = String(rec.timestamp ?? rec.recordedAt ?? rec.time ?? rec.date ?? '').trim();
      const rawVal = rec.value ?? rec.reading ?? rec.consumption ?? rec.energy_kwh;
      const numericVal = rawVal === null || rawVal === undefined || rawVal === '' ? NaN : Number(rawVal);
      const tsValid = rawTimestamp && !Number.isNaN(Date.parse(rawTimestamp));
      candidates.push({
        rowNumber: idx + 1,
        timestamp: tsValid ? new Date(rawTimestamp).toISOString() : rawTimestamp,
        sensorCode: String(rec.sensorCode ?? rec.sensor_id ?? rec.sensorId ?? rec.device_id ?? 'SENSOR-UNKNOWN').trim(),
        sensorType: String(rec.sensorType ?? rec.sensor_type ?? rec.type ?? 'Electricity Smart Meter').trim(),
        value: Number.isFinite(numericVal) ? numericVal : null,
        unit: String(rec.unit ?? rec.uom ?? 'kWh').trim(),
        machineRef: rec.machineId ? String(rec.machineId) : rec.machine_id ? String(rec.machine_id) : undefined,
        stageRef: rec.stageId ? String(rec.stageId) : rec.stage ? String(rec.stage) : undefined,
        departmentRef: rec.departmentId ? String(rec.departmentId) : rec.department ? String(rec.department) : undefined,
        parseError: !tsValid
          ? 'Invalid or missing ISO/date timestamp'
          : !Number.isFinite(numericVal)
            ? 'Missing or non-numeric reading value'
            : undefined,
      });
    });
  } else {
    let matrix: string[][] = [];
    if (ext === 'csv') {
      matrix = parseCsvMatrix(buffer.toString('utf8'));
    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
      const worksheet = workbook.worksheets[0];
      if (worksheet) {
        worksheet.eachRow((row) => {
          const values = (row.values as unknown[]).slice(1).map((v) => {
            if (v === null || v === undefined) return '';
            if (v instanceof Date) return v.toISOString();
            if (typeof v === 'object' && 'result' in (v as Record<string, unknown>)) {
              return String((v as { result: unknown }).result ?? '');
            }
            return String(v).trim();
          });
          if (values.some((c) => c.length > 0)) matrix.push(values);
        });
      }
    }

    if (matrix.length >= 2) {
      const headers = matrix[0].map((h) => h.toLowerCase().trim());
      const col = (aliases: string[]): number =>
        headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

      const tsIdx = col(['timestamp', 'recorded_at', 'datetime', 'time', 'date']);
      const codeIdx = col(['sensor_code', 'sensorcode', 'sensor_id', 'sensorid', 'device_id', 'meter']);
      const typeIdx = col(['sensor_type', 'sensortype', 'type', 'category']);
      const valIdx = col(['value', 'reading', 'consumption', 'quantity', 'usage']);
      const unitIdx = col(['unit', 'uom']);
      const machineIdx = col(['machine_id', 'machineid', 'machine']);
      const stageIdx = col(['stage_id', 'stageid', 'stage']);
      const deptIdx = col(['department_id', 'departmentid', 'department']);

      for (let i = 1; i < matrix.length; i += 1) {
        const row = matrix[i];
        const rawTs = tsIdx >= 0 ? (row[tsIdx] ?? '').trim() : '';
        const rawVal = valIdx >= 0 ? (row[valIdx] ?? '').trim() : '';
        const numericVal = rawVal === '' ? NaN : Number(rawVal);
        const tsValid = Boolean(rawTs) && !Number.isNaN(Date.parse(rawTs));

        candidates.push({
          rowNumber: i + 1,
          timestamp: tsValid ? new Date(rawTs).toISOString() : rawTs,
          sensorCode: codeIdx >= 0 && row[codeIdx] ? row[codeIdx].trim() : 'SENSOR-UNKNOWN',
          sensorType: typeIdx >= 0 && row[typeIdx] ? row[typeIdx].trim() : 'Electricity Smart Meter',
          value: Number.isFinite(numericVal) ? numericVal : null,
          unit: unitIdx >= 0 && row[unitIdx] ? row[unitIdx].trim() : 'kWh',
          machineRef: machineIdx >= 0 && row[machineIdx] ? row[machineIdx].trim() : undefined,
          stageRef: stageIdx >= 0 && row[stageIdx] ? row[stageIdx].trim() : undefined,
          departmentRef: deptIdx >= 0 && row[deptIdx] ? row[deptIdx].trim() : undefined,
          parseError: !tsValid
            ? 'Invalid or missing timestamp'
            : !Number.isFinite(numericVal)
              ? 'Missing or non-numeric value'
              : undefined,
        });
      }
    }
  }

  const validCount = candidates.filter((r) => !r.parseError).length;
  return {
    fileName: input.fileName,
    fileSizeBytes: buffer.length,
    fileSha256,
    totalRows: candidates.length,
    validCount,
    errorCount: candidates.length - validCount,
    rows: candidates,
  };
}

export async function buildEmissionReportWorkbookBuffer(payload: ReportWorkbookPayload): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CapAndTrace Industrial Carbon Ledger';
  workbook.created = new Date();

  const headerStyle = {
    font: { bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FF0F766E' } },
  };

  // Sheet 1: Executive Summary
  const execSheet = workbook.addWorksheet('Executive Summary');
  execSheet.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 42 },
  ];
  execSheet.getRow(1).eachCell((cell) => {
    cell.font = headerStyle.font;
    cell.fill = headerStyle.fill;
  });
  execSheet.addRows([
    { metric: 'Report ID', value: payload.reportId },
    { metric: 'Report Title', value: payload.title },
    { metric: 'Organization', value: payload.organizationName },
    { metric: 'Reporting Scope', value: payload.reportScopeLabel },
    { metric: 'Emission Scope Filter', value: payload.emissionScopeFilter },
    { metric: 'Reporting Period', value: `${payload.periodStart} to ${payload.periodEnd}` },
    { metric: 'Generated At', value: payload.generatedAt },
    { metric: 'Generated By', value: payload.generatedByName },
    { metric: 'Total Carbon Emissions (kg CO2e)', value: Number(payload.summary.totalCo2eKg.toFixed(2)) },
    { metric: 'Total Carbon Emissions (tonnes CO2e)', value: Number(payload.summary.totalCo2eTonnes.toFixed(4)) },
    { metric: 'Scope 1 Emissions (kg CO2e)', value: Number(payload.summary.scope1Kg.toFixed(2)) },
    { metric: 'Scope 2 Emissions (kg CO2e)', value: Number(payload.summary.scope2Kg.toFixed(2)) },
    { metric: 'Scope 3 Emissions (kg CO2e)', value: Number(payload.summary.scope3Kg.toFixed(2)) },
    { metric: 'Verified Utility Bills Included', value: payload.summary.billCount },
    { metric: 'Sensor Calculation Entries Included', value: payload.summary.sensorCalculationCount },
    { metric: 'Total Anomalies Detected', value: payload.summary.anomalyCount },
    { metric: 'Open Anomalies Requiring Action', value: payload.summary.openAnomalyCount },
    {
      metric: 'SHA-256 Ledger Integrity',
      value: payload.summary.ledgerVerified ? 'Verified Intact' : 'Tamper / Verification Required',
    },
  ]);

  // Sheet 2: Production Stages
  const stageSheet = workbook.addWorksheet('Production Stages');
  stageSheet.columns = [
    { header: 'Production Stage', key: 'stageName', width: 28 },
    { header: 'Department', key: 'departmentName', width: 24 },
    { header: 'Total CO2e (kg)', key: 'totalCo2eKg', width: 18 },
    { header: 'Scope 1 (kg)', key: 'scope1Kg', width: 16 },
    { header: 'Scope 2 (kg)', key: 'scope2Kg', width: 16 },
    { header: 'Scope 3 (kg)', key: 'scope3Kg', width: 16 },
    { header: 'Production Volume', key: 'productionUnits', width: 18 },
    { header: 'Unit', key: 'productionUnitLabel', width: 12 },
    { header: 'Intensity (kg CO2e / unit)', key: 'intensityPerUnit', width: 24 },
  ];
  stageSheet.getRow(1).eachCell((cell) => {
    cell.font = headerStyle.font;
    cell.fill = headerStyle.fill;
  });
  stageSheet.addRows(payload.stages);

  // Sheet 3: Emission Sources
  const srcSheet = workbook.addWorksheet('Emission Sources');
  srcSheet.columns = [
    { header: 'Source Type', key: 'sourceType', width: 14 },
    { header: 'Reference', key: 'sourceReference', width: 24 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Factory', key: 'factoryName', width: 26 },
    { header: 'Department', key: 'departmentName', width: 22 },
    { header: 'Stage', key: 'stageName', width: 22 },
    { header: 'Machine', key: 'machineName', width: 22 },
    { header: 'Energy / Fuel Category', key: 'energyCategory', width: 18 },
    { header: 'Scope', key: 'scope', width: 12 },
    { header: 'Activity Qty', key: 'activityQuantity', width: 15 },
    { header: 'Activity Unit', key: 'activityUnit', width: 14 },
    { header: 'Emission Factor', key: 'factorName', width: 28 },
    { header: 'Factor (kg/unit)', key: 'factorValue', width: 16 },
    { header: 'Version', key: 'factorVersion', width: 12 },
    { header: 'CO2e (kg)', key: 'co2eKg', width: 15 },
    { header: 'Measurement Quality', key: 'measurementQuality', width: 20 },
    { header: 'Formula Breakdown', key: 'breakdown', width: 42 },
  ];
  srcSheet.getRow(1).eachCell((cell) => {
    cell.font = headerStyle.font;
    cell.fill = headerStyle.fill;
  });
  srcSheet.addRows(payload.sources);

  // Sheet 4: Anomalies
  const anomSheet = workbook.addWorksheet('Anomalies');
  anomSheet.columns = [
    { header: 'Date', key: 'detectionDate', width: 14 },
    { header: 'Category', key: 'category', width: 24 },
    { header: 'Severity', key: 'severity', width: 12 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Source', key: 'sourceLabel', width: 28 },
    { header: 'Expected', key: 'expectedValue', width: 14 },
    { header: 'Observed', key: 'observedValue', width: 14 },
    { header: 'Unit', key: 'unit', width: 10 },
    { header: 'Deviation %', key: 'percentageDeviation', width: 14 },
    { header: 'Explanation', key: 'explanation', width: 52 },
  ];
  anomSheet.getRow(1).eachCell((cell) => {
    cell.font = headerStyle.font;
    cell.fill = headerStyle.fill;
  });
  anomSheet.addRows(payload.anomalies);

  // Sheet 5: Methodology & Ledger
  const ledgerSheet = workbook.addWorksheet('Methodology & Ledger');
  ledgerSheet.columns = [
    { header: 'Seq #', key: 'sequence', width: 10 },
    { header: 'Ledger Event Type', key: 'eventType', width: 26 },
    { header: 'Timestamp (UTC)', key: 'createdAt', width: 24 },
    { header: 'Actor', key: 'actorName', width: 22 },
    { header: 'SHA-256 Event Hash', key: 'eventHash', width: 66 },
    { header: 'Previous Event Hash', key: 'previousEventHash', width: 66 },
  ];
  ledgerSheet.getRow(1).eachCell((cell) => {
    cell.font = headerStyle.font;
    cell.fill = headerStyle.fill;
  });
  ledgerSheet.addRows(payload.ledgerEntries);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(rawBuffer);
}
