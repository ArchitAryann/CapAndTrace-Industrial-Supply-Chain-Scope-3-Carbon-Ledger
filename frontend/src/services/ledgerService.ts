import type {
  LedgerEvent,
  LedgerEventType,
  LedgerEventVerification,
  LedgerVerificationResult,
} from '../types/domain';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Deterministic canonical JSON serialization: sorts object keys recursively
 * so identical payloads always yield identical SHA-256 digests.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalStringify(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  const entries = keys
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`);
  return '{' + entries.join(',') + '}';
}

/**
 * Computes SHA-256 hex digest using the browser's Web Crypto API.
 */
export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function computePayloadHash(payload: Record<string, unknown>): Promise<string> {
  return sha256Hex(canonicalStringify(payload));
}

export async function computeEventHash(params: {
  eventId: string;
  sequence: number;
  batchId: string;
  componentId: string;
  supplierId: string;
  eventType: LedgerEventType;
  payloadHash: string;
  previousEventHash: string;
  actorId: string;
  createdAt: string;
}): Promise<string> {
  const canonicalMeta = canonicalStringify({
    eventId: params.eventId,
    sequence: params.sequence,
    batchId: params.batchId,
    componentId: params.componentId,
    supplierId: params.supplierId,
    eventType: params.eventType,
    payloadHash: params.payloadHash,
    previousEventHash: params.previousEventHash,
    actorId: params.actorId,
    createdAt: params.createdAt,
  });
  return sha256Hex(canonicalMeta);
}

/**
 * Append-only ledger event factory.
 * Intentionally no update or delete functions exist for ledger events;
 * corrections always append a new event chained onto the latest eventHash.
 */
export async function createLedgerEvent(
  existingEvents: LedgerEvent[],
  input: {
    batchId: string;
    componentId: string;
    supplierId: string;
    eventType: LedgerEventType;
    payload: Record<string, unknown>;
    actorId: string;
    actorName: string;
    createdAt?: string;
  }
): Promise<LedgerEvent> {
  const sorted = [...existingEvents].sort((a, b) => a.sequence - b.sequence);
  const lastEvent = sorted[sorted.length - 1];
  const sequence = lastEvent ? lastEvent.sequence + 1 : 1;
  const previousEventHash = lastEvent ? lastEvent.eventHash : GENESIS_HASH;
  const createdAt = input.createdAt ?? new Date().toISOString();
  const eventId = `evt-${String(sequence).padStart(4, '0')}-${Math.random().toString(36).slice(2, 7)}`;

  const payloadHash = await computePayloadHash(input.payload);
  const eventHash = await computeEventHash({
    eventId,
    sequence,
    batchId: input.batchId,
    componentId: input.componentId,
    supplierId: input.supplierId,
    eventType: input.eventType,
    payloadHash,
    previousEventHash,
    actorId: input.actorId,
    createdAt,
  });

  return {
    eventId,
    sequence,
    batchId: input.batchId,
    componentId: input.componentId,
    supplierId: input.supplierId,
    eventType: input.eventType,
    payload: input.payload,
    payloadHash,
    previousEventHash,
    eventHash,
    actorId: input.actorId,
    actorName: input.actorName,
    createdAt,
  };
}

/**
 * Recomputes every payloadHash, previousEventHash chain pointer, and eventHash
 * across the entire append-only ledger to detect any tampering or broken links.
 */
export async function verifyLedgerIntegrity(
  events: LedgerEvent[]
): Promise<LedgerVerificationResult> {
  const sorted = [...events].sort((a, b) => a.sequence - b.sequence);
  const details: LedgerEventVerification[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const evt = sorted[i];
    const expectedPreviousHash = i === 0 ? GENESIS_HASH : sorted[i - 1].eventHash;
    const expectedPayloadHash = await computePayloadHash(evt.payload);
    const expectedEventHash = await computeEventHash({
      eventId: evt.eventId,
      sequence: evt.sequence,
      batchId: evt.batchId,
      componentId: evt.componentId,
      supplierId: evt.supplierId,
      eventType: evt.eventType,
      payloadHash: expectedPayloadHash,
      previousEventHash: evt.previousEventHash,
      actorId: evt.actorId,
      createdAt: evt.createdAt,
    });

    const payloadHashValid = expectedPayloadHash === evt.payloadHash;
    const previousLinkValid = expectedPreviousHash === evt.previousEventHash;
    const eventHashValid = expectedEventHash === evt.eventHash;
    const valid = payloadHashValid && previousLinkValid && eventHashValid;

    let failureReason: string | undefined;
    if (!payloadHashValid) {
      failureReason = 'Stored payload does not match recorded payloadHash (payload was modified).';
    } else if (!previousLinkValid) {
      failureReason = 'previousEventHash does not match the preceding eventHash (chain link broken).';
    } else if (!eventHashValid) {
      failureReason = 'Recomputed eventHash does not match stored eventHash.';
    }

    details.push({
      eventId: evt.eventId,
      sequence: evt.sequence,
      valid,
      payloadHashValid,
      previousLinkValid,
      eventHashValid,
      expectedPayloadHash,
      actualPayloadHash: evt.payloadHash,
      expectedEventHash,
      actualEventHash: evt.eventHash,
      failureReason,
    });
  }

  const broken = details.filter((d) => !d.valid);

  return {
    isValid: broken.length === 0,
    totalEvents: sorted.length,
    validCount: details.length - broken.length,
    brokenCount: broken.length,
    firstBrokenEventId: broken[0]?.eventId ?? null,
    details,
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * Re-links and hashes initial seed ledger events with genuine Web Crypto SHA-256 digests
 * so the seeded ledger starts in a cryptographically valid state.
 */
export async function bootstrapSeedLedgerHashes(events: LedgerEvent[]): Promise<LedgerEvent[]> {
  const sorted = [...events].sort((a, b) => a.sequence - b.sequence);
  const result: LedgerEvent[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const evt = sorted[i];
    const previousEventHash = i === 0 ? GENESIS_HASH : result[i - 1].eventHash;
    const payloadHash = await computePayloadHash(evt.payload);
    const eventHash = await computeEventHash({
      eventId: evt.eventId,
      sequence: evt.sequence,
      batchId: evt.batchId,
      componentId: evt.componentId,
      supplierId: evt.supplierId,
      eventType: evt.eventType,
      payloadHash,
      previousEventHash,
      actorId: evt.actorId,
      createdAt: evt.createdAt,
    });

    result.push({
      ...evt,
      payloadHash,
      previousEventHash,
      eventHash,
    });
  }

  return result;
}
