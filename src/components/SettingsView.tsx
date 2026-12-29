import { BadgeCheck, Globe, LogOut, Moon, Shield, Sun, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { LanguageCode, SelfUser } from '../types';

interface SettingsViewProps {
  me: SelfUser;
  darkMode: boolean;
  onToggleTheme: () => void;
  onUpdatedMe: (user: SelfUser) => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  me,
  darkMode,
  onToggleTheme,
  onUpdatedMe,
  onLogout,
  onToast,
}: SettingsViewProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [verifyCategory, setVerifyCategory] = useState('Creator');
  const [verifyReason, setVerifyReason] = useState('');

  async function updatePrivacy(patch: Record<string, unknown>) {
    try {
      const res = await api<{ user: SelfUser }>('/api/me/privacy', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onUpdatedMe(res.user);
      onToast('Privacy settings saved');
    } catch {
      onToast('Could not save settings');
    }
  }

  async function updateLanguage(language: LanguageCode) {
    try {
      const res = await api<{ user: SelfUser }>('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ language }),
      });
      onUpdatedMe(res.user);
      onToast('Language updated');
    } catch {
      onToast('Could not update language');
    }
  }

  async function requestVerification(e: FormEvent) {
    e.preventDefault();
    if (!verifyReason.trim()) return;
    try {
      await api('/api/verification-requests', {
        method: 'POST',
        body: JSON.stringify({ category: verifyCategory, reason: verifyReason }),
      });
      setVerifyReason('');
      onToast('Verification request submitted to Admin');
    } catch {
      onToast('Could not submit request');
    }
  }

  async function deleteAccount() {
    try {
      await api('/api/me', { method: 'DELETE' });
      onLogout();
    } catch {
      onToast('Could not delete account');
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      <h2 className="font-display text-xl font-bold tracking-tight">Settings & Privacy</h2>

      {/* Appearance & Language */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
        <h3 className="font-display font-semibold text-sm">Appearance & Language</h3>
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">Theme Mode</div>
            <div className="text-xs text-slate-500">Switch between dark and light interface.</div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Globe className="w-4 h-4 text-slate-400" />
            Language
          </div>
          <select
            value={me.language}
            onChange={(e) => updateLanguage(e.target.value as LanguageCode)}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090B10] px-3 text-xs font-medium"
          >
            <option value="en">English</option>
            <option value="es">Español</option>
            <option value="hi">हिन्दी</option>
            <option value="fr">Français</option>
          </select>
        </div>
      </section>

      {/* Profile Picture Viewer Tracking Settings */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
        <div>
          <h3 className="font-display font-semibold text-sm">Profile Picture Viewer Tracking</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Records genuine in-app avatar views only. Your viewer list is strictly private to you.
          </p>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium">Enable profile picture view tracking</div>
            <div className="text-xs text-slate-500">Allow ConnectX to log who opens your profile photo.</div>
          </div>
          <input
            type="checkbox"
            checked={me.trackProfileViews}
            onChange={(e) => updatePrivacy({ trackProfileViews: e.target.checked })}
            className="w-5 h-5 accent-blue-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium">Notify me of new profile picture views</div>
            <div className="text-xs text-slate-500">Receive a real-time alert when someone new views your photo.</div>
          </div>
          <input
            type="checkbox"
            checked={me.notifyProfileViews}
            onChange={(e) => updatePrivacy({ notifyProfileViews: e.target.checked })}
            className="w-5 h-5 accent-blue-600"
          />
        </label>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">Repeat view cooldown</div>
            <div className="text-xs text-slate-500">Prevent repeated views from the same person inflating count.</div>
          </div>
          <select
            value={me.profileViewCooldownMinutes}
            onChange={(e) => updatePrivacy({ profileViewCooldownMinutes: Number(e.target.value) })}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090B10] px-3 text-xs font-medium"
          >
            <option value={0}>No cooldown</option>
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
            <option value={60}>1 hour</option>
            <option value={1440}>24 hours</option>
          </select>
        </div>
      </section>

      {/* Account Privacy & Security */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-4">
        <h3 className="font-display font-semibold text-sm flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-500" />
          Privacy & Security
        </h3>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium">Private account</div>
            <div className="text-xs text-slate-500">Only approved followers can see your posts and reels.</div>
          </div>
          <input
            type="checkbox"
            checked={me.isPrivate}
            onChange={(e) => updatePrivacy({ isPrivate: e.target.checked })}
            className="w-5 h-5 accent-blue-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium">Two-factor authentication (OTP)</div>
            <div className="text-xs text-slate-500">Require a 6-digit code whenever signing in.</div>
          </div>
          <input
            type="checkbox"
            checked={me.twoFactorEnabled}
            onChange={(e) => updatePrivacy({ twoFactorEnabled: e.target.checked })}
            className="w-5 h-5 accent-blue-600"
          />
        </label>

        <div className="flex items-center justify-between gap-4">
          <div className="text-sm font-medium">Who can message you</div>
          <select
            value={me.messagePrivacy}
            onChange={(e) => updatePrivacy({ messagePrivacy: e.target.value })}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090B10] px-3 text-xs font-medium"
          >
            <option value="everyone">Everyone</option>
            <option value="followers">Followers only</option>
            <option value="nobody">No one</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="text-sm font-medium">Who can view your stories</div>
          <select
            value={me.storyPrivacy}
            onChange={(e) => updatePrivacy({ storyPrivacy: e.target.value })}
            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090B10] px-3 text-xs font-medium"
          >
            <option value="everyone">Everyone</option>
            <option value="followers">Followers only</option>
          </select>
        </div>
      </section>

      {/* Verification Request */}
      {!me.isVerified && (
        <form
          onSubmit={requestVerification}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 space-y-3"
        >
          <h3 className="font-display font-semibold text-sm flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-blue-500" />
            Request Account Verification
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <select
              value={verifyCategory}
              onChange={(e) => setVerifyCategory(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-xs"
            >
              <option value="Creator">Creator</option>
              <option value="Brand">Brand / Organization</option>
              <option value="Artist">Artist / Musician</option>
              <option value="Journalist">Journalist</option>
            </select>
            <input
              type="text"
              required
              value={verifyReason}
              onChange={(e) => setVerifyReason(e.target.value)}
              placeholder="Brief reason for verification"
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090B10] px-3 text-xs"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Submit Verification Request
          </button>
        </form>
      )}

      {/* Session & Account Deletion */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] p-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onLogout}
          className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="h-10 px-4 rounded-xl border border-rose-500/40 text-rose-600 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Delete Account
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-rose-600 font-medium">Permanently delete?</span>
            <button
              type="button"
              onClick={deleteAccount}
              className="h-9 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
