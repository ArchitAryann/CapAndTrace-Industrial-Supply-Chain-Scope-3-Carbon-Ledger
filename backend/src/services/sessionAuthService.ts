import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Role } from '../../../frontend/src/types/domain.ts';

export interface AuthSessionClaims {
  userId: string;
  organizationId: string;
  role: Role;
  email: string;
  name: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthSessionClaims;
}

// Ephemeral fallback ensures no literal secret is ever hardcoded in source.
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function issueSessionToken(claims: Omit<AuthSessionClaims, 'iat' | 'exp'>, ttlSeconds = 60 * 60 * 12): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullClaims: AuthSessionClaims = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(fullClaims));
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();
  return `${payloadB64}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): AuthSessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(sigB64);
  } catch {
    return null;
  }

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as AuthSessionClaims;
    if (!decoded || !decoded.userId || !decoded.organizationId || !decoded.role) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(decoded.exp) || decoded.exp < nowSec) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Middleware requiring a verified Authorization: Bearer <token> session.
 * Rejects any explicit attempt to access or mutate another business's ID via URL, query, or body.
 */
export function requireBusinessAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to access your business profile.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const claims = verifySessionToken(token);
  if (!claims) {
    return res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }

  const requestedOrgIds = [
    req.params?.orgId,
    typeof req.query?.organizationId === 'string' ? req.query.organizationId : undefined,
    typeof req.query?.businessId === 'string' ? req.query.businessId : undefined,
    req.body && typeof req.body === 'object' && typeof req.body.organizationId === 'string'
      ? req.body.organizationId
      : undefined,
    req.body && typeof req.body === 'object' && typeof req.body.businessId === 'string'
      ? req.body.businessId
      : undefined,
    req.body && typeof req.body === 'object' && typeof req.body.id === 'string'
      ? req.body.id
      : undefined,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const requestedId of requestedOrgIds) {
    if (requestedId !== claims.organizationId) {
      return res.status(403).json({
        error: 'Forbidden: you are only authorized to access and manage your own business profile.',
      });
    }
  }

  req.auth = claims;
  return next();
}
