import type { Request, Response } from 'express';
import {
  authenticateServerUser,
  createDemoSessionForSeedUser,
  getBusinessProfileForAuth,
  registerServerBusiness,
  resetServerProfileStore,
  updateBusinessProfileForAuth,
} from '../services/businessProfileService.ts';
import type { AuthenticatedRequest } from '../services/sessionAuthService.ts';

export function handleAuthLogin(req: Request, res: Response) {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password strings are required.' });
  }
  const result = authenticateServerUser(email, password);
  if (result.error || !result.token) {
    return res.status(401).json({ error: result.error || 'Invalid credentials.' });
  }
  return res.json({
    token: result.token,
    user: result.user,
    organization: result.organization,
  });
}

export function handleDemoSession(req: Request, res: Response) {
  const { userId } = req.body ?? {};
  if (typeof userId !== 'string' || !userId.trim()) {
    return res.status(400).json({ error: 'userId is required.' });
  }
  const result = createDemoSessionForSeedUser(userId.trim());
  if (result.error || !result.token) {
    return res.status(403).json({ error: result.error || 'Demo session denied.' });
  }
  return res.json({
    token: result.token,
    user: result.user,
    organization: result.organization,
  });
}

export function handleAuthRegister(req: Request, res: Response) {
  const body = req.body ?? {};
  const result = registerServerBusiness({
    businessName: String(body.businessName ?? ''),
    businessType: body.businessType === 'supplier' ? 'supplier' : 'manufacturer',
    industryFocus: body.industryFocus ?? 'Automotive',
    region: String(body.region ?? 'India / Global'),
    registrationCode: typeof body.registrationCode === 'string' ? body.registrationCode : undefined,
    userName: String(body.userName ?? ''),
    email: String(body.email ?? ''),
    password: String(body.password ?? ''),
    title: typeof body.title === 'string' ? body.title : undefined,
    orgId: typeof body.orgId === 'string' ? body.orgId : undefined,
    userId: typeof body.userId === 'string' ? body.userId : undefined,
  });

  if (result.error || !result.token) {
    return res.status(400).json({ error: result.error || 'Registration failed.' });
  }

  return res.status(201).json({
    token: result.token,
    user: result.user,
    organization: result.organization,
  });
}

export function handleResetDemoProfiles(_req: Request, res: Response) {
  resetServerProfileStore();
  return res.json({ reset: true });
}

export function handleGetBusinessProfile(req: AuthenticatedRequest, res: Response) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const profile = getBusinessProfileForAuth(req.auth);
  if (!profile) {
    return res.status(404).json({ error: 'Business profile not found.' });
  }
  return res.json(profile);
}

export function handleUpdateBusinessProfile(req: AuthenticatedRequest, res: Response) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const result = updateBusinessProfileForAuth(req.auth, body);
  if (result.error || !result.profile) {
    return res.status(result.statusCode ?? 400).json({ error: result.error || 'Profile update failed.' });
  }
  return res.json(result.profile);
}
