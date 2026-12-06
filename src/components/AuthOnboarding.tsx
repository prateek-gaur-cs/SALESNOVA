import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Database,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setSessionToken } from '../lib/api';
import type { BusinessProfile, UserProfile } from '../types/salesnova';

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile, businesses: BusinessProfile[]) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('Founder & Owner');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      setSessionToken(null);
      await signInWithPopup(auth, googleAuthProvider);
      const data = await apiFetch<{ user: UserProfile; businesses: BusinessProfile[] }>('/api/auth/me');
      onAuthenticated(data.user, data.businesses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { fullName, jobTitle, email, password }
          : { email, password };
      const res = await apiFetch<{
        token: string;
        user: UserProfile;
        businesses: BusinessProfile[];
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setSessionToken(res.token);
      onAuthenticated(res.user, res.businesses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1530] flex flex-col lg:flex-row">
      {/* Left Brand Showcase */}
      <div className="lg:w-[48%] xl:w-[52%] p-8 lg:p-14 xl:p-16 flex flex-col justify-between bg-gradient-to-br from-[#0B1530] via-[#101D3A] to-[#14264B] text-white border-b lg:border-b-0 lg:border-r border-white/10">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#3B82F6] flex items-center justify-center shadow-sm">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-white">
              SALESNOVA
            </span>
          </div>

          <div className="mt-14 max-w-xl">
            <p className="text-sm font-medium text-[#93C5FD] tracking-wide">
              E-Commerce Business Intelligence
            </p>
            <h1 className="mt-3 font-display text-3xl lg:text-4xl xl:text-[42px] font-bold leading-[1.14] text-white">
              Turn Your Sales Data Into Smarter Business Decisions.
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-slate-300">
              Upload CSV or Excel order files, clean anomalies with Python, explore live revenue
              and profitability trends, query your relational database with SQL, and ask Gemini AI
              grounded questions about your store performance.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-xl pt-8 border-t border-white/10">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Database className="w-4 h-4 text-[#60A5FA]" />
                <span>Python Cleaning & Cloud SQL</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Automatic duplicate detection, date standardization, and read-only SQL analytics per
                business workspace.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="w-4 h-4 text-[#60A5FA]" />
                <span>Grounded Gemini AI Analyst</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Every recommendation cites verified revenue, margin, and discount figures from your
                actual uploaded dataset.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-[#60A5FA]" />
                <span>Isolated Business Accounts</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Strict business-level data isolation separating your live store records from demo
                sandboxes.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <CheckCircle2 className="w-4 h-4 text-[#60A5FA]" />
                <span>Executive PDF, XLSX & CSV</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Export boardroom-ready sales, product, customer, and profitability reports in one
                click.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-12 text-xs text-slate-400">
          SALESNOVA Analytics Platform · Secure Multi-Tenant E-Commerce BI
        </p>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 bg-[#F4F7FC] flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-[440px] bg-white rounded-xl border border-slate-200/90 shadow-sm p-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#0B1530]">
                {mode === 'login' ? 'Sign in to SALESNOVA' : 'Create your account'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {mode === 'login'
                  ? 'Access your business analytics workspace.'
                  : 'Register to set up your e-commerce workspace.'}
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F7FC] rounded-lg mb-6 border border-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#0B1530] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-[#0B1530] shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          {/* Google Sign-In Primary Button */}
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#0B1530] hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">or with email & password</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Business Owner"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@yourstore.com"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#0B1530] text-white text-sm font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-50"
            >
              <span>
                {loading
                  ? 'Please wait...'
                  : mode === 'register'
                    ? 'Create Account & Continue'
                    : 'Sign In'}
              </span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

interface BusinessSetupProps {
  user: UserProfile;
  onCreated: (business: BusinessProfile, openUpload: boolean) => void;
  onSignOut: () => void;
}

export const BusinessSetupScreen: React.FC<BusinessSetupProps> = ({
  user,
  onCreated,
  onSignOut,
}) => {
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Multi-Category E-Commerce');
  const [country, setCountry] = useState('United States');
  const [currency, setCurrency] = useState('USD');
  const [targetMarginPct, setTargetMarginPct] = useState('22');
  const [startMode, setStartMode] = useState<'demo' | 'upload'>('demo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ business: BusinessProfile }>('/api/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name,
          businessType,
          country,
          currency,
          targetMarginPct: Number(targetMarginPct) || 20,
          loadDemo: startMode === 'demo',
        }),
      });
      onCreated(res.business, startMode === 'upload');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] flex flex-col">
      <header className="bg-[#0B1530] text-white px-6 py-4 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#3B82F6] flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-bold tracking-tight">SALESNOVA</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-300">
          <span>{user.email}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="text-white hover:text-[#93C5FD] font-medium transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-lg bg-[#0B1530] text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#0B1530]">
                Set Up Your Business Workspace
              </h1>
              <p className="text-sm text-slate-500">
                Your datasets, SQL tables, and AI insights stay strictly isolated inside your
                business account.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Business Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Northstar Retail Co."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Business Type
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                >
                  <option>Multi-Category E-Commerce</option>
                  <option>Direct-to-Consumer (DTC) Brand</option>
                  <option>Small Retail Store</option>
                  <option>Marketplace Seller (Amazon / Shopify)</option>
                  <option>B2B Wholesale Distributor</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Country</label>
                <input
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Reporting Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                >
                  <option value="USD">USD ($) — US Dollar</option>
                  <option value="EUR">EUR (€) — Euro</option>
                  <option value="GBP">GBP (£) — British Pound</option>
                  <option value="INR">INR (₹) — Indian Rupee</option>
                  <option value="CAD">CAD ($) — Canadian Dollar</option>
                  <option value="AUD">AUD ($) — Australian Dollar</option>
                  <option value="SGD">SGD ($) — Singapore Dollar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Target Profit Margin (%)
                </label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={targetMarginPct}
                  onChange={(e) => setTargetMarginPct(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-semibold text-[#0B1530] mb-3">
                How would you like to get started?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStartMode('demo')}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    startMode === 'demo'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/5'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#0B1530]">
                    Load Sample Retail Dataset
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Explore all 15 pages immediately with clearly labeled demo data. Upload your own
                    file anytime to switch.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setStartMode('upload')}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    startMode === 'upload'
                      ? 'border-[#3B82F6] bg-[#3B82F6]/5'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#0B1530]">
                    Upload My Own CSV / Excel
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Start with a clean workspace and go straight to the Data Upload Center to import
                    your store sales.
                  </p>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#0B1530] text-white text-sm font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-50"
              >
                <span>
                  {loading
                    ? startMode === 'demo'
                      ? 'Preparing Workspace & Demo Data...'
                      : 'Creating Workspace...'
                    : 'Launch SALESNOVA Workspace'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
