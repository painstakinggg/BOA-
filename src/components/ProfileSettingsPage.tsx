import React, { useEffect, useState } from 'react';
import { User, Shield, Bell, FileText, HelpCircle, Lock, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate } from '../lib/format.ts';
import type { StatementRecord, UserProfile } from '../types/banking.ts';

export type ProfileSection = 'profile' | 'settings' | 'statements' | 'help';

interface ProfileSettingsPageProps {
  user: UserProfile;
  initialSection?: ProfileSection;
  onUserUpdated: (user: UserProfile) => void;
}

export const ProfileSettingsPage: React.FC<ProfileSettingsPageProps> = ({
  user,
  initialSection = 'profile',
  onUserUpdated,
}) => {
  const [section, setSection] = useState<ProfileSection>(initialSection);

  // Profile fields
  const [fullName, setFullName] = useState(user.fullName);
  const [greetingName, setGreetingName] = useState(user.greetingName);
  const [phone, setPhone] = useState(user.phone);
  const [addressLine, setAddressLine] = useState(user.addressLine);
  const [city, setCity] = useState(user.city);
  const [stateCode, setStateCode] = useState(user.state);
  const [postalCode, setPostalCode] = useState(user.postalCode);

  // Security & notification & privacy toggles
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(user.twoFactorEnabled);
  const [loginAlerts, setLoginAlerts] = useState(user.loginAlerts);
  const [paperlessStatements, setPaperlessStatements] = useState(user.paperlessStatements);
  const [notifyTransfers, setNotifyTransfers] = useState(user.notifyTransfers);
  const [notifyBillPay, setNotifyBillPay] = useState(user.notifyBillPay);
  const [notifyDeposits, setNotifyDeposits] = useState(user.notifyDeposits);
  const [notifySecurity, setNotifySecurity] = useState(user.notifySecurity);

  // Statements
  const [statements, setStatements] = useState<StatementRecord[]>([]);
  const [viewingStatement, setViewingStatement] = useState<StatementRecord | null>(null);

  // Help ticket
  const [helpTopic, setHelpTopic] = useState('Accounts & Balances');
  const [helpMessage, setHelpMessage] = useState('');
  const [helpSubmitted, setHelpSubmitted] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [pinPassword, setPinPassword] = useState('');
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinSaving, setPinSaving] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (section === 'settings') {
      apiFetch<{ configured: boolean }>('/transaction-pin').then((res) => setPinConfigured(res.configured)).catch(() => setPinConfigured(false));
    }
    if (section === 'statements') {
      apiFetch<{ statements: StatementRecord[] }>('/statements').then((res) =>
        setStatements(res.statements)
      );
    }
  }, [section]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (fullName.trim().length < 2 || greetingName.trim().length < 1 || !phone.trim() || !addressLine.trim()) {
      setError('All personal and contact information fields are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          greetingName: greetingName.trim(),
          phone: phone.trim(),
          addressLine: addressLine.trim(),
          city: city.trim(),
          state: stateCode.trim(),
          postalCode: postalCode.trim(),
        }),
      });
      onUserUpdated(res.user);
      setSuccessMsg('Profile and contact information saved.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/profile/settings', {
        method: 'PUT',
        body: JSON.stringify({
          twoFactorEnabled,
          loginAlerts,
          paperlessStatements,
          notifyTransfers,
          notifyBillPay,
          notifyDeposits,
          notifySecurity,
        }),
      });
      onUserUpdated(res.user);
      setSuccessMsg('Security, notification, and privacy preferences saved.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTransactionPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!/^\d{4}$/.test(pinValue)) { setError('Your Transaction PIN must contain exactly 4 digits.'); return; }
    if (pinValue !== pinConfirm) { setError('The Transaction PIN entries do not match.'); return; }
    if (!pinPassword) { setError('Enter your sign-in password to verify this change.'); return; }
    setPinSaving(true);
    try {
      const res = await apiFetch<{ configured: boolean; message: string }>('/transaction-pin', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: pinPassword, pin: pinValue, confirmPin: pinConfirm }),
      });
      setPinConfigured(res.configured); setPinPassword(''); setPinValue(''); setPinConfirm(''); setSuccessMsg(res.message);
    } catch (err: any) { setError(err?.message || 'Unable to save your Transaction PIN.'); }
    finally { setPinSaving(false); }
  };

  const handleHelpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!helpMessage.trim()) return;
    setHelpSubmitted(true);
    setHelpMessage('');
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-5 py-4 text-white">
          <h2 className="text-lg font-bold">Profile, Settings &amp; Documents</h2>
          <p className="text-xs text-white/85 mt-0.5">
            {user.fullName} · {user.membershipTier} · {user.email}
          </p>
        </div>

        <div className="flex overflow-x-auto border-b border-gray-200 bg-gray-50 px-3 gap-1">
          {[
            { id: 'profile', label: 'Personal & Contact', icon: <User className="w-3.5 h-3.5" /> },
            { id: 'settings', label: 'Security, Alerts & Privacy', icon: <Shield className="w-3.5 h-3.5" /> },
            { id: 'statements', label: 'Statements & Docs', icon: <FileText className="w-3.5 h-3.5" /> },
            { id: 'help', label: 'Help & Support', icon: <HelpCircle className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSection(tab.id as ProfileSection);
                setError(null);
                setSuccessMsg(null);
              }}
              className={`px-3.5 py-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 whitespace-nowrap cursor-pointer ${
                section === tab.id
                  ? 'border-[#0167C2] text-[#0167C2] bg-white'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {section === 'profile' && (
            <form onSubmit={handleSaveProfile} className="max-w-2xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pf-full" className="block text-xs font-bold text-gray-700 mb-1">Full Name</label>
                  <input
                    id="pf-full"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="pf-greet" className="block text-xs font-bold text-gray-700 mb-1">Display Greeting Name</label>
                  <input
                    id="pf-greet"
                    type="text"
                    value={greetingName}
                    onChange={(e) => setGreetingName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pf-email" className="block text-xs font-bold text-gray-700 mb-1">Email Address</label>
                  <input
                    id="pf-email"
                    type="text"
                    value={user.email}
                    disabled
                    className="w-full px-3.5 py-2 text-sm bg-gray-100 text-gray-500 border border-gray-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="pf-phone" className="block text-xs font-bold text-gray-700 mb-1">Contact Phone</label>
                  <input
                    id="pf-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="pf-addr" className="block text-xs font-bold text-gray-700 mb-1">Street Address</label>
                <input
                  id="pf-addr"
                  type="text"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pf-city" className="block text-xs font-bold text-gray-700 mb-1">City</label>
                  <input
                    id="pf-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="pf-state" className="block text-xs font-bold text-gray-700 mb-1">State</label>
                  <input
                    id="pf-state"
                    type="text"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="pf-zip" className="block text-xs font-bold text-gray-700 mb-1">Postal Code</label>
                  <input
                    id="pf-zip"
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </form>
          )}

          {section === 'settings' && (
            <>
            <div className="max-w-2xl space-y-4">
              <div className="rounded-xl border border-gray-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h3 className="text-sm font-bold text-gray-900">Transaction PIN</h3><p className="text-[11px] text-gray-500 mt-0.5">A 4-digit PIN is required to confirm transfers and bill payments.</p></div>
                  <span className={pinConfigured ? "text-xs font-semibold text-emerald-700" : "text-xs font-semibold text-amber-700"}>{pinConfigured ? 'Enabled' : 'Not set'}</span>
                </div>
                <form onSubmit={handleSaveTransactionPin} className="space-y-3">
                  <div><label htmlFor="pin-password" className="block text-xs font-semibold text-gray-700 mb-1">Current Sign-In Password</label><input id="pin-password" type="password" autoComplete="current-password" value={pinPassword} onChange={(e) => setPinPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg" required /></div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div><label htmlFor="transaction-pin" className="block text-xs font-semibold text-gray-700 mb-1">New 4-Digit PIN</label><input id="transaction-pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} pattern="[0-9]{4}" value={pinValue} onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg tracking-[0.35em]" required /></div>
                    <div><label htmlFor="transaction-pin-confirm" className="block text-xs font-semibold text-gray-700 mb-1">Confirm PIN</label><input id="transaction-pin-confirm" type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} pattern="[0-9]{4}" value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg tracking-[0.35em]" required /></div>
                  </div>
                  <p className="text-[11px] text-gray-500">To change or reset your PIN, verify your sign-in password and create a new one.</p>
                  <button type="submit" disabled={pinSaving} className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer">{pinSaving ? 'Saving...' : pinConfigured ? 'Update Transaction PIN' : 'Set Transaction PIN'}</button>
                </form>
              </div>
            </div>
            <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#9E1B32]" /> Security &amp; Privacy Settings
                </h3>
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-gray-900">Two-Factor Authentication</p>
                    <p className="text-[11px] text-gray-500">Require verification prompts for sensitive changes</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={twoFactorEnabled}
                    onChange={(e) => setTwoFactorEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#0167C2]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-gray-900">Sign-In Security Alerts</p>
                    <p className="text-[11px] text-gray-500">Log and surface alerts when a new session starts</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={loginAlerts}
                    onChange={(e) => setLoginAlerts(e.target.checked)}
                    className="w-4 h-4 accent-[#0167C2]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-gray-900">Paperless Statements &amp; Privacy Mode</p>
                    <p className="text-[11px] text-gray-500">Deliver monthly statements electronically</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={paperlessStatements}
                    onChange={(e) => setPaperlessStatements(e.target.checked)}
                    className="w-4 h-4 accent-[#0167C2]"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#9E1B32]" /> Notification Preferences
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: 'Transfer & Zelle® Alerts', val: notifyTransfers, set: setNotifyTransfers },
                    { label: 'Bill Pay Reminders', val: notifyBillPay, set: setNotifyBillPay },
                    { label: 'Check Deposit Updates', val: notifyDeposits, set: setNotifyDeposits },
                    { label: 'Security Announcements', val: notifySecurity, set: setNotifySecurity },
                  ].map((pref) => (
                    <label
                      key={pref.label}
                      className="flex items-center justify-between p-3 rounded-xl border border-gray-200 cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-gray-800">{pref.label}</span>
                      <input
                        type="checkbox"
                        checked={pref.val}
                        onChange={(e) => pref.set(e.target.checked)}
                        className="w-4 h-4 accent-[#0167C2]"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving Preferences...' : 'Save Preferences'}
              </button>
            </form>
            </>
          )}

          {section === 'statements' && (
            <div className="space-y-4">
              <p className="text-xs text-gray-600">
                Review current-month account summaries calculated from your account balances and recorded transactions.
              </p>
              <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
                {statements.map((st) => (
                  <div key={st.id} className="p-4 flex flex-wrap items-center justify-between gap-4 bg-white">
                    <div>
                      <p className="text-sm font-bold text-gray-900">
                        {st.periodLabel} — {st.accountNickname}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Statement Date: {formatDate(st.statementDate)} · Closing Balance: <strong className="tabular-nums">{formatCurrency(st.closingBalance)}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingStatement(st)}
                      className="px-4 py-1.5 rounded-full bg-[#EFF3F7] hover:bg-[#E1E8F0] text-[#00529B] text-xs font-bold cursor-pointer"
                    >
                      VIEW STATEMENT
                    </button>
                  </div>
                ))}
                {statements.length === 0 && (
                  <p className="p-6 text-xs text-gray-500 text-center">No statements generated yet.</p>
                )}
              </div>
            </div>
          )}

          {section === 'help' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">Account Services FAQ</h3>
                <div className="space-y-2.5 text-xs">
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="font-bold text-gray-900">How do I transfer money between my accounts?</p>
                    <p className="text-gray-600 mt-1">Open Transfers, select the sending and receiving accounts, enter the amount, and review the details before confirming. A 4-digit Transaction PIN is required to authorize the request.</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="font-bold text-gray-900">Where can I check my account balance and activity?</p>
                    <p className="text-gray-600 mt-1">Open Accounts to view available and current balances. Select an account or open Transactions to review its recorded activity.</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="font-bold text-gray-900">Where can I find my monthly statements?</p>
                    <p className="text-gray-600 mt-1">Go to Profile, Settings &amp; Documents, then choose Statements &amp; Docs. Select a statement to review its opening balance, credits, debits, and closing balance.</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="font-bold text-gray-900">How do I set or change my Transaction PIN?</p>
                    <p className="text-gray-600 mt-1">Open Security, Alerts &amp; Privacy. Verify your sign-in password, enter a new 4-digit PIN, and confirm it. Keep your PIN private.</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="font-bold text-gray-900">What should I do if a transfer or payment looks incorrect?</p>
                    <p className="text-gray-600 mt-1">Review the transaction details and account activity. If you do not recognize an item or believe there is an error, contact customer support using the official contact information on your account.</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <h3 className="text-sm font-bold text-gray-900 mb-3">Send Support Inquiry</h3>
                {helpSubmitted ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-2">
                    <p className="font-bold">Message Prepared</p>
                    <p>Your message is ready. Please contact customer support through the official contact channel to submit it.</p>
                    <button
                      type="button"
                      onClick={() => setHelpSubmitted(false)}
                      className="text-[#0167C2] font-semibold underline cursor-pointer"
                    >
                      Submit another inquiry
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleHelpSubmit} className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div>
                      <label htmlFor="hp-topic" className="block text-xs font-semibold text-gray-700 mb-1">Topic</label>
                      <select
                        id="hp-topic"
                        value={helpTopic}
                        onChange={(e) => setHelpTopic(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                      >
                        <option>Accounts &amp; Balances</option>
                        <option>Transfers &amp; Zelle®</option>
                        <option>Bill Pay</option>
                        <option>Mobile Check Deposit</option>
                        <option>Security &amp; Profile</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="hp-msg" className="block text-xs font-semibold text-gray-700 mb-1">Message</label>
                      <textarea
                        id="hp-msg"
                        rows={4}
                        value={helpMessage}
                        onChange={(e) => setHelpMessage(e.target.value)}
                        placeholder="Describe your question..."
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Prepare Support Message
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {viewingStatement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="bg-[#012169] px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Meridian Commercial Bank — Demo Account Statement</h3>
                <p className="text-xs text-blue-200">{viewingStatement.periodLabel}</p>
              </div>
              <button type="button" onClick={() => setViewingStatement(null)} className="p-1 hover:bg-white/15 rounded-full cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="pb-3 border-b border-gray-100">
                <p className="font-bold text-sm text-gray-900">{viewingStatement.accountNickname}</p>
                <p className="text-gray-500">Account {viewingStatement.maskedNumber} · Statement Date {formatDate(viewingStatement.statementDate)}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <span className="text-gray-500">Opening Balance</span>
                <span className="text-right font-semibold tabular-nums">{formatCurrency(viewingStatement.openingBalance)}</span>
                <span className="text-gray-500">Total Credits</span>
                <span className="text-right font-semibold text-emerald-700 tabular-nums">+{formatCurrency(viewingStatement.totalCredits)}</span>
                <span className="text-gray-500">Total Debits</span>
                <span className="text-right font-semibold text-gray-900 tabular-nums">-{formatCurrency(viewingStatement.totalDebits)}</span>
                <span className="text-gray-900 font-bold pt-2 border-t border-gray-100">Closing Balance</span>
                <span className="text-right font-bold text-black tabular-nums pt-2 border-t border-gray-100">{formatCurrency(viewingStatement.closingBalance)}</span>
              </div>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 border border-gray-300 bg-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Print Summary
              </button>
              <button
                type="button"
                onClick={() => setViewingStatement(null)}
                className="px-4 py-2 bg-[#0167C2] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
