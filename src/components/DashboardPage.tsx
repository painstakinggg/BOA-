import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Receipt, Camera, Bell, TrendingUp, TrendingDown } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate } from '../lib/format.ts';
import type { BankAccount, BankNotification, TransactionRecord } from '../types/banking.ts';
import type { CustomerRoute } from './MenuDrawer.tsx';

interface DashboardData {
  summary: {
    totalAvailableBalances: number;
    checkingTotal: number;
    savingsTotal: number;
    creditCardBalance: number;
    creditCardLimit: number;
    monthlySpending: number;
    monthlyIncome: number;
  };
  accounts: BankAccount[];
  recentTransactions: TransactionRecord[];
  spendingCategories: { category: string; total: number }[];
  activitySeries: { month: string; income: number; spending: number }[];
  notifications: BankNotification[];
}

interface DashboardPageProps {
  onViewAccount: (id: number) => void;
  onNavigate: (route: CustomerRoute) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onViewAccount, onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<DashboardData>('/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500 shadow-xs">
        Loading financial dashboard...
      </div>
    );
  }

  const { summary, accounts, recentTransactions, spendingCategories, activitySeries, notifications } = data;
  const maxSeriesVal = Math.max(
    100,
    ...activitySeries.flatMap((s) => [s.income, s.spending])
  );
  const maxCategoryVal = Math.max(1, ...spendingCategories.map((c) => c.total));

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.05)] border-t-[3px] border-[#0167C2]">
          <p className="text-xs font-medium text-gray-500">Checking Accounts</p>
          <p className="text-2xl font-bold text-black tabular-nums mt-1">
            {formatCurrency(summary.checkingTotal)}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            {accounts.filter((a) => a.accountType === 'Checking').length} active checking account(s)
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.05)] border-t-[3px] border-emerald-600">
          <p className="text-xs font-medium text-gray-500">Savings Reserves</p>
          <p className="text-2xl font-bold text-black tabular-nums mt-1">
            {formatCurrency(summary.savingsTotal)}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">
            {accounts.filter((a) => a.accountType === 'Savings').length} active savings account(s)
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.05)] border-t-[3px] border-[#012169]">
          <p className="text-xs font-medium text-gray-500">Credit Card Balance</p>
          <p className="text-2xl font-bold text-black tabular-nums mt-1">
            {formatCurrency(summary.creditCardBalance)}
          </p>
          <p className="text-[11px] text-gray-500 mt-1 tabular-nums">
            Limit {formatCurrency(summary.creditCardLimit)}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.05)] border-t-[3px] border-[#9E1B32]">
          <p className="text-xs font-medium text-gray-500">Total Available Balances</p>
          <p className="text-2xl font-bold text-black tabular-nums mt-1">
            {formatCurrency(summary.totalAvailableBalances)}
          </p>
          <p className="text-[11px] text-gray-500 mt-1">Checking + Savings</p>
        </div>
            </section>

      {/* Income vs Spending + Activity Chart + Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-gray-900">Financial Activity Overview</h3>
              <p className="text-xs text-gray-500">Income vs. spending trend across recorded periods</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                <TrendingUp className="w-3.5 h-3.5" /> Income {formatCurrency(summary.monthlyIncome)}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#9E1B32] font-semibold">
                <TrendingDown className="w-3.5 h-3.5" /> Spending {formatCurrency(summary.monthlySpending)}
              </span>
            </div>
          </div>

          {activitySeries.length > 0 ? (
            <div className="pt-2">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 items-end h-44 border-b border-gray-200 pb-2 px-2">
                {activitySeries.map((pt) => {
                  const incH = Math.max(6, Math.round((pt.income / maxSeriesVal) * 130));
                  const spdH = Math.max(6, Math.round((pt.spending / maxSeriesVal) * 130));
                  return (
                    <div key={pt.month} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <div className="flex items-end gap-1.5 w-full justify-center">
                        <div
                          title={`Income: ${formatCurrency(pt.income)}`}
                          style={{ height: `${incH}px` }}
                          className="w-4 sm:w-5 bg-[#0167C2] rounded-t transition-all"
                        />
                        <div
                          title={`Spending: ${formatCurrency(pt.spending)}`}
                          style={{ height: `${spdH}px` }}
                          className="w-4 sm:w-5 bg-[#9E1B32] rounded-t transition-all"
                        />
                      </div>
                      <span className="text-[11px] font-mono text-gray-500">{pt.month}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-6 mt-3 text-xs text-gray-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#0167C2]" /> Income &amp; Deposits
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#9E1B32]" /> Spending &amp; Bills
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-500 py-8 text-center">No activity data available yet.</p>
          )}
        </section>

        <section className="lg:col-span-5 bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] p-5 space-y-4">
          <h3 className="text-base font-bold text-gray-900">Spending Categories</h3>
          <div className="space-y-3">
            {spendingCategories.slice(0, 6).map((cat) => {
              const pct = Math.max(8, Math.round((cat.total / maxCategoryVal) * 100));
              return (
                <div key={cat.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-gray-800">{cat.category}</span>
                    <span className="font-bold tabular-nums text-gray-900">{formatCurrency(cat.total)}</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-[#9E1B32] rounded-full"
                    />
                  </div>
                </div>
              );
            })}
            {spendingCategories.length === 0 && (
              <p className="text-xs text-gray-500 py-6 text-center">No spending categories recorded yet.</p>
            )}
          </div>
        </section>
      </div>

      {/* Shortcuts + Accounts + Recent Transactions + Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-4 bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] p-5 space-y-4">
          <h3 className="text-sm font-bold text-gray-900">Account Shortcuts</h3>
          <div className="space-y-2">
            {[...accounts].sort((a, b) => {
              const order = { Checking: 0, Savings: 1, 'Credit Card': 2 };
              return (order[a.accountType as keyof typeof order] ?? 3) - (order[b.accountType as keyof typeof order] ?? 3);
            }).map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => onViewAccount(acc.id)}
                className="w-full p-3 rounded-lg border border-gray-200 hover:border-[#0167C2] hover:bg-[#F5F9FF] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-gray-900 truncate">{acc.nickname}</p>
                  <p className="text-[11px] text-gray-500">{acc.accountType}</p>
                </div>
                <span className="text-xs font-bold tabular-nums text-black shrink-0">
                  {formatCurrency(acc.accountType === 'Credit Card' ? acc.currentBalance : acc.availableBalance)}
                </span>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-gray-100 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('transfers')}
              className="p-2.5 rounded-lg bg-[#EFF5FC] hover:bg-[#DCE9F8] text-[#0167C2] flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" /> Transfer
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bill-pay')}
              className="p-2.5 rounded-lg bg-[#EFF5FC] hover:bg-[#DCE9F8] text-[#0167C2] flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer"
            >
              <Receipt className="w-4 h-4" /> Bill Pay
            </button>
            <button
              type="button"
              onClick={() => onNavigate('deposit-checks')}
              className="p-2.5 rounded-lg bg-[#EFF5FC] hover:bg-[#DCE9F8] text-[#0167C2] flex flex-col items-center gap-1 text-[11px] font-semibold cursor-pointer"
            >
              <Camera className="w-4 h-4" /> Deposit
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-gray-100">
            {recentTransactions.slice(0, 6).map((tx) => (
              <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-gray-900 truncate">{tx.merchantOrTitle}</p>
                  <p className="text-[11px] text-gray-500">
                    {formatDate(tx.occurredAt)} · {tx.accountNickname}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold tabular-nums shrink-0 ${
                    tx.direction === 'credit' ? 'text-emerald-700' : 'text-gray-900'
                  }`}
                >
                  {tx.direction === 'credit' ? '+' : '-'}
                  {formatCurrency(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-3 bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[#9E1B32]" /> Notifications
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="divide-y divide-gray-100">
            {notifications.slice(0, 4).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onNavigate('notifications')}
                className="w-full px-4 py-3 text-left hover:bg-gray-50 cursor-pointer"
              >
                <p className={`text-xs ${n.isRead ? 'font-medium text-gray-700' : 'font-bold text-gray-900'}`}>
                  {n.title}
                </p>
                <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5">{n.message}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
