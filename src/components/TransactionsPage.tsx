import React, { useEffect, useState } from 'react';
import { Search, History, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate, formatDateTime } from '../lib/format.ts';
import type { BankAccount, TransactionRecord } from '../types/banking.ts';

interface TransactionsPageProps {
  accounts: BankAccount[];
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({ accounts }) => {
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [accountId, setAccountId] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState<TransactionRecord | null>(null);

  const loadTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (accountId) params.set('accountId', accountId);
      if (search.trim()) params.set('search', search.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      const res = await apiFetch<{ transactions: TransactionRecord[] }>(`/transactions?${params.toString()}`);
      setTransactions(res.transactions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [accountId, dateFrom, dateTo]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadTransactions();
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-5 py-4 text-white flex items-center gap-2.5">
          <History className="w-5 h-5" />
          <div>
            <h2 className="text-lg font-bold">Complete Transaction History</h2>
            <p className="text-xs text-white/85">Search and filter account activity</p>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="p-4 border-b border-gray-200 bg-gray-50 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant or reference..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label="Filter by account"
              className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
            >
              <option value="">All Accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.nickname}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="w-full px-2.5 py-2 text-sm bg-white border border-gray-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-3 flex gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="w-full px-2.5 py-2 text-sm bg-white border border-gray-300 rounded-lg"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#0167C2] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
            >
              Filter
            </button>
          </div>
        </form>

        <div className="divide-y divide-gray-200">
          {loading ? (
            <p className="p-8 text-center text-sm text-gray-500">Loading transactions...</p>
          ) : transactions.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">No transactions match your search.</p>
          ) : (
            transactions.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => setSelectedTx(tx)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-gray-50 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{tx.merchantOrTitle}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {formatDate(tx.occurredAt)} · {tx.accountNickname} · {tx.category} · <span className="font-mono">{tx.referenceCode}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-sm font-bold tabular-nums ${tx.direction === 'credit' ? 'text-emerald-700' : 'text-gray-900'}`}>
                    {tx.direction === 'credit' ? '+' : '-'}{formatCurrency(tx.amount)}
                  </p>
                  <p className="text-[11px] text-gray-400 tabular-nums">{tx.status}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-[#9E1B32] px-5 py-4 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Transaction Receipt</h3>
              <button type="button" onClick={() => setSelectedTx(null)} className="p-1 hover:bg-white/15 rounded-full cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              <div className="flex justify-between text-sm font-bold pb-2 border-b border-gray-100">
                <span>{selectedTx.merchantOrTitle}</span>
                <span className="tabular-nums">{selectedTx.direction === 'credit' ? '+' : '-'}{formatCurrency(selectedTx.amount)}</span>
              </div>
              <div className="flex justify-between"><span className="text-gray-500">Recipient</span><span>{selectedTx.recipientName || selectedTx.accountNickname}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Account</span><span>{selectedTx.accountMaskedNumber || selectedTx.accountNickname}</span></div>
              {selectedTx.txType.toLowerCase().includes("fedwire") && <div className="flex justify-between"><span className="text-gray-500">Transfer Network</span><span>Fedwire</span></div>}
              <div className="flex justify-between"><span className="text-gray-500">Date</span><span>{formatDateTime(selectedTx.occurredAt)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Status</span><span className="font-semibold text-amber-700">{selectedTx.status}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Reference</span><span className="font-mono">{selectedTx.referenceCode}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Balance After</span><span className="tabular-nums">{formatCurrency(selectedTx.balanceAfter)}</span></div>
              <p className="pt-2 text-gray-600">{selectedTx.description}</p>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button type="button" onClick={() => setSelectedTx(null)} className="px-4 py-2 bg-[#0167C2] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
