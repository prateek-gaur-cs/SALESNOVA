import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, LogOut, Plus, Save, User } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { BusinessProfile, UserProfile } from '../types/salesnova';

// ============================================================================
// 14. BUSINESS SETTINGS PAGE
// ============================================================================
interface BusinessSettingsPageProps {
  business: BusinessProfile;
  businesses: BusinessProfile[];
  onUpdated: (biz: BusinessProfile) => void;
  onCreatedBusiness: (biz: BusinessProfile) => void;
  onSelectBusiness: (id: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const BusinessSettingsPage: React.FC<BusinessSettingsPageProps> = ({
  business,
  businesses,
  onUpdated,
  onCreatedBusiness,
  onSelectBusiness,
  onNotify,
}) => {
  const [name, setName] = useState(business.name);
  const [businessType, setBusinessType] = useState(business.businessType);
  const [country, setCountry] = useState(business.country);
  const [currency, setCurrency] = useState(business.currency);
  const [timezone, setTimezone] = useState(business.timezone);
  const [fiscalYearStart, setFiscalYearStart] = useState(business.fiscalYearStart);
  const [targetMarginPct, setTargetMarginPct] = useState(String(business.targetMarginPct));
  const [lowMarginThreshold, setLowMarginThreshold] = useState(
    String(business.preferences?.lowMarginThreshold ?? 12)
  );
  const [saving, setSaving] = useState(false);

  // Create new business modal/form
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('E-Commerce Store');
  const [newCountry, setNewCountry] = useState('United States');
  const [newCurrency, setNewCurrency] = useState('USD');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setName(business.name);
    setBusinessType(business.businessType);
    setCountry(business.country);
    setCurrency(business.currency);
    setTimezone(business.timezone);
    setFiscalYearStart(business.fiscalYearStart);
    setTargetMarginPct(String(business.targetMarginPct));
    setLowMarginThreshold(String(business.preferences?.lowMarginThreshold ?? 12));
  }, [business]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ business: BusinessProfile }>(`/api/businesses/${business.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name,
          businessType,
          country,
          currency,
          timezone,
          fiscalYearStart,
          targetMarginPct: Number(targetMarginPct) || 20,
          preferences: {
            ...business.preferences,
            lowMarginThreshold: Number(lowMarginThreshold) || 12,
          },
        }),
      });
      onUpdated(res.business);
      onNotify('success', 'Business profile and preferences updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update business settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch<{ business: BusinessProfile }>('/api/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          businessType: newType,
          country: newCountry,
          currency: newCurrency,
          loadDemo: false,
        }),
      });
      onCreatedBusiness(res.business);
      setNewName('');
      setShowNewForm(false);
      onNotify('success', `Created isolated workspace "${res.business.name}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create business.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-9 h-9 rounded-lg bg-[#0B1530] text-white flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1530]">
              Business Profile & Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Configure currency, regional metadata, and margin benchmarks for {business.name}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Business Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Business Type</label>
            <select
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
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
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
              <option value="CAD">CAD ($)</option>
              <option value="AUD">AUD ($)</option>
              <option value="SGD">SGD ($)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Timezone</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Fiscal Year Start
            </label>
            <select
              value={fiscalYearStart}
              onChange={(e) => setFiscalYearStart(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
            >
              <option>January</option>
              <option>April</option>
              <option>July</option>
              <option>October</option>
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
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Low-Margin Alert Threshold (%)
            </label>
            <input
              type="number"
              min="0"
              max="50"
              value={lowMarginThreshold}
              onChange={(e) => setLowMarginThreshold(e.target.value)}
              className="w-full px-3.5 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Changes...' : 'Save Business Settings'}</span>
          </button>
        </div>
      </form>

      {/* Multi-Business Workspaces */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1530]">
              Your Business Workspaces
            </h3>
            <p className="text-xs text-slate-500">
              Each business maintains strictly isolated datasets, SQL tables, and analytics.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewForm(!showNewForm)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1530] hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register New Business</span>
          </button>
        </div>

        {showNewForm && (
          <form
            onSubmit={handleCreateNew}
            className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New business name"
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="text"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              placeholder="Business type"
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
            />
            <input
              type="text"
              value={newCountry}
              onChange={(e) => setNewCountry(e.target.value)}
              placeholder="Country"
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
            />
            <div className="flex gap-2">
              <select
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="INR">INR</option>
              </select>
              <button
                type="submit"
                disabled={creating}
                className="flex-1 px-4 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Workspace'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100">
          {businesses.map((b) => (
            <div key={b.id} className="py-3 flex items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-[#0B1530]">{b.name}</p>
                <p className="text-slate-500">
                  {b.businessType} · {b.country} · {b.currency}
                </p>
              </div>
              {b.id === business.id ? (
                <span className="font-semibold text-[#16A34A]">Current Workspace</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectBusiness(b.id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-[#0B1530] hover:bg-slate-50"
                >
                  Switch
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 15. USER PROFILE & PASSWORD MANAGEMENT PAGE
// ============================================================================
interface UserProfilePageProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onSignOut: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const UserProfilePage: React.FC<UserProfilePageProps> = ({
  user,
  onUserUpdated,
  onSignOut,
  onNotify,
}) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [jobTitle, setJobTitle] = useState(user.jobTitle);
  const [phone, setPhone] = useState(user.phone);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, jobTitle, phone }),
      });
      onUserUpdated(res.user);
      onNotify('success', 'User profile updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      onNotify('error', 'New password and confirmation do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('success', 'Password updated successfully.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#14264B] text-white flex items-center justify-center font-bold text-sm">
              {(user.fullName || user.email).slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">Account Profile</h2>
              <p className="text-xs text-slate-500">
                {user.email} · Auth Provider: {user.authProvider}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Job Title</label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 000-0000"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50 text-slate-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>

      <form
        onSubmit={handleUpdatePassword}
        className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
          <KeyRound className="w-4 h-4 text-[#244A7C]" />
          <div>
            <h3 className="font-display text-sm font-bold text-[#0B1530]">Password Management</h3>
            <p className="text-xs text-slate-500">
              Set or update your password for email/password sign-in (hashed with scrypt on server)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Current Password
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder={user.authProvider === 'google' ? 'Optional for first password' : 'Current password'}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Confirm Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPwd}
            className="px-5 py-2.5 rounded-lg bg-[#244A7C] text-white text-xs font-semibold hover:bg-[#14264B] disabled:opacity-50"
          >
            {savingPwd ? 'Updating Password...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
};
