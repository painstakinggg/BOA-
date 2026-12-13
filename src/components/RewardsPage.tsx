import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { BankAccount, RewardsSummary } from '../types/banking.ts';

interface RewardsPageProps {
  accounts: BankAccount[];
  onBalancesUpdated: () => void;
}

export const RewardsPage: React.FC<RewardsPageProps> = () => {
  const [rewards, setRewards] = useState<RewardsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadRewards = async () => {
      setLoading(true);
      try {
        const res = await apiFetch<{ rewards: RewardsSummary }>('/rewards');
        setRewards(res.rewards);
      } finally {
        setLoading(false);
      }
    };
    loadRewards();
  }, []);

  if (loading || !rewards) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500 shadow-xs">
        Loading Preferred Rewards...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#011D5B] via-[#012169] to-[#0A348F] px-6 py-5 text-white flex items-center gap-3">
          <Award className="w-8 h-8 text-amber-300 shrink-0" />
          <div>
            <p className="text-xs text-blue-200">Membership Level</p>
            <h2 className="text-xl font-bold">{rewards.tier}</h2>
          </div>
        </div>

        <div className="p-5">
          <h3 className="text-sm font-bold text-gray-900 mb-3">Membership Benefits</h3>
          <ul className="space-y-2">
            {rewards.benefits.map((benefit, index) => (
              <li key={index} className="text-xs text-gray-700 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0167C2] shrink-0 mt-0.5" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
