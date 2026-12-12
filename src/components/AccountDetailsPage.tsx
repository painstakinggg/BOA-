import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search, ArrowLeftRight, Receipt, Camera, FileText, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate, formatDateTime } from '../lib/format.ts';
import type { BankAccount, TransactionRecord } from '../types/banking.ts';
import type { CustomerRoute } from './MenuDrawer.tsx';

interface AccountDetailsPageProps {
  accountId: number;
  onBack: () => void;
  onNavigate: (route: CustomerRoute) => void;
}

export const AccountDetailsPage: React.FC<AccountDetailsPageProps> = ({
  accountId,
  onBack,
  onNavigate,
}) => {
  const [account, setAccount] = useState<BankAccount | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch<{ account: BankAccount; transactions: TransactionRecord[] }>(`/accounts/${accountId}`)
      .then((res) => {
        setAccount(res.account);
        setTransactions(res.transactions);
      })
      .catch((err) => setError(err?.message || 'Unable to load account details.'))
      .finally(() => setLoading(false));
  }, [accountId]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const txDay = tx.occurredAt.slice(0, 10);
      if (dateFrom && txDay < dateFrom) return false;
      if (dateTo && txDay > dateTo) return false;
      if (!q) return true;
      return (
        tx.merchantOrTitle.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q) ||
        tx.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, dateFrom, dateTo]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500 shadow-xs">
        Loading simulated account details...
      </div>
    );
  }

  if (error || !account) {
    return (
      <div className="bg-white rounded-xl p-6 space-y-4 shadow-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Accounts
        </button>
        <p className="text-sm text-red-700">{error || 'Account not found.'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0167C2] hover:underline cursor-pointer py-1"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Accounts
        </button>
        <span className="text-xs text-gray-500">Simulated Account Details</span>
      </div>

      {/* Account Summary Header */}
      <section className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-white/85">{account.institutionName} · {account.accountType}</p>
            <h2 className="text-xl font-bold mt-0.5">{account.nickname}</h2>
          </div>
          <div className="text-right">
            <p className="text-xs text-white/85">Account {account.maskedNumber}</p>
            <p className="text-xs font-semibold text-white mt-0.5">Status: {account.status} · {account.apyOrApr}</p>
          </div>
        </div>

        <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-[#EAECEF]">
          <div>
            <p className="text-xs text-gray-500">
              {account.accountType === 'Credit Card' ? 'Available Credit' : 'Available Balance'}
            </p>
            <p className="text-xl font-bold text-black tabular-nums mt-0.5">
              {formatCurrency(account.availableBalance)}
            </p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Current Balance</p>
            <p className="text-xl font-bold text-gray-900 tabular-nums mt-0.5">
              {formatCurrency(account.currentBalance)}
            </p>
          </div>
          {account.creditLimit !== null && (
            <div>
              <p className="text-xs text-gray-500">Credit Limit</p>
              <p className="text-base font-semibold text-gray-800 tabular-nums mt-1">
                {formatCurrency(account.creditLimit)}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-gray-500">Account Type</p>
            <p className="text-base font-semibold text-gray-800 mt-1">{account.accountType}</p>
          </div>
        </div>

        {/* Contextual Action Shortcuts */}
        <div className="px-5 py-3.5 bg-gray-50 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Transfer Funds
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bill-pay')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" /> Pay Bills
          </button>
          <button
            type="button"
            onClick={() => onNavigate('deposit-checks')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" /> Deposit Check
          </button>
          <button
            type="button"
            onClick={() => onNavigate('statements')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Statements
          </button>
        </div>
      </section>

      {/* Transaction Search, Date Filters & History */}
      <section className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#EAECEF] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-gray-900">Transaction History</h3>
            <span className="text-xs text-gray-500 tabular-nums">
              {filteredTransactions.length} record{filteredTransactions.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant, category, or reference..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30 focus:border-[#0167C2]"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Filter from date"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
              />
            </div>
            <div className="sm:col-span-3 flex gap-2">
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Filter to date"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
              />
              {(search || dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDateFrom('');
                    setDateTo('');
                  }}
                  className="px-2.5 py-2 text-xs font-semibold text-[#0167C2] hover:bg-blue-50 rounded-lg cursor-pointer shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="divide-y divide-[#EAECEF]">
          {filteredTransactions.map((tx) => (
            <button
              key={tx.id}
              type="button"
              onClick={() => setSelectedTx(tx)}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-gray-50 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">
                  {tx.merchantOrTitle}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {formatDate(tx.occurredAt)} · {tx.category} · {tx.status} · Simulated
                </p>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={`text-sm font-bold tabular-nums ${
                    tx.direction === 'credit' ? 'text-emerald-700' : 'text-gray-900'
                  }`}
                >
                  {tx.direction === 'credit' ? '+' : '-'}
                  {formatCurrency(tx.amount)}
                </p>
                <p className="text-[11px] text-gray-400 tabular-nums mt-0.5">
                  Bal: {formatCurrency(tx.balanceAfter)}
                </p>
              </div>
            </button>
          ))}

          {filteredTransactions.length === 0 && (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              No simulated transactions match your current filters.
            </div>
          )}
        </div>
      </section>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-[#9E1B32] px-5 py-4 text-white flex items-center justify-between">
              <h4 className="text-base font-bold">Simulated Transaction Details</h4>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close transaction details"
                className="p-1 hover:bg-white/15 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="pb-3 border-b border-gray-100 flex items-baseline justify-between">
                <span className="font-semibold text-gray-900">{selectedTx.merchantOrTitle}</span>
                <span
                  className={`text-lg font-bold tabular-nums ${
                    selectedTx.direction === 'credit' ? 'text-emerald-700' : 'text-gray-900'
                  }`}
                >
                  {selectedTx.direction === 'credit' ? '+' : '-'}
                  {formatCurrency(selectedTx.amount)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span className="text-gray-500">Date &amp; Time</span>
                <span className="text-right font-medium text-gray-900">{formatDateTime(selectedTx.occurredAt)}</span>

                <span className="text-gray-500">Type</span>
                <span className="text-right font-medium text-gray-900">{selectedTx.txType}</span>

                <span className="text-gray-500">Category</span>
                <span className="text-right font-medium text-gray-900">{selectedTx.category}</span>

                <span className="text-gray-500">Status</span>
                <span className="text-right font-medium text-gray-900">{selectedTx.status}</span>

                <span className="text-gray-500">Balance After</span>
                <span className="text-right font-medium tabular-nums text-gray-900">{formatCurrency(selectedTx.balanceAfter)}</span>

                <span className="text-gray-500">Reference Code</span>
                <span className="text-right font-mono text-gray-900">{selectedTx.referenceCode}</span>
              </div>
              <div className="pt-2 border-t border-gray-100 text-xs text-gray-600">
                <p className="font-semibold text-gray-800">Description</p>
                <p className="mt-0.5">{selectedTx.description}</p>
                <p className="mt-2 text-[#9E1B32] font-medium">
                  This record is part of an unofficial banking concept and is not affiliated with or endorsed by Bank of America. Account activity is simulated.
                </p>
              </div>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="px-4 py-2 bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold rounded-lg cursor-pointer"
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
