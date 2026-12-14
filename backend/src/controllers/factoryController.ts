import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { ENV } from '../config/env.ts';
import {
  buildEmissionReportWorkbookBuffer,
  extractBillDocument,
  parseSensorUploadFile,
  type ReportWorkbookPayload,
} from '../services/factoryProcessingService.ts';

function verifyIotApiKey(providedKey: string | undefined): boolean {
  const configured = ENV.IOT_INGEST_KEY;
  if (!configured) return false;
  if (!providedKey) return false;
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(providedKey, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function handleExtractBill(req: Request, res: Response) {
  const { fileName, mimeType, base64Content, hintCategory, hintProvider } = req.body ?? {};
  if (!fileName || typeof fileName !== 'string' || !base64Content || typeof base64Content !== 'string') {
    return res.status(400).json({ error: 'Missing required fileName or base64Content.' });
  }

  try {
    const result = await extractBillDocument({
      fileName,
      mimeType: typeof mimeType === 'string' ? mimeType : '',
      base64Content,
      hintCategory,
      hintProvider,
    });
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Bill extraction failed.';
    return res.status(400).json({ error: message });
  }
}

export async function handleParseSensorFile(req: Request, res: Response) {
  const { fileName, base64Content } = req.body ?? {};
  if (!fileName || typeof fileName !== 'string' || !base64Content || typeof base64Content !== 'string') {
    return res.status(400).json({ error: 'Missing required fileName or base64Content.' });
  }

  try {
    const result = await parseSensorUploadFile({ fileName, base64Content });
    return res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sensor file parsing failed.';
    return res.status(400).json({ error: message });
  }
}

export async function handleGenerateReportWorkbook(req: Request, res: Response) {
  const payload = req.body as ReportWorkbookPayload | undefined;
  if (!payload || !payload.reportId || !Array.isArray(payload.sources)) {
    return res.status(400).json({ error: 'Invalid report workbook payload.' });
  }

  try {
    const buffer = await buildEmissionReportWorkbookBuffer(payload);
    const safeName = payload.reportId.replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="CapAndTrace_${safeName}.xlsx"`);
    return res.send(buffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate Excel workbook.';
    return res.status(500).json({ error: message });
  }
}

export async function handleIotIngest(req: Request, res: Response) {
  const headerKey = req.header('x-iot-device-key');
  const isSandboxTest = Boolean(req.body?.sandboxTest);

  // Enforce API key when IOT_INGEST_KEY is configured, or require explicit sandboxTest flag in local demo mode
  if (ENV.IOT_INGEST_KEY) {
    if (!verifyIotApiKey(headerKey)) {
      return res.status(401).json({ error: 'Unauthorized IoT device key.' });
    }
  } else if (!isSandboxTest) {
    return res.status(403).json({
      error:
        'IOT_INGEST_KEY is not configured in environment. Configure IOT_INGEST_KEY for hardware telemetry or pass sandboxTest: true for UI verification.',
    });
  }

  const { sensorCode, sensorType, timestamp, value, unit, machineId, stageId, departmentId, factoryId } =
    req.body ?? {};

  if (!sensorCode || typeof sensorCode !== 'string') {
    return res.status(400).json({ error: 'sensorCode is required.' });
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return res.status(400).json({ error: 'Numeric reading value is required.' });
  }

  const parsedTs = timestamp ? new Date(String(timestamp)) : new Date();
  if (Number.isNaN(parsedTs.getTime())) {
    return res.status(400).json({ error: 'Invalid timestamp format.' });
  }

  const canonical = `${sensorCode}|${parsedTs.toISOString()}|${numericValue}|${unit || 'kWh'}`;
  const readingHash = crypto.createHash('sha256').update(canonical).digest('hex');

  return res.status(202).json({
    accepted: true,
    protocol: 'REST-IoT-v1',
    mqttBridgeConfigured: Boolean(ENV.MQTT_BROKER_URL),
    reading: {
      sensorCode: sensorCode.trim(),
      sensorType: typeof sensorType === 'string' ? sensorType : 'Electricity Smart Meter',
      timestamp: parsedTs.toISOString(),
      value: numericValue,
      unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'kWh',
      factoryId: typeof factoryId === 'string' ? factoryId : undefined,
      departmentId: typeof departmentId === 'string' ? departmentId : undefined,
      stageId: typeof stageId === 'string' ? stageId : undefined,
      machineId: typeof machineId === 'string' ? machineId : undefined,
      readingHash,
    },
  });
}
