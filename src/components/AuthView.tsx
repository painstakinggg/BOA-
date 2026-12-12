import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, UserCheck, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { UserProfile } from '../types/banking.ts';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
  initialMode?: 'customer' | 'admin';
}

type CustomerAuthMode = 'login' | 'register' | 'reset';

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated, initialMode = 'customer' }) => {
  const [portal, setPortal] = useState<'customer' | 'admin'>(initialMode);
  const [customerMode, setCustomerMode] = useState<CustomerAuthMode>('login');

  // Customer Login / Register states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Password reset demo states
  const [resetEmail, setResetEmail] = useState('customer@meridiancrest.demo');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [demoInboxCode, setDemoInboxCode] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');

  // Admin states
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminEmail, setAdminEmail] = useState('admin@meridiancrest.demo');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (portal === 'admin') {
      apiFetch<{ configured: boolean }>('/auth/admin-status')
        .then((res) => setAdminConfigured(res.configured))
        .catch(() => setAdminConfigured(true));
    }
  }, [portal]);

  const handleDemoCustomerSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/demo-customer', {
        method: 'POST',
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Unable to launch demo customer session.');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (customerMode === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter your demonstration email/username and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err: any) {
        setError(err?.message || 'Sign in failed.');
      } finally {
        setLoading(false);
      }
    } else if (customerMode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full demonstration name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid demonstration email address.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName: fullName.trim(), email: email.trim(), password }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err: any) {
        setError(err?.message || 'Registration failed.');
      } finally {
        setLoading(false);
      }
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!resetEmail.trim()) {
      setError('Enter your demonstration email or username.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; demoInboxCode: string; email: string }>('/auth/request-reset', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      setDemoInboxCode(res.demoInboxCode);
      setResetEmail(res.email);
      setResetStep('verify');
      setSuccessMsg(`Simulated reset code generated for ${res.email}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to generate reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!resetCode.trim() || newPassword.length < 8) {
      setError('Enter the 6-digit simulated code and a new password (min 8 characters).');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail.trim(),
          code: resetCode.trim(),
          newPassword,
        }),
      });
      setSuccessMsg(res.message);
      setEmail(resetEmail.trim());
      setPassword('');
      setDemoInboxCode(null);
      setResetStep('request');
      setCustomerMode('login');
    } catch (err: any) {
      setError(err?.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (adminConfigured === false) {
      if (adminPassword.length < 8) {
        setError('Administrator password must be at least 8 characters.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/admin-claim', {
          method: 'POST',
          body: JSON.stringify({ password: adminPassword }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err: any) {
        setError(err?.message || 'Unable to initialize administrator account.');
      } finally {
        setLoading(false);
      }
    } else {
      if (!adminEmail.trim() || !adminPassword) {
        setError('Please enter administrator email/username and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/admin-login', {
          method: 'POST',
          body: JSON.stringify({ email: adminEmail.trim(), password: adminPassword }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err: any) {
        setError(err?.message || 'Administrator sign in failed.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-col justify-between">
      {/* Top Burgundy Brand Header */}
      <header className="bg-white border-b border-gray-200 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#9E1B32] flex items-center justify-center text-white font-bold text-lg tracking-tight">
              M
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-gray-900 leading-tight whitespace-nowrap">
                Meridian Crest Bank
              </h1>
              <p className="text-[11px] text-gray-500 leading-tight">
                Simulated Online Banking Demonstration
              </p>
            </div>
          </div>

          <div className="flex items-center bg-gray-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setPortal('customer');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                portal === 'customer' ? 'bg-white text-[#9E1B32] shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Customer Banking
            </button>
            <button
              type="button"
              onClick={() => {
                setPortal('admin');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                portal === 'admin' ? 'bg-white text-[#9E1B32] shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Admin Console
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-4">
          {/* Demonstration Notice Banner */}
          <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 text-xs text-gray-600 flex items-start gap-2.5 shadow-xs">
            <ShieldCheck className="w-4 h-4 text-[#0167C2] shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-gray-900">Simulated Demonstration Environment:</span>{' '}
              Meridian Crest Bank is a fictional institution. All balances, transfers, and cards are simulated. Never enter real bank passwords, card numbers, or PINs.
            </div>
          </div>

          {portal === 'customer' ? (
            <div className="bg-white rounded-xl shadow-[0_2px_14px_rgba(0,0,0,0.07)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-6 py-4 text-white">
                <h2 className="text-lg font-bold">
                  {customerMode === 'login' && 'Customer Online Banking Sign In'}
                  {customerMode === 'register' && 'Create Demonstration Profile'}
                  {customerMode === 'reset' && 'Reset Demonstration Password'}
                </h2>
                <p className="text-xs text-white/85 mt-0.5">
                  Access simulated checking, savings, credit card, transfers &amp; bill pay
                </p>
              </div>

              <div className="p-6 space-y-5">
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {customerMode === 'login' && (
                  <>
                    <div className="bg-[#EFF4FA] border border-[#D4E3F5] rounded-lg p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#004A8F]">Instant Demonstration Access</p>
                          <p className="text-[11px] text-gray-600 mt-0.5">
                            Explore pre-loaded Credit Card, Savings, and Checking accounts as Demo Customer.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleDemoCustomerSignIn}
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" />
                        {loading ? 'Signing In...' : 'Continue as Demo Customer'}
                      </button>
                    </div>

                    <div className="relative flex py-1 items-center">
                      <div className="grow border-t border-gray-200" />
                      <span className="shrink mx-3 text-[11px] font-medium text-gray-400">
                        Or sign in with demo credentials
                      </span>
                      <div className="grow border-t border-gray-200" />
                    </div>

                    <form onSubmit={handleCustomerSubmit} className="space-y-4">
                      <div>
                        <label htmlFor="cust-email" className="block text-xs font-semibold text-gray-700 mb-1">
                          Demo Email or Username
                        </label>
                        <input
                          id="cust-email"
                          type="text"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="customer@meridiancrest.demo"
                          className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="cust-password" className="block text-xs font-semibold text-gray-700">
                            Demo Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomerMode('reset');
                              setError(null);
                              setSuccessMsg(null);
                            }}
                            className="text-xs font-medium text-[#0167C2] hover:underline cursor-pointer"
                          >
                            Forgot / Set Demo Password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="cust-password"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter demonstration password"
                            className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 p-1 cursor-pointer"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 bg-[#9E1B32] hover:bg-[#821528] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        {loading ? 'Signing In...' : 'Sign In to Demo Banking'}
                      </button>
                    </form>

                    <div className="pt-2 border-t border-gray-100 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerMode('register');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                      >
                        Create a New Simulated Customer Account
                      </button>
                    </div>
                  </>
                )}

                {customerMode === 'register' && (
                  <form onSubmit={handleCustomerSubmit} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerMode('login');
                        setError(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                    </button>

                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-semibold text-gray-700 mb-1">
                        Demonstration Full Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Taylor Bennett"
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                      />
                    </div>

                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-semibold text-gray-700 mb-1">
                        Demonstration Email
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="taylor@example.demo"
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                      />
                    </div>

                    <div>
                      <label htmlFor="reg-pass" className="block text-xs font-semibold text-gray-700 mb-1">
                        Create Demo Password (min 8 chars)
                      </label>
                      <div className="relative">
                        <input
                          id="reg-pass"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Choose a unique demo password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 p-1 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {loading ? 'Creating Demo Profile...' : 'Create Demo Account'}
                    </button>
                  </form>
                )}

                {customerMode === 'reset' && (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerMode('login');
                        setError(null);
                        setDemoInboxCode(null);
                        setResetStep('request');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                    </button>

                    {resetStep === 'request' ? (
                      <form onSubmit={handleRequestReset} className="space-y-4">
                        <p className="text-xs text-gray-600">
                          Enter your demonstration email or username to receive a simulated 6-digit verification code in our on-screen demo inbox.
                        </p>
                        <div>
                          <label htmlFor="reset-email" className="block text-xs font-semibold text-gray-700 mb-1">
                            Demo Email or Username
                          </label>
                          <input
                            id="reset-email"
                            type="text"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-4 bg-[#0167C2] hover:bg-[#00529B] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          {loading ? 'Generating Code...' : 'Send Simulated Reset Code'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyReset} className="space-y-4">
                        {demoInboxCode && (
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                            <p className="font-bold">Simulated Demo Inbox</p>
                            <p className="mt-1">
                              Your simulated password reset code is:{' '}
                              <span className="font-mono font-bold text-sm">{demoInboxCode}</span>
                            </p>
                          </div>
                        )}
                        <div>
                          <label htmlFor="reset-code" className="block text-xs font-semibold text-gray-700 mb-1">
                            6-Digit Reset Code
                          </label>
                          <input
                            id="reset-code"
                            type="text"
                            value={resetCode}
                            onChange={(e) => setResetCode(e.target.value)}
                            placeholder="123456"
                            className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                          />
                        </div>
                        <div>
                          <label htmlFor="reset-new-pass" className="block text-xs font-semibold text-gray-700 mb-1">
                            New Demo Password (min 8 chars)
                          </label>
                          <div className="relative">
                            <input
                              id="reset-new-pass"
                              type={showNewPassword ? 'text' : 'password'}
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword(!showNewPassword)}
                              aria-label="Toggle password visibility"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 p-1 cursor-pointer"
                            >
                              {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-4 bg-[#9E1B32] hover:bg-[#821528] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          {loading ? 'Updating Password...' : 'Confirm Password Reset'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ADMINISTRATOR AUTHENTICATION PORTAL */
            <div className="bg-white rounded-xl shadow-[0_2px_14px_rgba(0,0,0,0.07)] overflow-hidden">
              <div className="bg-[#012169] px-6 py-4 text-white flex items-center gap-3">
                <Lock className="w-5 h-5 text-blue-200 shrink-0" />
                <div>
                  <h2 className="text-lg font-bold">
                    {adminConfigured === false
                      ? 'First-Run Administrator Setup'
                      : 'Administrator Operations Portal'}
                  </h2>
                  <p className="text-xs text-blue-100 mt-0.5">
                    Protected role-based access for simulated banking oversight
                  </p>
                </div>
              </div>

              <form onSubmit={handleAdminSubmit} className="p-6 space-y-4">
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{error}</span>
                  </div>
                )}

                {adminConfigured === false ? (
                  <>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-900">
                      No administrator passcode has been configured yet. Create the initial demonstration administrator password below to lock and activate the Admin Console (`admin@meridiancrest.demo`).
                    </div>

                    <div>
                      <label htmlFor="adm-setup-pass" className="block text-xs font-semibold text-gray-700 mb-1">
                        Set Administrator Password (min 8 chars)
                      </label>
                      <div className="relative">
                        <input
                          id="adm-setup-pass"
                          type={showAdminPassword ? 'text' : 'password'}
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Create strong demo admin password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012169]/30 focus:border-[#012169]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword(!showAdminPassword)}
                          aria-label="Toggle admin password visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 p-1 cursor-pointer"
                        >
                          {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="adm-setup-confirm" className="block text-xs font-semibold text-gray-700 mb-1">
                        Confirm Administrator Password
                      </label>
                      <input
                        id="adm-setup-confirm"
                        type={showAdminPassword ? 'text' : 'password'}
                        value={adminConfirmPassword}
                        onChange={(e) => setAdminConfirmPassword(e.target.value)}
                        placeholder="Re-enter administrator password"
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012169]/30 focus:border-[#012169]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-[#012169] hover:bg-[#00174A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {loading ? 'Initializing Admin Console...' : 'Save Password & Enter Admin Console'}
                    </button>
                  </>
                ) : (
                  <>
                    <div>
                      <label htmlFor="adm-email" className="block text-xs font-semibold text-gray-700 mb-1">
                        Administrator Email or Username
                      </label>
                      <input
                        id="adm-email"
                        type="text"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012169]/30 focus:border-[#012169]"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-pass" className="block text-xs font-semibold text-gray-700 mb-1">
                        Administrator Password
                      </label>
                      <div className="relative">
                        <input
                          id="adm-pass"
                          type={showAdminPassword ? 'text' : 'password'}
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Enter administrator password"
                          className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#012169]/30 focus:border-[#012169]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword(!showAdminPassword)}
                          aria-label="Toggle admin password visibility"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 p-1 cursor-pointer"
                        >
                          {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-[#012169] hover:bg-[#00174A] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {loading ? 'Verifying Admin Session...' : 'Sign In to Admin Console'}
                    </button>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      </main>

      <footer className="py-4 px-4 text-center text-xs text-gray-500 border-t border-gray-200 bg-white">
        Meridian Crest Bank · Fictional Simulated Banking Demonstration · Not a Real Financial Institution
      </footer>
    </div>
  );
};
