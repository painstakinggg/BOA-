import React from 'react';
import { ChevronRight, ArrowLeftRight, Receipt, Camera, FileText, ShieldAlert } from 'lucide-react';
import { formatCurrency } from '../lib/format.ts';
import type { BankAccount, TransactionRecord, UserProfile } from '../types/banking.ts';
import type { CustomerRoute } from './MenuDrawer.tsx';

interface AccountsPageProps {
  user: UserProfile;
  accounts: BankAccount[];
  recentTransactions: TransactionRecord[];
  onViewAccount: (accountId: number) => void;
  onNavigate: (route: CustomerRoute) => void;
}

export const AccountsPage: React.FC<AccountsPageProps> = ({
  user,
  accounts,
  recentTransactions,
  onViewAccount,
  onNavigate,
}) => {
  const totalCash = accounts
    .filter((a) => a.accountType === 'Checking' || a.accountType === 'Savings')
    .reduce((sum, a) => sum + a.availableBalance, 0);

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        {/* LEFT / PRIMARY COLUMN: Matches mobile banking screenshot closely */}
        <div className="lg:col-span-7 space-y-4">
          {/* Customer Greeting & Rewards Card */}
          <section className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] overflow-hidden">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-gray-50/80 transition-colors cursor-pointer"
            >
              <div>
                <h2 className="text-[17px] font-bold text-black leading-snug">
                  Hello, {user.greetingName}
                </h2>
                <p className="text-[14px] text-[#5F6368] mt-0.5">
                  {user.membershipTier}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
            </button>

            <div className="border-t border-[#EAECEF] mx-5" />

            <button
              type="button"
              onClick={() => onNavigate('rewards')}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-gray-50/80 transition-colors cursor-pointer"
            >
              <span className="text-[15px] font-medium text-[#111827]">My Rewards</span>
              <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
            </button>
          </section>

          {/* Primary Bank Account Card */}
          <section className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.07)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-5 py-3.5 flex items-center justify-between gap-3">
              <h3 className="text-[20px] font-medium text-white tracking-tight">
                Meridian Crest Bank
              </h3>
              <span className="text-[11px] font-medium text-white/90 whitespace-nowrap">
                Simulated Demo
              </span>
            </div>

            <div className="divide-y divide-[#EAECEF]">
              {accounts.map((account) => {
                const displayBalance =
                  account.accountType === 'Credit Card'
                    ? account.currentBalance
                    : account.availableBalance;

                return (
                  <div
                    key={account.id}
                    className="px-5 py-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] text-[#6B7280] truncate">
                        {account.nickname}
                      </p>
                      <p className="text-[22px] font-bold text-black tabular-nums tracking-tight mt-0.5">
                        {formatCurrency(displayBalance)}
                      </p>
                      <p className="text-[11.5px] text-gray-500 mt-0.5 tabular-nums">
                        {account.accountType} ·{' '}
                        {account.accountType === 'Credit Card'
                          ? `Available credit ${formatCurrency(account.availableBalance)}`
                          : `Current ${formatCurrency(account.currentBalance)}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewAccount(account.id)}
                      className="shrink-0 bg-[#EFF3F7] hover:bg-[#E1E8F0] active:bg-[#D5DFEB] text-[#00529B] font-bold text-[12px] tracking-wide px-5 py-2 rounded-full transition-colors cursor-pointer min-h-[36px]"
                    >
                      VIEW
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-[#EAECEF]">
              <button
                type="button"
                onClick={() => onNavigate('open-account')}
                className="w-full py-4 px-5 text-center text-[#0167C2] hover:bg-blue-50/60 font-semibold text-[13.5px] tracking-wide transition-colors cursor-pointer"
              >
                OPEN NEW ACCOUNT
              </button>
            </div>
          </section>

          {/* Secondary Navy Card (mirrors screenshot's secondary financial card peek) */}
          <section className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
            <div className="bg-gradient-to-r from-[#011D5B] via-[#012169] to-[#0A348F] px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-[17px] font-medium text-white">
                Meridian Wealth &amp; Services
              </h3>
              <span className="text-[11px] text-blue-100">Quick Actions</span>
            </div>

            <div className="p-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('transfers')}
                className="p-3 rounded-lg border border-gray-200 hover:border-[#0167C2] hover:bg-[#F5F9FF] text-left transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4 text-[#0167C2] mb-1.5" />
                <p className="text-xs font-bold text-gray-900">Transfer | Zelle®</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Move funds or pay peers</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('bill-pay')}
                className="p-3 rounded-lg border border-gray-200 hover:border-[#0167C2] hover:bg-[#F5F9FF] text-left transition-colors cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-[#0167C2] mb-1.5" />
                <p className="text-xs font-bold text-gray-900">Bill Pay</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Schedule or pay billers</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('deposit-checks')}
                className="p-3 rounded-lg border border-gray-200 hover:border-[#0167C2] hover:bg-[#F5F9FF] text-left transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#0167C2] mb-1.5" />
                <p className="text-xs font-bold text-gray-900">Deposit Checks</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Simulated mobile capture</p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('statements')}
                className="p-3 rounded-lg border border-gray-200 hover:border-[#0167C2] hover:bg-[#F5F9FF] text-left transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#0167C2] mb-1.5" />
                <p className="text-xs font-bold text-gray-900">Statements</p>
                <p className="text-[11px] text-gray-500 mt-0.5">Monthly demo summaries</p>
              </button>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (Tablet/Desktop Summary & Recent Activity; flows smoothly below on mobile) */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-gray-900">Simulated Cash Position</h3>
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
              >
                Full Dashboard
              </button>
            </div>
            <p className="text-2xl font-bold text-black tabular-nums">
              {formatCurrency(totalCash)}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Combined Checking &amp; Savings available balance across {accounts.filter((a) => a.accountType !== 'Credit Card').length} deposit accounts
            </p>
          </section>

          <section className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EAECEF] flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">Recent Simulated Activity</h3>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
              >
                See All
              </button>
            </div>
            <div className="divide-y divide-[#EAECEF]">
              {recentTransactions.slice(0, 5).map((tx) => (
                <div key={tx.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-gray-900 truncate">
                      {tx.merchantOrTitle}
                    </p>
                    <p className="text-[11px] text-gray-500 truncate mt-0.5">
                      {tx.accountNickname} · {tx.category}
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
              {recentTransactions.length === 0 && (
                <p className="px-5 py-6 text-xs text-gray-500 text-center">No recent simulated transactions.</p>
              )}
            </div>
          </section>

          <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 text-[11px] text-gray-600 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#9E1B32] shrink-0 mt-0.5" />
            <span>
              <strong className="text-gray-900">Simulated Banking Demonstration:</strong> Meridian Crest Bank is a fictional educational demo. No real money, accounts, or payment networks are connected.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
