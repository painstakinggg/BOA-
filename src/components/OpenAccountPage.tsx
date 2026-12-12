import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency } from '../lib/format.ts';
import type { AccountType, BankAccount } from '../types/banking.ts';

interface OpenAccountPageProps {
  onBack: () => void;
  onAccountCreated: (account: BankAccount) => void;
}

export const OpenAccountPage: React.FC<OpenAccountPageProps> = ({ onBack, onAccountCreated }) => {
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [accountType, setAccountType] = useState<AccountType>('Savings');
  const [nickname, setNickname] = useState('');
  const [initialDeposit, setInitialDeposit] = useState('500');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAccount, setCreatedAccount] = useState<BankAccount | null>(null);
  const [refCode, setRefCode] = useState('');

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nickname.trim().length < 2) {
      setError('Please enter a nickname for your new simulated account.');
      return;
    }
    const amt = Number(initialDeposit || 0);
    if (!Number.isFinite(amt) || amt < 0 || amt > 100000) {
      setError('Initial simulated deposit must be between $0 and $100,000.');
      return;
    }
    setStep('review');
  };

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ account: BankAccount; referenceCode: string }>('/accounts/open', {
        method: 'POST',
        body: JSON.stringify({
          accountType,
          nickname: nickname.trim(),
          initialDeposit: accountType === 'Credit Card' ? 0 : Number(initialDeposit || 0),
        }),
      });
      setCreatedAccount(res.account);
      setRefCode(res.referenceCode);
      setStep('done');
    } catch (err: any) {
      setError(err?.message || 'Unable to open simulated account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Accounts
      </button>

      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-6 py-4 text-white">
          <h2 className="text-lg font-bold">Open New Simulated Account</h2>
          <p className="text-xs text-white/85 mt-0.5">
            Meridian Crest Bank Demonstration Account Application
          </p>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'form' && (
            <form onSubmit={handleReview} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-2">
                  1. Select Account Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['Checking', 'Savings', 'Credit Card'] as AccountType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setAccountType(type)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        accountType === type
                          ? 'border-[#0167C2] bg-[#EFF5FC] text-[#004A8F]'
                          : 'border-gray-200 hover:border-gray-300 text-gray-800'
                      }`}
                    >
                      <p className="text-sm font-bold">{type}</p>
                      <p className="text-[11px] text-gray-500 mt-1">
                        {type === 'Checking' && '0.45% APY · Everyday access'}
                        {type === 'Savings' && '4.15% APY · Reserve growth'}
                        {type === 'Credit Card' && '18.99% APR · $10,000 limit'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="new-acc-nick" className="block text-xs font-bold text-gray-700 mb-1">
                  2. Enter Account Nickname
                </label>
                <input
                  id="new-acc-nick"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g., Vacation Savings or Everyday Checking"
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                />
              </div>

              {accountType !== 'Credit Card' && (
                <div>
                  <label htmlFor="new-acc-dep" className="block text-xs font-bold text-gray-700 mb-1">
                    3. Initial Simulated Opening Deposit (USD)
                  </label>
                  <input
                    id="new-acc-dep"
                    type="number"
                    min="0"
                    max="100000"
                    step="0.01"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onBack}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                >
                  Review Application
                </button>
              </div>
            </form>
          )}

          {step === 'review' && (
            <div className="space-y-5">
              <h3 className="text-base font-bold text-gray-900">Review Account Application</h3>
              <div className="bg-gray-50 rounded-xl p-4 space-y-2.5 text-sm border border-gray-200">
                <div className="flex justify-between">
                  <span className="text-gray-500">Institution</span>
                  <span className="font-semibold text-gray-900">Meridian Crest Bank (Simulated)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Account Type</span>
                  <span className="font-semibold text-gray-900">{accountType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Account Nickname</span>
                  <span className="font-semibold text-gray-900">{nickname}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    {accountType === 'Credit Card' ? 'Simulated Credit Limit' : 'Initial Simulated Deposit'}
                  </span>
                  <span className="font-bold tabular-nums text-gray-900">
                    {accountType === 'Credit Card' ? '$10,000.00' : formatCurrency(Number(initialDeposit || 0))}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  disabled={loading}
                  className="px-4 py-2.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={loading}
                  className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {loading ? 'Submitting...' : 'Submit Simulated Application'}
                </button>
              </div>
            </div>
          )}

          {step === 'done' && createdAccount && (
            <div className="text-center py-4 space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <div>
                <h3 className="text-lg font-bold text-gray-900">Simulated Account Opened!</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Reference: <span className="font-mono font-semibold text-gray-800">{refCode}</span>
                </p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4 text-left text-xs space-y-1.5 border border-gray-200 max-w-sm mx-auto">
                <p><span className="text-gray-500">Account:</span> <strong>{createdAccount.nickname}</strong></p>
                <p><span className="text-gray-500">Type:</span> <strong>{createdAccount.accountType}</strong></p>
                <p><span className="text-gray-500">Available Balance:</span> <strong className="tabular-nums">{formatCurrency(createdAccount.availableBalance)}</strong></p>
              </div>
              <button
                type="button"
                onClick={() => onAccountCreated(createdAccount)}
                className="px-6 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
              >
                Return to Accounts Overview
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
