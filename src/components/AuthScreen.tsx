import { Eye, EyeOff, KeyRound, Mail, Phone, ShieldCheck, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, setToken } from '../lib/api';
import type { SelfUser } from '../types';
import { BrandLogo } from './BrandLogo';

interface AuthScreenProps {
  onAuthenticated: (user: SelfUser, notice?: string) => void;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'verify-otp';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [contactMethod, setContactMethod] = useState<'email' | 'phone'>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [pendingUser, setPendingUser] = useState<SelfUser | null>(null);
  const [pendingTarget, setPendingTarget] = useState('');
  const [pendingPurpose, setPendingPurpose] = useState<'verify_email' | 'verify_phone'>('verify_email');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await api<{
        token?: string;
        user?: SelfUser;
        requiresTwoFactor?: boolean;
        message?: string;
        devOtpCode?: string;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, otpCode: requires2FA ? otpCode : undefined }),
      });
      if (res.requiresTwoFactor) {
        setRequires2FA(true);
        setInfo(res.message || 'Enter your 6-digit 2FA code.');
        if (res.devOtpCode) setDevOtpHint(res.devOtpCode);
        return;
      }
      if (res.token && res.user) {
        setToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoLogin(emailAddr: string) {
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ token: string; user: SelfUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: emailAddr, password: 'Password123!' }),
      });
      setToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await api<{
        token: string;
        user: SelfUser;
        verificationOtp: string;
        verificationTarget: string;
        verificationPurpose: 'verify_email' | 'verify_phone';
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username,
          displayName,
          email: contactMethod === 'email' ? email : undefined,
          phone: contactMethod === 'phone' ? phone : undefined,
          password,
        }),
      });
      setToken(res.token);
      setPendingUser(res.user);
      setPendingTarget(res.verificationTarget);
      setPendingPurpose(res.verificationPurpose);
      setDevOtpHint(res.verificationOtp);
      setMode('verify-otp');
      setInfo(`Enter the 6-digit code sent to ${res.verificationTarget}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; user?: SelfUser }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          target: pendingTarget,
          purpose: pendingPurpose,
          code: otpCode,
        }),
      });
      const finalUser = res.user || pendingUser;
      if (finalUser) {
        onAuthenticated(finalUser, 'Account verified. Welcome to ConnectX.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid code');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestReset() {
    setError(null);
    setInfo(null);
    if (!identifier.trim()) {
      setError('Enter your email, phone, or username first.');
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ devOtpCode: string; message: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ target: identifier, purpose: 'reset_password' }),
      });
      setDevOtpHint(res.devOtpCode);
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code');
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ identifier, code: otpCode, newPassword }),
      });
      setMode('login');
      setOtpCode('');
      setNewPassword('');
      setDevOtpHint(null);
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50 dark:bg-[#090B10] text-slate-900 dark:text-slate-100">
      {/* Left Visual Showcase */}
      <div className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden bg-slate-950 text-white">
        <img
          src="/src/assets/images/connectx_post_tokyo_1798537554882.jpg"
          alt="ConnectX city moments"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/50 to-[#090B10]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <BrandLogo size={36} />
          <span className="font-display text-2xl font-bold tracking-tight">ConnectX</span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="font-display text-4xl xl:text-5xl font-bold tracking-tight leading-[1.1] [text-wrap:balance]">
            Moments, stories, reels, and real-time conversations in one space.
          </h1>
          <p className="text-slate-200/90 text-base leading-relaxed">
            Share lasting feeds, 24-hour stories, disappearing snaps with streaks, live broadcasts, and instant messaging — complete with owner-only profile picture view tracking.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300 font-medium">
            <span>24h Stories</span>
            <span aria-hidden="true">·</span>
            <span>Disappearing Snaps</span>
            <span aria-hidden="true">·</span>
            <span>Vertical Reels</span>
            <span aria-hidden="true">·</span>
            <span>Real-Time Chat & Calls</span>
            <span aria-hidden="true">·</span>
            <span>Profile Picture View Insights</span>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          ConnectX · Original social platform architecture
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-7 animate-cx-in">
          <div className="flex lg:hidden items-center gap-3 justify-center">
            <BrandLogo size={34} />
            <span className="font-display text-2xl font-bold tracking-tight">ConnectX</span>
          </div>

          <div className="space-y-1.5 text-center lg:text-left">
            <h2 className="font-display text-2xl font-bold tracking-tight">
              {mode === 'login' && 'Sign in to ConnectX'}
              {mode === 'register' && 'Create your account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'verify-otp' && 'Verify your account'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {mode === 'login' && 'Use your email, phone number, or username.'}
              {mode === 'register' && 'Pick a unique username and connect with friends.'}
              {mode === 'forgot' && 'Request a 6-digit reset code to regain access.'}
              {mode === 'verify-otp' && 'Confirm ownership using your 6-digit code.'}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
              {info}
            </div>
          )}
          {devOtpHint && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between">
              <span>Verification code (local preview):</span>
              <span className="font-mono font-semibold text-sm tracking-widest tabular-nums">{devOtpHint}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Email, phone, or username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="alex@connectx.app or @alexrivera"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setInfo(null);
                    }}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] pl-3.5 pr-11 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {requires2FA && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Two-factor OTP code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit code"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {busy ? 'Signing in...' : 'Sign in'}
              </button>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-slate-50 dark:bg-[#090B10] px-3 text-slate-500">Quick demo access</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin('alex@connectx.app')}
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] hover:bg-slate-100 dark:hover:bg-slate-800/80 text-xs font-medium transition-colors cursor-pointer"
                >
                  Alex · Admin
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin('maya@connectx.app')}
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] hover:bg-slate-100 dark:hover:bg-slate-800/80 text-xs font-medium transition-colors cursor-pointer"
                >
                  Maya · Creator
                </button>
              </div>

              <p className="text-center text-xs text-slate-500">
                Google Login requires Firebase or OAuth setup; email, phone, and OTP accounts work locally right now.
              </p>

              <p className="text-center text-sm text-slate-600 dark:text-slate-400 pt-1">
                New here?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setInfo(null);
                  }}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#11151E]">
                <button
                  type="button"
                  onClick={() => setContactMethod('email')}
                  className={`h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${contactMethod === 'email' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => setContactMethod('phone')}
                  className={`h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${contactMethod === 'phone' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  Phone
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Display name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Jordan Lee"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Username</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="jordanlee"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {contactMethod === 'email' ? (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Email address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Phone number</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 415 555 0199"
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                {busy ? 'Creating account...' : 'Sign up'}
              </button>

              <p className="text-center text-sm text-slate-600 dark:text-slate-400">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

          {mode === 'verify-otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  6-digit verification code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full h-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-4 text-center text-lg font-mono tracking-[0.4em] focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Verify & continue
              </button>
              {pendingUser && (
                <button
                  type="button"
                  onClick={() => onAuthenticated(pendingUser)}
                  className="w-full h-10 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Skip verification for now
                </button>
              )}
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Email, phone, or username
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="maya@connectx.app"
                    className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleRequestReset}
                    disabled={busy}
                    className="px-4 h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Send OTP
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">OTP code</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit code"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">New password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11151E] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                Reset password
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setDevOtpHint(null);
                }}
                className="w-full text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Back to sign in
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
