import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ArrowLeft, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { UserProfile } from '../types/banking.ts';

interface AuthViewProps {
  onAuthenticated: (user: UserProfile) => void;
  initialMode?: 'customer' | 'admin';
}

type CustomerAuthMode = 'login' | 'login-otp' | 'register' | 'reset';

type LoginResponse =
  | {
      requiresOtp: true;
      challengeToken: string;
      maskedEmail: string;
      expiresInSeconds: number;
      cooldownSeconds?: number;
    }
  | {
      requiresOtp?: false;
      token: string;
      user: UserProfile;
    };

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated, initialMode = 'customer' }) => {
  const [portal, setPortal] = useState<'customer' | 'admin'>(initialMode);
  const [customerMode, setCustomerMode] = useState<CustomerAuthMode>('login');

  // Customer Login / Register states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Pending login OTP states
  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);

  // Password reset demo states
  const [resetEmail, setResetEmail] = useState('Painstakingweb@gmail.com');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [demoInboxCode, setDemoInboxCode] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');

  // Admin states
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminEmail, setAdminEmail] = useState('admin@example.com');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (portal === 'admin') {
      apiFetch<{ configured: boolean }>('/auth/admin-status')
        .then(() => setAdminConfigured(true))
        .catch(() => setAdminConfigured(true));
    }
  }, [portal]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (customerMode === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter your email/username and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiFetch<LoginResponse>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if ('requiresOtp' in res && res.requiresOtp) {
          setOtpChallengeToken(res.challengeToken);
          setOtpMaskedEmail(res.maskedEmail);
          setOtpCode('');
          setOtpCooldown(res.cooldownSeconds ?? 60);
          setCustomerMode('login-otp');
          setSuccessMsg(`We sent a 6-digit verification code to ${res.maskedEmail}.`);
          return;
        }
        if ('token' in res && res.token) {
          setAuthToken(res.token);
          onAuthenticated(res.user);
        }
      } catch (err: any) {
        setError(err?.message || 'Sign in failed.');
      } finally {
        setLoading(false);
      }
    } else if (customerMode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid email address.');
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

  const handlePreviewCustomerLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/demo-customer', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Unable to open the sample customer account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!otpChallengeToken) {
      setError('Your verification session expired. Please sign in again.');
      setCustomerMode('login');
      return;
    }

    const cleanedCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanedCode)) {
      setError('Please enter the 6-digit verification code from your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/auth/verify-login-otp', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: otpChallengeToken,
          code: cleanedCode,
        }),
      });
      setOtpChallengeToken(null);
      setOtpCode('');
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendLoginOtp = async () => {
    if (!otpChallengeToken || otpCooldown > 0) return;
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ ok: boolean; cooldownSeconds?: number }>('/auth/resend-login-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeToken: otpChallengeToken }),
      });
      setOtpCooldown(res.cooldownSeconds ?? 60);
      setSuccessMsg(`A new 6-digit verification code was sent to ${otpMaskedEmail}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to resend verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!resetEmail.trim()) {
      setError('Enter your email or username.');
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
      setSuccessMsg(`Reset code generated for ${res.email}.`);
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
      setError('Enter the 6-digit code and a new password (min 8 characters).');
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
                Meridian Commercial Bank
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md space-y-4">
          {portal === 'customer' ? (
            <div className="bg-white rounded-xl shadow-[0_2px_14px_rgba(0,0,0,0.07)] overflow-hidden">
              <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-6 py-4 text-white">
                <h2 className="text-lg font-bold">
                  {customerMode === 'login' && 'Customer Online Banking Sign In'}
                  {customerMode === 'login-otp' && 'Verify Your Identity'}
                  {customerMode === 'register' && 'Create Profile'}
                  {customerMode === 'reset' && 'Reset Password'}
                </h2>
                <p className="text-xs text-white/85 mt-0.5">
                  Access checking, savings, credit card, transfers &amp; bill pay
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
                    <form onSubmit={handleCustomerSubmit} className="space-y-4">
                      <div>
                        <label htmlFor="cust-email" className="block text-xs font-semibold text-gray-700 mb-1">
                          Email or Username
                        </label>
                        <input
                          id="cust-email"
                          type="text"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Enter email address or username"
                          className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label htmlFor="cust-password" className="block text-xs font-semibold text-gray-700">
                            Password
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
                            Forgot / Set Password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="cust-password"
                            type={showPassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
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
                        {loading ? 'Sending Verification Code...' : 'Sign In'}
                      </button>
                    </form>

                    <div className="pt-4 border-t border-gray-100 space-y-2">
                      <button
                        type="button"
                        onClick={handlePreviewCustomerLogin}
                        disabled={loading}
                        className="w-full py-2.5 px-4 border border-[#9E1B32] text-[#9E1B32] hover:bg-[#9E1B32]/5 disabled:opacity-60 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        {loading ? 'Opening Sample Account...' : 'Explore Sample Customer Account'}
                      </button>
                      <p className="text-[11px] text-center text-gray-500">Preview access · Simulated account information only</p>
                    </div>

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
                        Create a Customer Account
                      </button>
                    </div>
                  </>
                )}

                {customerMode === 'login-otp' && (
                  <form onSubmit={handleVerifyLoginOtp} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerMode('login');
                        setOtpChallengeToken(null);
                        setOtpCode('');
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
                    </button>

                    <p className="text-xs text-gray-600 leading-relaxed">
                      Enter the 6-digit verification code sent to{' '}
                      <span className="font-semibold text-gray-900">{otpMaskedEmail}</span>. The code
                      expires in 10 minutes.
                    </p>

                    <div>
                      <label htmlFor="login-otp-code" className="block text-xs font-semibold text-gray-700 mb-1">
                        6-Digit Verification Code
                      </label>
                      <input
                        id="login-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otpCode.length !== 6}
                      className="w-full py-2.5 px-4 bg-[#9E1B32] hover:bg-[#821528] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                    >
                      {loading ? 'Verifying Code...' : 'Verify & Sign In'}
                    </button>

                    <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
                      <span className="text-gray-500">Didn&rsquo;t get the email?</span>
                      <button
                        type="button"
                        disabled={loading || otpCooldown > 0}
                        onClick={handleResendLoginOtp}
                        className="inline-flex items-center gap-1 font-semibold text-[#0167C2] hover:underline disabled:text-gray-400 disabled:no-underline cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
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
                        Full Name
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
                        Email Address
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="taylor@example.com"
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                      />
                    </div>

                    <div>
                      <label htmlFor="reg-pass" className="block text-xs font-semibold text-gray-700 mb-1">
                        Create Password (min 8 chars)
                      </label>
                      <div className="relative">
                        <input
                          id="reg-pass"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Choose a password"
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
                      {loading ? 'Creating Profile...' : 'Create Account'}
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
                          Enter your email or username to receive a 6-digit verification code in the on-screen inbox.
                        </p>
                        <div>
                          <label htmlFor="reset-email" className="block text-xs font-semibold text-gray-700 mb-1">
                            Email or Username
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
                          {loading ? 'Generating Code...' : 'Send Reset Code'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleVerifyReset} className="space-y-4">
                        {demoInboxCode && (
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
                            <p className="font-bold">On-screen Inbox</p>
                            <p className="mt-1">
                              Your password reset code is:{' '}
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
                            New Password (min 8 chars)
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
                    Protected role-based access for banking administration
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
                      No administrator passcode has been configured yet. Create the initial administrator password below to activate the Admin Console.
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
                          placeholder="Create a strong administrator password"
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
    </div>
  );
};
