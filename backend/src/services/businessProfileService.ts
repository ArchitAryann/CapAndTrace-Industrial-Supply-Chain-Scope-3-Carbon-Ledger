import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildSeedDatabase,
  SEED_INCOMING_DELIVERIES,
  SEED_ORGANIZATIONS,
  SEED_OUTGOING_DELIVERIES,
  SEED_RAW_MATERIAL_PROCUREMENTS,
  SEED_USERS,
} from '../../../database/seeds/seed.ts';
import { SEED_FACTORY_CALCULATIONS } from '../../../database/seeds/factorySeed.ts';
import { round2 } from '../../../frontend/src/services/calculationEngine.ts';
import { computeBusinessCarbonAnalytics } from '../../../frontend/src/services/rollupEngine.ts';
import type {
  BusinessProfileResponse,
  BusinessProfileUpdateInput,
  IndustryType,
  Organization,
  User,
} from '../../../frontend/src/types/domain.ts';
import { issueSessionToken, type AuthSessionClaims } from './sessionAuthService.ts';

interface StoredAuthUser extends User {
  serverPasswordHash: string;
  isDemoAccount?: boolean;
}

interface ServerProfileStore {
  organizations: Organization[];
  users: StoredAuthUser[];
}

const STORE_PATH = path.join(os.tmpdir(), 'capandtrace-business-profiles-v1.json');

const ALLOWED_INDUSTRIES: ReadonlySet<IndustryType> = new Set<IndustryType>([
  'Mining',
  'Automotive',
  'Electronics',
  'Textiles',
  'Food & Agriculture',
  'Construction',
  'Chemicals',
]);

const SYSTEM_PROTECTED_FIELDS = new Set([
  'id',
  'type',
  'registrationCode',
  'accountStatus',
  'verificationStatus',
  'createdAt',
  'organizationId',
  'role',
  'passwordHash',
  'serverPasswordHash',
]);

function hashPasswordScrypt(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPasswordScrypt(stored: string | undefined, candidate: string): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(candidate, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function createInitialStore(): ServerProfileStore {
  return {
    organizations: SEED_ORGANIZATIONS.map((o) => ({ ...o })),
    users: SEED_USERS.map((u) => {
      const secret = u.demoPasscodeHint || 'capandtrace2026';
      const cleanUser: StoredAuthUser = {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        organizationId: u.organizationId,
        title: u.title,
        createdAt: u.createdAt ?? '2025-03-14T09:00:00.000Z',
        lastLoginAt: u.lastLoginAt,
        serverPasswordHash: hashPasswordScrypt(secret),
        isDemoAccount: true,
      };
      return cleanUser;
    }),
  };
}

function loadStore(): ServerProfileStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as ServerProfileStore;
      if (parsed && Array.isArray(parsed.organizations) && Array.isArray(parsed.users)) {
        return parsed;
      }
    }
  } catch {
    // Fallback cleanly to fresh seeded store
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(store: ServerProfileStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export function sanitizeUserForClient(user: StoredAuthUser | User): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    title: user.title,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function sanitizeOrganization(org: Organization): Organization {
  return {
    ...org,
    accountStatus: org.accountStatus ?? 'Active',
    verificationStatus: org.verificationStatus ?? 'Verified',
    createdAt: org.createdAt ?? '2025-03-14T09:00:00.000Z',
  };
}

export function resetServerProfileStore(): void {
  const fresh = createInitialStore();
  saveStore(fresh);
}

export function authenticateServerUser(emailInput: string, passwordInput: string): {
  token?: string;
  user?: User;
  organization?: Organization;
  error?: string;
} {
  const email = emailInput.trim().toLowerCase();
  if (!email || !passwordInput) {
    return { error: 'Business email and password are required.' };
  }

  const store = loadStore();
  const userIdx = store.users.findIndex((u) => u.email.toLowerCase() === email);
  if (userIdx === -1) {
    return { error: 'No registered business account matches that email address.' };
  }

  const user = store.users[userIdx];
  if (!verifyPasswordScrypt(user.serverPasswordHash, passwordInput)) {
    return { error: 'Invalid business credentials. Please verify your email and password.' };
  }

  const nowIso = new Date().toISOString();
  store.users[userIdx] = {
    ...user,
    lastLoginAt: nowIso,
  };
  saveStore(store);

  const org = store.organizations.find((o) => o.id === user.organizationId);
  if (!org) {
    return { error: 'Associated business organization record not found.' };
  }

  const token = issueSessionToken({
    userId: user.id,
    organizationId: user.organizationId,
    role: user.role,
    email: user.email,
    name: user.name,
  });

  return {
    token,
    user: sanitizeUserForClient(store.users[userIdx]),
    organization: sanitizeOrganization(org),
  };
}

export function createDemoSessionForSeedUser(userId: string): {
  token?: string;
  user?: User;
  organization?: Organization;
  error?: string;
} {
  const store = loadStore();
  const userIdx = store.users.findIndex((u) => u.id === userId && u.isDemoAccount);
  if (userIdx === -1) {
    return { error: 'Requested account is not an authorized demo session account.' };
  }

  const nowIso = new Date().toISOString();
  store.users[userIdx] = {
    ...store.users[userIdx],
    lastLoginAt: nowIso,
  };
  saveStore(store);

  const user = store.users[userIdx];
  const org = store.organizations.find((o) => o.id === user.organizationId);
  if (!org) {
    return { error: 'Associated organization not found.' };
  }

  const token = issueSessionToken({
    userId: user.id,
    organizationId: user.organizationId,
    role: user.role,
    email: user.email,
    name: user.name,
  });

  return {
    token,
    user: sanitizeUserForClient(user),
    organization: sanitizeOrganization(org),
  };
}

export function registerServerBusiness(input: {
  businessName: string;
  businessType: Organization['type'];
  industryFocus: IndustryType;
  region: string;
  registrationCode?: string;
  userName: string;
  email: string;
  password: string;
  title?: string;
  orgId?: string;
  userId?: string;
}): {
  token?: string;
  user?: User;
  organization?: Organization;
  error?: string;
} {
  const email = input.email.trim().toLowerCase();
  if (!input.businessName.trim() || !input.userName.trim() || !email || input.password.length < 6) {
    return {
      error: 'Business name, user name, valid email, and a password of at least 6 characters are required.',
    };
  }

  const store = loadStore();
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    return { error: 'An account with this business email is already registered.' };
  }

  const nowIso = new Date().toISOString();
  const orgId = input.orgId && input.orgId.startsWith('org-biz-') ? input.orgId : `org-biz-${Date.now()}`;
  const userId = input.userId && input.userId.startsWith('usr-biz-') ? input.userId : `usr-biz-${Date.now()}`;
  const regionText = input.region.trim() || 'India / Global';

  const organization: Organization = {
    id: orgId,
    name: input.businessName.trim(),
    type: input.businessType,
    region: regionText,
    industryFocus: ALLOWED_INDUSTRIES.has(input.industryFocus) ? input.industryFocus : 'Automotive',
    contactEmail: email,
    registrationCode: input.registrationCode?.trim() || `REG-${Date.now().toString().slice(-6)}`,
    contactNumber: '',
    website: '',
    description: `${input.businessName.trim()} registered on CapAndTrace for ${input.industryFocus} Scope 3 carbon and supply chain traceability.`,
    registeredAddress: '',
    city: '',
    state: '',
    country: regionText,
    postalCode: '',
    businessLocation: regionText,
    accountStatus: 'Active',
    verificationStatus: 'Pending Review',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const storedUser: StoredAuthUser = {
    id: userId,
    name: input.userName.trim(),
    email,
    role: input.businessType,
    organizationId: orgId,
    title: input.title?.trim() || 'Supply Chain & ESG Lead',
    createdAt: nowIso,
    lastLoginAt: nowIso,
    serverPasswordHash: hashPasswordScrypt(input.password),
    isDemoAccount: false,
  };

  store.organizations.push(organization);
  store.users.push(storedUser);
  saveStore(store);

  const token = issueSessionToken({
    userId: storedUser.id,
    organizationId: storedUser.organizationId,
    role: storedUser.role,
    email: storedUser.email,
    name: storedUser.name,
  });

  return {
    token,
    user: sanitizeUserForClient(storedUser),
    organization: sanitizeOrganization(organization),
  };
}

function computeOrgProfileMetrics(org: Organization, role: User['role']) {
  const seed = buildSeedDatabase();
  const orgId = org.id;
  const isGlobalViewer = role === 'auditor' || role === 'admin';
  const isSupplier = role === 'supplier';

  const products = isGlobalViewer
    ? seed.products
    : isSupplier
      ? seed.products.filter((p) =>
          seed.components.some((c) => c.productId === p.id && c.assignedSupplierId === orgId)
        )
      : seed.products.filter((p) => p.manufacturerOrgId === orgId);

  const procurements = isGlobalViewer
    ? SEED_RAW_MATERIAL_PROCUREMENTS
    : isSupplier
      ? SEED_RAW_MATERIAL_PROCUREMENTS.filter((p) => p.supplierOrgId === orgId || p.ownerOrgId === orgId)
      : SEED_RAW_MATERIAL_PROCUREMENTS.filter((p) => p.ownerOrgId === orgId);

  const incomingDeliveries = isGlobalViewer
    ? SEED_INCOMING_DELIVERIES
    : isSupplier
      ? SEED_INCOMING_DELIVERIES.filter((d) => d.supplierOrgId === orgId || d.ownerOrgId === orgId)
      : SEED_INCOMING_DELIVERIES.filter((d) => d.ownerOrgId === orgId);

  const outgoingDeliveries = isGlobalViewer
    ? SEED_OUTGOING_DELIVERIES
    : isSupplier
      ? SEED_OUTGOING_DELIVERIES.filter((d) => d.ownerOrgId === orgId || d.customerOrgId === orgId)
      : SEED_OUTGOING_DELIVERIES.filter((d) => d.ownerOrgId === orgId);

  const supplierIds = new Set<string>();
  procurements.forEach((p) => supplierIds.add(p.supplierOrgId));
  incomingDeliveries.forEach((d) => supplierIds.add(d.supplierOrgId));
  const productIds = new Set(products.map((p) => p.id));
  seed.components
    .filter((c) => productIds.has(c.productId) && c.assignedSupplierId && c.assignedSupplierId !== orgId)
    .forEach((c) => {
      if (c.assignedSupplierId) supplierIds.add(c.assignedSupplierId);
    });

  const analytics = computeBusinessCarbonAnalytics({
    organizationId: orgId,
    organizationName: org.name,
    role,
    products: seed.products,
    batches: seed.batches,
    components: seed.components,
    bomEdges: seed.bomEdges,
    submissions: seed.submissions,
    organizations: seed.organizations,
    emissionFactors: seed.emissionFactors,
    incomingDeliveries: SEED_INCOMING_DELIVERIES,
    outgoingDeliveries: SEED_OUTGOING_DELIVERIES,
  });

  const factoryCalcs = SEED_FACTORY_CALCULATIONS.filter((c) => {
    if (c.isReversal || c.reversedCalculationId || c.doubleCountExcluded) return false;
    return isGlobalViewer ? true : c.ownerOrgId === orgId;
  });

  const scopedBatchIds = new Set(
    seed.batches.filter((b) => productIds.has(b.productId)).map((b) => b.id)
  );
  const activeSubmissions = seed.submissions.filter((s) => {
    if (s.status === 'Draft' || s.status === 'Rejected') return false;
    if (isGlobalViewer) return true;
    if (isSupplier) return s.supplierOrgId === orgId;
    return scopedBatchIds.has(s.batchId);
  });

  const factoryScope1Kg = factoryCalcs
    .filter((c) => c.scope === 'Scope 1')
    .reduce((s, c) => s + c.co2eKg, 0);
  const factoryScope2Kg = factoryCalcs
    .filter((c) => c.scope === 'Scope 2')
    .reduce((s, c) => s + c.co2eKg, 0);
  const factoryScope3Kg = factoryCalcs
    .filter((c) => c.scope === 'Scope 3')
    .reduce((s, c) => s + c.co2eKg, 0);

  const scope1Kg = round2(analytics.scope1Kg + factoryScope1Kg);
  const scope2Kg = round2(analytics.scope2Kg + factoryScope2Kg);
  const scope3Kg = round2(analytics.scope3Kg + factoryScope3Kg);
  const totalCo2eKg = round2(scope1Kg + scope2Kg + scope3Kg);
  const totalCarbonRecords = activeSubmissions.length + factoryCalcs.length;

  const datedEntries: Array<{ date: string; label: string }> = [
    ...activeSubmissions.map((s) => ({
      date: s.updatedAt || s.submittedAt,
      label: `BOM Submission (${s.stage}) · ${s.totalCo2eKg.toFixed(1)} kg CO2e`,
    })),
    ...factoryCalcs.map((c) => ({
      date: c.createdAt || c.billingOrReadingDate,
      label: `${c.sourceType} (${c.energyCategory}) · ${c.co2eKg.toFixed(1)} kg CO2e`,
    })),
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const mostRecent = datedEntries[0] ?? null;

  return {
    operations: {
      totalProducts: products.length,
      totalRawMaterials: procurements.length,
      totalSuppliers: supplierIds.size,
      totalIncomingDeliveries: incomingDeliveries.length,
      totalOutgoingDeliveries: outgoingDeliveries.length,
      totalCarbonRecords,
      totalEmissionsKg: totalCo2eKg,
    },
    carbonSummary: {
      totalCo2eKg,
      scope1Kg,
      scope2Kg,
      scope3Kg,
      carbonRecordsCount: totalCarbonRecords,
      mostRecentEntryDate: mostRecent?.date ?? null,
      mostRecentEntryLabel: mostRecent?.label ?? null,
    },
  };
}

export function getBusinessProfileForAuth(auth: AuthSessionClaims): BusinessProfileResponse | null {
  const store = loadStore();
  const org = store.organizations.find((o) => o.id === auth.organizationId);
  const user = store.users.find((u) => u.id === auth.userId && u.organizationId === auth.organizationId);
  if (!org || !user) return null;

  const cleanOrg = sanitizeOrganization(org);
  const { operations, carbonSummary } = computeOrgProfileMetrics(cleanOrg, user.role);

  return {
    organization: cleanOrg,
    account: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      title: user.title,
      organizationId: user.organizationId,
      createdAt: user.createdAt ?? cleanOrg.createdAt ?? '2025-03-14T09:00:00.000Z',
      lastLoginAt: user.lastLoginAt ?? null,
      verificationStatus: cleanOrg.verificationStatus ?? 'Verified',
    },
    operations,
    carbonSummary,
  };
}

function validateAndSanitizeProfileUpdate(
  rawBody: Record<string, unknown>
): { data?: BusinessProfileUpdateInput; error?: string } {
  for (const key of Object.keys(rawBody)) {
    if (SYSTEM_PROTECTED_FIELDS.has(key)) {
      return {
        error: `Field "${key}" is system-controlled and cannot be modified.`,
      };
    }
  }

  const name = typeof rawBody.name === 'string' ? rawBody.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    return { error: 'Business / Company Name must be between 2 and 120 characters.' };
  }

  const contactEmail = typeof rawBody.contactEmail === 'string' ? rawBody.contactEmail.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { error: 'Please provide a valid business contact email address.' };
  }

  const contactNumber = typeof rawBody.contactNumber === 'string' ? rawBody.contactNumber.trim() : '';
  if (contactNumber && !/^[+0-9()\-\s]{5,30}$/.test(contactNumber)) {
    return { error: 'Contact number may only contain digits, spaces, +, -, and parentheses (5–30 characters).' };
  }

  const website = typeof rawBody.website === 'string' ? rawBody.website.trim() : '';
  if (website) {
    try {
      const parsed = new URL(website);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: 'Company website must start with http:// or https://.' };
      }
    } catch {
      return { error: 'Please provide a valid website URL (e.g., https://company.com).' };
    }
  }

  let industryFocus: IndustryType | undefined;
  if (typeof rawBody.industryFocus === 'string' && rawBody.industryFocus.trim()) {
    const candidate = rawBody.industryFocus.trim() as IndustryType;
    if (!ALLOWED_INDUSTRIES.has(candidate)) {
      return { error: 'Invalid industry selection.' };
    }
    industryFocus = candidate;
  }

  const description = typeof rawBody.description === 'string' ? rawBody.description.trim() : '';
  if (description.length > 1000) {
    return { error: 'Company description must be 1,000 characters or fewer.' };
  }

  const trimBounded = (val: unknown, maxLen: number): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

  let logoDataUrl: string | undefined;
  if (typeof rawBody.logoDataUrl === 'string') {
    const trimmedLogo = rawBody.logoDataUrl.trim();
    if (trimmedLogo === '') {
      logoDataUrl = '';
    } else {
      const match = trimmedLogo.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return { error: 'Company logo must be a PNG, JPEG, or WebP image.' };
      }
      const estimatedBytes = Math.floor((match[2].length * 3) / 4);
      if (estimatedBytes > 512 * 1024) {
        return { error: 'Company logo image must be 512 KB or smaller.' };
      }
      logoDataUrl = trimmedLogo;
    }
  }

  return {
    data: {
      name,
      contactEmail,
      contactNumber,
      website,
      industryFocus,
      description,
      registeredAddress: trimBounded(rawBody.registeredAddress, 240),
      city: trimBounded(rawBody.city, 100),
      state: trimBounded(rawBody.state, 100),
      country: trimBounded(rawBody.country, 100),
      postalCode: trimBounded(rawBody.postalCode, 30),
      businessLocation: trimBounded(rawBody.businessLocation, 160),
      logoDataUrl,
    },
  };
}

export function updateBusinessProfileForAuth(
  auth: AuthSessionClaims,
  rawBody: Record<string, unknown>
): { profile?: BusinessProfileResponse; error?: string; statusCode?: number } {
  const validated = validateAndSanitizeProfileUpdate(rawBody);
  if (validated.error || !validated.data) {
    return { error: validated.error || 'Invalid profile update payload.', statusCode: 400 };
  }

  const store = loadStore();
  const orgIdx = store.organizations.findIndex((o) => o.id === auth.organizationId);
  if (orgIdx === -1) {
    return { error: 'Organization record not found.', statusCode: 404 };
  }

  const existing = store.organizations[orgIdx];
  const updates = validated.data;
  const nextRegion =
    updates.country && updates.city
      ? `${updates.country} / ${updates.city}`
      : updates.country || existing.region;

  const updatedOrg: Organization = {
    ...existing,
    name: updates.name,
    contactEmail: updates.contactEmail,
    contactNumber: updates.contactNumber ?? existing.contactNumber ?? '',
    website: updates.website ?? existing.website ?? '',
    industryFocus: updates.industryFocus ?? existing.industryFocus,
    description: updates.description ?? existing.description ?? '',
    registeredAddress: updates.registeredAddress ?? existing.registeredAddress ?? '',
    city: updates.city ?? existing.city ?? '',
    state: updates.state ?? existing.state ?? '',
    country: updates.country ?? existing.country ?? '',
    postalCode: updates.postalCode ?? existing.postalCode ?? '',
    businessLocation: updates.businessLocation || nextRegion,
    region: nextRegion,
    logoDataUrl: updates.logoDataUrl !== undefined ? updates.logoDataUrl : existing.logoDataUrl,
    updatedAt: new Date().toISOString(),
  };

  store.organizations[orgIdx] = updatedOrg;
  saveStore(store);

  const profile = getBusinessProfileForAuth(auth);
  if (!profile) {
    return { error: 'Unable to reload updated profile.', statusCode: 500 };
  }
  return { profile };
}
