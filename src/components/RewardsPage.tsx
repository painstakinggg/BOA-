import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate } from '../lib/format.ts';
import type { BankAccount, RewardsSummary } from '../types/banking.ts';

interface RewardsPageProps {
  accounts: BankAccount[];
  onBalancesUpdated: () => void;
}

export const RewardsPage: React.FC<RewardsPageProps> = ({ accounts, onBalancesUpdated }) => {
  const [rewards, setRewards] = useState<RewardsSummary | null>(null);
  const [redeemPoints, setRedeemPoints] = useState('2500');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadRewards = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ rewards: RewardsSummary }>('/rewards');
      setRewards(res.rewards);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRewards();
  }, []);

  useEffect(() => {
    if (accounts.length > 0 && !targetAccountId) {
      setTargetAccountId(String(accounts[0].id));
    }
  }, [accounts, targetAccountId]);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const pts = Number(redeemPoints);
    if (!Number.isFinite(pts) || pts < 1000) {
      setError('Minimum simulated redemption is 1,000 points ($10.00).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ redeemedPoints: number; cashValue: number; referenceCode: string }>('/rewards/redeem', {
        method: 'POST',
        body: JSON.stringify({
          points: pts,
          accountId: Number(targetAccountId),
        }),
      });
      setSuccessMsg(
        `Redeemed ${res.redeemedPoints.toLocaleString()} simulated points for ${formatCurrency(res.cashValue)} (${res.referenceCode}).`
      );
      await loadRewards();
      onBalancesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Unable to redeem simulated rewards.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !rewards) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500 shadow-xs">
        Loading Preferred Rewards...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Tier & Points Banner */}
      <section className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#011D5B] via-[#012169] to-[#0A348F] px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Award className="w-8 h-8 text-amber-300 shrink-0" />
            <div>
              <p className="text-xs text-blue-200">Membership Level</p>
              <h2 className="text-xl font-bold">{rewards.tier}</h2>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-blue-200">Available Rewards (Simulated)</p>
            <p className="text-2xl font-bold tabular-nums">
              {rewards.pointsBalance.toLocaleString()} pts
            </p>
            <p className="text-xs text-blue-100 tabular-nums">
              Cash Value: {formatCurrency(rewards.cashValue)}
            </p>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Membership Benefits</h3>
            <ul className="space-y-2">
              {rewards.benefits.map((b, i) => (
                <li key={i} className="text-xs text-gray-700 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0167C2] shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-500 pt-2">
              Simulated Tier Progress: {rewards.pointsToNextTier.toLocaleString()} qualifying points away from {rewards.nextTier}.
            </p>
          </div>

          <div className="lg:col-span-6 bg-gray-50 rounded-xl p-4 border border-gray-200 space-y-3">
            <h3 className="text-sm font-bold text-gray-900">Redeem Simulated Points</h3>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {successMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3 py-2 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
            <form onSubmit={handleRedeem} className="space-y-3">
              <div>
                <label htmlFor="rw-pts" className="block text-xs font-semibold text-gray-700 mb-1">
                  Points to Redeem (100 pts = $1.00)
                </label>
                <input
                  id="rw-pts"
                  type="number"
                  min="1000"
                  step="100"
                  max={rewards.pointsBalance}
                  value={redeemPoints}
                  onChange={(e) => setRedeemPoints(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="rw-acc" className="block text-xs font-semibold text-gray-700 mb-1">
                  Credit to Account
                </label>
                <select
                  id="rw-acc"
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.nickname}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting || rewards.pointsBalance < 1000}
                className="w-full py-2.5 bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                {submitting ? 'Redeeming...' : `Redeem ${formatCurrency((Number(redeemPoints) || 0) / 100)} (Simulated)`}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Rewards History */}
      <section className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">Rewards Points History</h3>
        </div>
        <div className="divide-y divide-gray-100">
          {rewards.history.map((ev) => (
            <div key={ev.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-gray-900">{ev.title}</p>
                <p className="text-xs text-gray-500">
                  {formatDate(ev.occurredAt)} · {ev.eventType}
                </p>
              </div>
              <span
                className={`text-sm font-bold tabular-nums ${
                  ev.pointsDelta >= 0 ? 'text-emerald-700' : 'text-gray-800'
                }`}
              >
                {ev.pointsDelta >= 0 ? '+' : ''}
                {ev.pointsDelta.toLocaleString()} pts
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
