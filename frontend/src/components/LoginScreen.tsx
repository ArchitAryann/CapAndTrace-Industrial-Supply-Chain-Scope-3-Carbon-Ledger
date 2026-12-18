import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Compass,
  Factory,
  KeyRound,
  Lock,
  Mail,
  Moon,
  QrCode,
  ShieldCheck,
  Sliders,
  Sun,
  Truck,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageInfoButton, PageInfoPanel } from './PageInfoPanel';
import type { IndustryType, Organization, Role } from '../types/domain';

const ROLE_META: Record<
  Role,
  { label: string; summary: string; icon: React.ReactNode }
> = {
  manufacturer: {
    label: 'Manufacturer',
    summary: 'Manage carbon footprints, BOMs, procurement, inventory, and outbound dispatches',
    icon: <Factory className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
  },
  supplier: {
    label: 'Supplier',
    summary: 'View assigned BOM nodes & deliveries only, submit activity data & evidence',
    icon: <Truck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  },
  auditor: {
    label: 'Auditor',
    summary: 'Read-only assurance across lineage, calculation traces, and SHA-256 ledger checks',
    icon: <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
  },
  admin: {
    label: 'Admin',
    summary: 'Manage versioned emission factors, industry templates, thresholds & tamper demo',
    icon: <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
  },
  public: {
    label: 'Public Viewer',
    summary: 'Scan QR product passport with non-confidential carbon intensity only',
    icon: <QrCode className="w-4 h-4 text-slate-600 dark:text-slate-400" />,
  },
};

const INDUSTRIES: IndustryType[] = [
  'Automotive',
  'Electronics',
  'Mining',
  'Food & Agriculture',
  'Textiles',
  'Construction',
  'Chemicals',
];

export const LoginScreen: React.FC = () => {
  const {
    db,
    loginAsUser,
    loginWithCredentials,
    registerBusiness,
    openPublicPassport,
    startTour,
    darkMode,
    toggleDarkMode,
  } = useApp();

  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('ananya.rao@apexev.in');
  const [password, setPassword] = useState('apex2026');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);

  // Registration form fields
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState<Organization['type']>('manufacturer');
  const [industryFocus, setIndustryFocus] = useState<IndustryType>('Automotive');
  const [region, setRegion] = useState('India');
  const [registrationCode, setRegistrationCode] = useState('');
  const [userName, setUserName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  if (!db) return null;

  const orgMap = new Map(db.organizations.map((o) => [o.id, o]));

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    const res = await loginWithCredentials(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Authentication failed. Check your business email and passcode.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    const res = await registerBusiness({
      businessName,
      businessType,
      industryFocus,
      region,
      registrationCode,
      userName,
      email: regEmail,
      password: regPassword,
    });
    setSubmitting(false);
    if (!res.ok) {
      setAuthError(res.error ?? 'Unable to register business account.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm">
              CT
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                CapAndTrace
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                Industrial Supply Chain & Scope 3 Carbon Ledger
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <PageInfoButton
              onClick={() => setInfoPanelOpen((prev) => !prev)}
              isOpen={infoPanelOpen}
            />
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={startTour}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4" />
              <span>Start Guided Tour</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-8">
        <div className="max-w-3xl">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-2">
            Enterprise Carbon Accounting & Supply Chain Traceability
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance mb-3">
            Sign in to your business workspace
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Authenticate with your registered business credentials to access your organization&apos;s Scope 1–3 Carbon Emissions Dashboard and Product &amp; Supply Chain Ledger. Strict tenant isolation ensures each business sees only its own data.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Credential Sign-In / Registration Card */}
          <section className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-sm">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError('');
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                  authMode === 'signin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Business Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                  authMode === 'register'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Business</span>
              </button>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
              >
                {authError}
              </div>
            )}

            {authMode === 'signin' ? (
              <form onSubmit={handleSignInSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="business-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Business Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="business-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="business-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="business-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your passcode"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white transition-colors"
                >
                  <span>{submitting ? 'Verifying Credentials…' : 'Sign In to Business Hub'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Passcodes are verified via salted Web Crypto SHA-256 digests. Click &quot;Fill Credentials&quot; on any registered demo business on the right to test multi-business isolation (e.g., Apex EV Motors vs NovaGrid Electronics).
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Business Name *</label>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Bharat Precision Castings"
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Business Role *</label>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as Organization['type'])}
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    >
                      <option value="manufacturer">Manufacturer</option>
                      <option value="supplier">Supplier</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Industry Sector *</label>
                    <select
                      value={industryFocus}
                      onChange={(e) => setIndustryFocus(e.target.value as IndustryType)}
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    >
                      {INDUSTRIES.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Region *</label>
                    <input
                      required
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="India / EU / US"
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Registration ID</label>
                    <input
                      value={registrationCode}
                      onChange={(e) => setRegistrationCode(e.target.value)}
                      placeholder="CIN / GST / LEI"
                      className="w-full text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Primary Contact Name *</label>
                    <input
                      required
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Full name"
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Business Email *</label>
                    <input
                      required
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="ops@company.com"
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium mb-1">Passcode (min 6 chars) *</label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create a secure business passcode"
                      className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  <span>{submitting ? 'Provisioning Workspace…' : 'Create Business Account'}</span>
                </button>
              </form>
            )}
          </section>

          {/* Right: Registered Demo Business Directory */}
          <section className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Registered Demo Businesses &amp; Roles
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Fill credentials into the login form or launch straight into a business session
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {db.users.length} accounts
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {db.users.map((user) => {
                const org = orgMap.get(user.organizationId);
                const meta = ROLE_META[user.role];
                return (
                  <div
                    key={user.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/70 dark:hover:border-emerald-500/70 transition-colors flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                            {meta.icon}
                          </div>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {meta.label}
                          </span>
                        </div>
                        {org?.registrationCode && (
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                            {org.registrationCode}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {org?.name ?? user.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {user.name} · {org?.region}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                        {meta.summary}
                      </p>
                      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5">
                        <div className="truncate">Email: {user.email}</div>
                        {user.demoPasscodeHint && (
                          <div>Passcode: {user.demoPasscodeHint}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('signin');
                          setAuthError('');
                          setEmail(user.email);
                          setPassword(user.demoPasscodeHint ?? '');
                        }}
                        className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        Fill Credentials
                      </button>
                      <button
                        type="button"
                        onClick={() => loginAsUser(user.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
                      >
                        <span>Quick Sign In</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <section className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-0.5">
              Public QR Product Passport (No Login Required)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Inspect public non-confidential carbon intensity and verification status for any product batch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => openPublicPassport('pass-ev-2026-b01')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>EV Chassis (EV-2026-B01)</span>
            </button>
            <button
              onClick={() => openPublicPassport('pass-food-2026-b01')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Tomato Sauce (FOOD-2026-B01)</span>
            </button>
          </div>
        </section>
      </main>

      <PageInfoPanel
        isOpen={infoPanelOpen}
        onClose={() => setInfoPanelOpen(false)}
        guideKey={authMode === 'register' ? 'login-register' : 'login-signin'}
      />
    </div>
  );
};
