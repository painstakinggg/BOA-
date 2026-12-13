import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Users, History, Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDateTime } from '../lib/format.ts';
import type { BankAccount, Recipient, TransferRecord } from '../types/banking.ts';

interface TransferPageProps {
  accounts: BankAccount[];
  initialTab?: 'internal' | 'zelle' | 'recipients' | 'history';
  onBalancesUpdated: () => void;
}

export const TransferPage: React.FC<TransferPageProps> = ({
  accounts,
  initialTab = 'internal',
  onBalancesUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'internal' | 'zelle' | 'recipients' | 'history'>(initialTab);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);

  const fundingAccounts = accounts.filter((a) => a.accountType !== 'Credit Card');
  const [sourceId, setSourceId] = useState<string>('');
  const [destId, setDestId] = useState<string>('');
  const [recipientId, setRecipientId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [transactionPin, setTransactionPin] = useState('');

  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [confirmedTransfer, setConfirmedTransfer] = useState<any>(null);

  // Add recipient form
  const [newRecName, setNewRecName] = useState('');
  const [newRecEmail, setNewRecEmail] = useState('');
  const [newRecPhone, setNewRecPhone] = useState('');
  const [newRecBank, setNewRecBank] = useState('External Bank');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (fundingAccounts.length > 0 && !sourceId) {
      const checking = fundingAccounts.find((a) => a.accountType === 'Checking') || fundingAccounts[0];
      setSourceId(String(checking.id));
    }
    if (accounts.length > 1 && !destId) {
      const savings = accounts.find((a) => String(a.id) !== sourceId && a.accountType === 'Savings') || accounts.find((a) => String(a.id) !== sourceId);
      if (savings) setDestId(String(savings.id));
    }
  }, [accounts, fundingAccounts, sourceId, destId]);

  const loadData = async () => {
    try {
      const [recRes, trRes] = await Promise.all([
        apiFetch<{ recipients: Recipient[] }>('/recipients'),
        apiFetch<{ transfers: TransferRecord[] }>('/transfers'),
      ]);
      setRecipients(recRes.recipients);
      setTransfers(trRes.transfers);
      if (recRes.recipients.length > 0 && !recipientId) {
        setRecipientId(String(recRes.recipients[0].id));
      }
    } catch {
      // handled gracefully
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const sourceAcc = accounts.find((a) => String(a.id) === sourceId);
  const destAcc = accounts.find((a) => String(a.id) === destId);
  const selectedRec = recipients.find((r) => String(r.id) === recipientId);

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    const num = Number(amount);

    if (!sourceAcc) {
      setError('Please select a source account.');
      return;
    }
    if (activeTab === 'internal') {
      if (!destAcc) {
        setError('Please select a destination account.');
        return;
      }
      if (sourceAcc.id === destAcc.id) {
        setError('Source and destination accounts cannot be the same.');
        return;
      }
    } else if (activeTab === 'zelle') {
      if (!selectedRec) {
        setError('Please select a Zelle® recipient.');
        return;
      }
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError('Please enter a valid amount greater than $0.00.');
      return;
    }
    if (num > sourceAcc.availableBalance) {
      setError(`Insufficient available balance in ${sourceAcc.nickname} (${formatCurrency(sourceAcc.availableBalance)}).`);
      return;
    }
    setStep('review');
  };

  const handleConfirmTransfer = async () => {
    setError(null);
    if (!/^\\d{6}$/.test(transactionPin)) { setError('Enter your 6-digit Transaction PIN to confirm this transfer.'); return; }
    setLoading(true);
    try {
      const payload =
        activeTab === 'internal'
          ? {
              transferKind: 'internal',
              sourceAccountId: Number(sourceId),
              destinationAccountId: Number(destId),
              amount: Number(amount),
              memo: memo.trim(),
              transactionPin,
            }
          : {
              transferKind: 'zelle',
              sourceAccountId: Number(sourceId),
              recipientId: Number(recipientId),
              amount: Number(amount),
              memo: memo.trim(),
              transactionPin,
            };

      const res = await apiFetch<{ transfer: any }>('/transfers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setConfirmedTransfer(res.transfer);
      setTransactionPin('');
      setStep('done');
      await loadData();
      onBalancesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Transfer failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    if (newRecName.trim().length < 2) {
      setError('Recipient name must be at least 2 characters.');
      return;
    }
    if (!newRecEmail.trim() && !newRecPhone.trim()) {
      setError('Please enter a recipient email or phone number.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ recipient: Recipient }>('/recipients', {
        method: 'POST',
        body: JSON.stringify({
          name: newRecName.trim(),
          email: newRecEmail.trim(),
          phone: newRecPhone.trim(),
          bankName: newRecBank.trim() || 'External Bank',
        }),
      });
      setNewRecName('');
      setNewRecEmail('');
      setNewRecPhone('');
      setRecipientId(String(res.recipient.id));
      setInfoMsg(`Added recipient ${res.recipient.name}.`);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Could not add recipient.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRecipient = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/recipients/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Could not remove recipient.');
    }
  };

  const resetForm = () => {
    setAmount('');
    setMemo('');
    setTransactionPin('');
    setStep('form');
    setConfirmedTransfer(null);
    setError(null);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Transfer | Zelle®</h2>
            <p className="text-xs text-white/85 mt-0.5">
              Move funds between accounts or send peer-to-peer payments
            </p>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex overflow-x-auto border-b border-gray-200 bg-gray-50 px-3 gap-1">
          {[
            { id: 'internal', label: 'Between My Accounts', icon: <ArrowLeftRight className="w-3.5 h-3.5" /> },
            { id: 'zelle', label: 'Send with Zelle®', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'recipients', label: 'Recipients', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'history', label: 'History', icon: <History className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as any);
                setStep('form');
                setError(null);
                setInfoMsg(null);
              }}
              className={`px-3.5 py-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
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
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {(activeTab === 'internal' || activeTab === 'zelle') && (
            <>
              {step === 'form' && (
                <form onSubmit={handleReview} className="max-w-xl space-y-4">
                  <div>
                    <label htmlFor="tr-src" className="block text-xs font-bold text-gray-700 mb-1">
                      From Account
                    </label>
                    <select
                      id="tr-src"
                      value={sourceId}
                      onChange={(e) => setSourceId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
                    >
                      {fundingAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.nickname} — Available {formatCurrency(acc.availableBalance)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeTab === 'internal' ? (
                    <div>
                      <label htmlFor="tr-dest" className="block text-xs font-bold text-gray-700 mb-1">
                        To Account
                      </label>
                      <select
                        id="tr-dest"
                        value={destId}
                        onChange={(e) => setDestId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
                      >
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.nickname} ({acc.accountType}) —{' '}
                            {acc.accountType === 'Credit Card'
                              ? `Balance ${formatCurrency(acc.currentBalance)}`
                              : formatCurrency(acc.availableBalance)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="tr-recip" className="block text-xs font-bold text-gray-700">
                          Zelle® Recipient
                        </label>
                        <button
                          type="button"
                          onClick={() => setActiveTab('recipients')}
                          className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                        >
                          + Manage Recipients
                        </button>
                      </div>
                      <select
                        id="tr-recip"
                        value={recipientId}
                        onChange={(e) => setRecipientId(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
                      >
                        {recipients.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.email || r.phone}) · {r.bankName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="tr-amt" className="block text-xs font-bold text-gray-700 mb-1">
                        Amount (USD)
                      </label>
                      <input
                        id="tr-amt"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="tr-memo" className="block text-xs font-bold text-gray-700 mb-1">
                        Optional Memo / Description
                      </label>
                      <input
                        id="tr-memo"
                        type="text"
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                        placeholder="e.g., Monthly savings"
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0167C2]/30"
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex items-center gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Review Transfer
                    </button>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {step === 'review' && (
                <div className="max-w-lg space-y-4">
                  <h3 className="text-base font-bold text-gray-900">Review Transfer</h3>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2.5 text-sm border border-gray-200">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Transfer Type</span>
                      <span className="font-semibold text-gray-900">
                        {activeTab === 'zelle' ? 'Zelle® Payment' : 'Internal Transfer'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">From</span>
                      <span className="font-semibold text-gray-900">{sourceAcc?.nickname}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">To</span>
                      <span className="font-semibold text-gray-900">
                        {activeTab === 'internal' ? destAcc?.nickname : selectedRec?.name}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Amount</span>
                      <span className="font-bold text-lg tabular-nums text-black">
                        {formatCurrency(Number(amount))}
                      </span>
                    </div>
                    {memo && (
                      <div className="flex justify-between">
                        <span className="text-gray-500">Memo</span>
                        <span className="text-gray-800">{memo}</span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="transfer-transaction-pin" className="block text-xs font-bold text-gray-700 mb-1">Transaction PIN</label>
                    <input id="transfer-transaction-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" value={transactionPin} onChange={(e) => setTransactionPin(e.target.value.replace(/\\D/g, '').slice(0, 6))} placeholder="Enter 6-digit PIN" className="w-full max-w-xs px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg tracking-[0.35em]" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleConfirmTransfer}
                      disabled={loading}
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {loading ? 'Processing...' : 'Confirm Transfer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('form')}
                      disabled={loading}
                      className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {step === 'done' && confirmedTransfer && (
                <div className="max-w-lg py-4 space-y-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 shrink-0" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">
                        Transfer Recorded
                      </h3>
                      <p className="text-xs text-gray-500">
                        Reference: <span className="font-mono font-semibold text-gray-800">{confirmedTransfer.referenceCode}</span>
                      </p>
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4 text-xs space-y-1.5 border border-gray-200">
                    <p><span className="text-gray-500">Amount:</span> <strong className="tabular-nums">{formatCurrency(confirmedTransfer.amount)}</strong></p>
                    <p><span className="text-gray-500">From:</span> <strong>{confirmedTransfer.sourceName}</strong></p>
                    <p><span className="text-gray-500">To:</span> <strong>{confirmedTransfer.destinationName}</strong></p>
                    <p className="text-[#9E1B32] font-medium pt-1">
                      The account balances and transaction records shown here have been updated. No funds were moved through a bank.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                  >
                    Make Another Transfer
                  </button>
                </div>
              )}
            </>
          )}

          {activeTab === 'recipients' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5">
                <h3 className="text-sm font-bold text-gray-900 mb-3">Add Recipient</h3>
                <form onSubmit={handleAddRecipient} className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <div>
                    <label htmlFor="rec-name" className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
                    <input
                      id="rec-name"
                      type="text"
                      value={newRecName}
                      onChange={(e) => setNewRecName(e.target.value)}
                      placeholder="Jordan Blake"
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-email" className="block text-xs font-semibold text-gray-700 mb-1">Email Address</label>
                    <input
                      id="rec-email"
                      type="email"
                      value={newRecEmail}
                      onChange={(e) => setNewRecEmail(e.target.value)}
                      placeholder="jordan@example.com"
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-phone" className="block text-xs font-semibold text-gray-700 mb-1">Mobile Number</label>
                    <input
                      id="rec-phone"
                      type="text"
                      value={newRecPhone}
                      onChange={(e) => setNewRecPhone(e.target.value)}
                      placeholder="(555) 123-4567"
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="rec-bank" className="block text-xs font-semibold text-gray-700 mb-1">Institution Name</label>
                    <input
                      id="rec-bank"
                      type="text"
                      value={newRecBank}
                      onChange={(e) => setNewRecBank(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Recipient
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7">
                <h3 className="text-sm font-bold text-gray-900 mb-3">Saved Recipients</h3>
                <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
                  {recipients.map((rec) => (
                    <div key={rec.id} className="p-4 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900">{rec.name}</p>
                        <p className="text-xs text-gray-500 truncate">
                          {rec.email} · {rec.phone}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {rec.bankName} · {rec.accountEnding} · Zelle®
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRecipientId(String(rec.id));
                            setActiveTab('zelle');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#0167C2] bg-[#EFF5FC] hover:bg-[#DCE9F8] rounded-full cursor-pointer"
                        >
                          Send
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipient(rec.id)}
                          aria-label={`Remove ${rec.name}`}
                          className="p-2 text-gray-400 hover:text-red-600 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {recipients.length === 0 && (
                    <p className="p-6 text-xs text-gray-500 text-center">No recipients saved yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
              {transfers.map((tr) => (
                <div key={tr.id} className="p-4 flex items-center justify-between gap-4 bg-white">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">
                      {tr.transferKind === 'zelle'
                        ? `Zelle® to ${tr.recipientName}`
                        : `Transfer to ${tr.destinationAccountName}`}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      From {tr.sourceAccountName} · {formatDateTime(tr.createdAt)} · <span className="font-mono">{tr.referenceCode}</span>
                    </p>
                    {tr.memo && <p className="text-xs text-gray-600 mt-0.5">Memo: {tr.memo}</p>}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold tabular-nums text-gray-900">
                      {formatCurrency(tr.amount)}
                    </p>
                    <p className="text-[11px] text-emerald-700 font-medium">{tr.status}</p>
                  </div>
                </div>
              ))}
              {transfers.length === 0 && (
                <p className="p-8 text-xs text-gray-500 text-center">No transfers recorded yet.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
