import React, { useEffect, useState } from 'react';
import { Receipt, Plus, Pencil, Trash2, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDate } from '../lib/format.ts';
import type { BankAccount, Biller, BillPayment } from '../types/banking.ts';

interface BillPayPageProps {
  accounts: BankAccount[];
  onBalancesUpdated: () => void;
}

export const BillPayPage: React.FC<BillPayPageProps> = ({ accounts, onBalancesUpdated }) => {
  const [tab, setTab] = useState<'pay' | 'billers' | 'history'>('pay');
  const [billers, setBillers] = useState<Biller[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);

  const fundingAccounts = accounts.filter((a) => a.accountType !== 'Credit Card');
  const [selectedBillerId, setSelectedBillerId] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [memo, setMemo] = useState('');
  const [transactionPin, setTransactionPin] = useState('');
  const [step, setStep] = useState<'form' | 'review' | 'done'>('form');
  const [confirmedPayment, setConfirmedPayment] = useState<any>(null);

  // Add/Edit biller state
  const [editingBillerId, setEditingBillerId] = useState<number | null>(null);
  const [billerName, setBillerName] = useState('');
  const [billerCategory, setBillerCategory] = useState('Utilities');
  const [billerAccNum, setBillerAccNum] = useState('');
  const [billerDefaultAmt, setBillerDefaultAmt] = useState('100');
  const [billerDueDay, setBillerDueDay] = useState('15');
  const [billerAutoPay, setBillerAutoPay] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [bRes, pRes] = await Promise.all([
        apiFetch<{ billers: Biller[] }>('/billers'),
        apiFetch<{ payments: BillPayment[] }>('/bill-payments'),
      ]);
      setBillers(bRes.billers);
      setPayments(pRes.payments);
      if (bRes.billers.length > 0 && !selectedBillerId) {
        setSelectedBillerId(String(bRes.billers[0].id));
        setAmount(String(bRes.billers[0].defaultAmount || ''));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (fundingAccounts.length > 0 && !selectedAccountId) {
      const chk = fundingAccounts.find((a) => a.accountType === 'Checking') || fundingAccounts[0];
      setSelectedAccountId(String(chk.id));
    }
  }, [fundingAccounts, selectedAccountId]);

  const currentBiller = billers.find((b) => String(b.id) === selectedBillerId);
  const currentAccount = accounts.find((a) => String(a.id) === selectedAccountId);

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = Number(amount);
    if (!currentBiller) {
      setError('Please select a biller.');
      return;
    }
    if (!currentAccount) {
      setError('Please select a funding account.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError('Please enter a valid payment amount greater than $0.00.');
      return;
    }
    if (num > currentAccount.availableBalance) {
      setError(`Insufficient balance in ${currentAccount.nickname}.`);
      return;
    }
    if (!scheduledDate) {
      setError('Please select a payment date.');
      return;
    }
    setStep('review');
  };

  const handleConfirmPayment = async () => {
    setError(null);
    if (!/^\\d{6}$/.test(transactionPin)) { setError('Enter your 6-digit Transaction PIN to confirm this payment.'); return; }
    setLoading(true);
    try {
      const res = await apiFetch<{ payment: any }>('/bill-payments', {
        method: 'POST',
        body: JSON.stringify({
          billerId: Number(selectedBillerId),
          accountId: Number(selectedAccountId),
          amount: Number(amount),
          scheduledDate,
          memo: memo.trim(),
          transactionPin,
        }),
      });
      setConfirmedPayment(res.payment);
      setTransactionPin('');
      setStep('done');
      await loadData();
      onBalancesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Unable to submit bill payment.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBiller = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (billerName.trim().length < 2) {
      setError('Biller name must be at least 2 characters.');
      return;
    }
    setLoading(true);
    try {
      if (editingBillerId) {
        await apiFetch(`/billers/${editingBillerId}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: billerName.trim(),
            category: billerCategory,
            defaultAmount: Number(billerDefaultAmt || 0),
            dueDay: Number(billerDueDay || 15),
            autoPayEnabled: billerAutoPay,
          }),
        });
        setInfo(`Updated biller "${billerName.trim()}".`);
      } else {
        await apiFetch('/billers', {
          method: 'POST',
          body: JSON.stringify({
            name: billerName.trim(),
            category: billerCategory,
            accountNumber: billerAccNum.trim(),
            defaultAmount: Number(billerDefaultAmt || 0),
            dueDay: Number(billerDueDay || 15),
            autoPayEnabled: billerAutoPay,
          }),
        });
        setInfo(`Added biller "${billerName.trim()}".`);
      }
      setEditingBillerId(null);
      setBillerName('');
      setBillerAccNum('');
      setBillerDefaultAmt('100');
      setBillerAutoPay(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to save biller.');
    } finally {
      setLoading(false);
    }
  };

  const handleEditBiller = (b: Biller) => {
    setEditingBillerId(b.id);
    setBillerName(b.name);
    setBillerCategory(b.category);
    setBillerDefaultAmt(String(b.defaultAmount));
    setBillerDueDay(String(b.dueDay));
    setBillerAutoPay(b.autoPayEnabled);
  };

  const handleDeleteBiller = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/billers/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Could not remove biller.');
    }
  };

  const handleCancelScheduled = async (id: number) => {
    setError(null);
    try {
      await apiFetch(`/bill-payments/${id}/cancel`, { method: 'POST' });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to cancel payment.');
    }
  };

  const statusColor = (status: string) => {
    if (status === 'Completed') return 'text-emerald-700';
    if (status === 'Scheduled') return 'text-[#0167C2]';
    if (status === 'Failed') return 'text-red-700';
    return 'text-gray-500';
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Bill Pay</h2>
            <p className="text-xs text-white/85 mt-0.5">
              Manage billers, payees, and payment statuses
            </p>
          </div>
        </div>

        <div className="flex overflow-x-auto border-b border-gray-200 bg-gray-50 px-3 gap-1">
          {[
            { id: 'pay', label: 'Pay a Bill' },
            { id: 'billers', label: 'Manage Billers' },
            { id: 'history', label: 'Payment History' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as any);
                setError(null);
                setInfo(null);
                setStep('form');
              }}
              className={`px-4 py-3 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'border-[#0167C2] text-[#0167C2] bg-white'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {item.label}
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
          {info && (
            <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {tab === 'pay' && (
            <>
              {step === 'form' && (
                <form onSubmit={handleReview} className="max-w-xl space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="bp-biller" className="block text-xs font-bold text-gray-700">
                        Select Biller
                      </label>
                      <button
                        type="button"
                        onClick={() => setTab('billers')}
                        className="text-xs font-semibold text-[#0167C2] hover:underline cursor-pointer"
                      >
                        + Add / Edit Billers
                      </button>
                    </div>
                    <select
                      id="bp-biller"
                      value={selectedBillerId}
                      onChange={(e) => {
                        setSelectedBillerId(e.target.value);
                        const b = billers.find((x) => String(x.id) === e.target.value);
                        if (b) setAmount(String(b.defaultAmount));
                      }}
                      className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white"
                    >
                      {billers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.accountNumberMasked}) — {b.category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="bp-acc" className="block text-xs font-bold text-gray-700 mb-1">
                      Pay From Account
                    </label>
                    <select
                      id="bp-acc"
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg bg-white"
                    >
                      {fundingAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.nickname} — Available {formatCurrency(acc.availableBalance)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bp-amt" className="block text-xs font-bold text-gray-700 mb-1">
                        Payment Amount (USD)
                      </label>
                      <input
                        id="bp-amt"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="bp-date" className="block text-xs font-bold text-gray-700 mb-1">
                        Payment Date
                      </label>
                      <input
                        id="bp-date"
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="bp-memo" className="block text-xs font-bold text-gray-700 mb-1">
                      Optional Memo
                    </label>
                    <input
                      id="bp-memo"
                      type="text"
                      value={memo}
                      onChange={(e) => setMemo(e.target.value)}
                      placeholder="e.g., December statement"
                      className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>

                  <p className="text-[11px] text-gray-500">
                    Payments dated today update the account activity shown here; future dates are saved as Scheduled. No payment is sent to a biller.
                  </p>

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Review Bill Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAmount('');
                        setMemo('');
                      }}
                      className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {step === 'review' && (
                <div className="max-w-lg space-y-4">
                  <h3 className="text-base font-bold text-gray-900">Review Bill Payment</h3>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-2.5 text-sm border border-gray-200">
                    <div className="flex justify-between">
                      <span className="text-gray-500">Biller</span>
                      <span className="font-semibold text-gray-900">{currentBiller?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Pay From</span>
                      <span className="font-semibold text-gray-900">{currentAccount?.nickname}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Payment Date</span>
                      <span className="font-semibold text-gray-900">{formatDate(scheduledDate)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500">Amount</span>
                      <span className="font-bold text-lg tabular-nums text-black">{formatCurrency(Number(amount))}</span>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="bill-transaction-pin" className="block text-xs font-bold text-gray-700 mb-1">Transaction PIN</label>
                    <input id="bill-transaction-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" value={transactionPin} onChange={(e) => setTransactionPin(e.target.value.replace(/\\D/g, '').slice(0, 6))} placeholder="Enter 6-digit PIN" className="w-full max-w-xs px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg tracking-[0.35em]" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleConfirmPayment}
                      disabled={loading}
                      className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                    >
                      {loading ? 'Submitting...' : 'Confirm Payment'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('form')}
                      className="px-4 py-2.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {step === 'done' && confirmedPayment && (
                <div className="max-w-lg py-4 space-y-4">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 shrink-0" />
                    <div>
                      <h3 className="text-base font-bold text-gray-900">
                        Bill Payment {confirmedPayment.status}
                      </h3>
                      <p className="text-xs text-gray-500">
                        Reference: <span className="font-mono font-semibold text-gray-800">{confirmedPayment.referenceCode}</span>
                      </p>
                    </div>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-4 text-xs space-y-1.5 border border-gray-200">
                    <p><span className="text-gray-500">Biller:</span> <strong>{confirmedPayment.billerName}</strong></p>
                    <p><span className="text-gray-500">Amount:</span> <strong className="tabular-nums">{formatCurrency(confirmedPayment.amount)}</strong></p>
                    <p><span className="text-gray-500">Date:</span> <strong>{formatDate(confirmedPayment.scheduledDate)}</strong></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('form');
                      setConfirmedPayment(null);
                    }}
                    className="px-5 py-2.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                  >
                    Schedule Another Payment
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'billers' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5">
                <h3 className="text-sm font-bold text-gray-900 mb-3">
                  {editingBillerId ? 'Edit Biller' : 'Add Biller'}
                </h3>
                <form onSubmit={handleSaveBiller} className="space-y-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <div>
                    <label htmlFor="bl-name" className="block text-xs font-semibold text-gray-700 mb-1">Biller Name</label>
                    <input
                      id="bl-name"
                      type="text"
                      value={billerName}
                      onChange={(e) => setBillerName(e.target.value)}
                      placeholder="City Water Utility"
                      className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="bl-cat" className="block text-xs font-semibold text-gray-700 mb-1">Category</label>
                      <select
                        id="bl-cat"
                        value={billerCategory}
                        onChange={(e) => setBillerCategory(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                      >
                        <option>Utilities</option>
                        <option>Internet &amp; Cable</option>
                        <option>Housing</option>
                        <option>Insurance</option>
                        <option>Mobile</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="bl-amt" className="block text-xs font-semibold text-gray-700 mb-1">Default Amount</label>
                      <input
                        id="bl-amt"
                        type="number"
                        min="0"
                        step="0.01"
                        value={billerDefaultAmt}
                        onChange={(e) => setBillerDefaultAmt(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>
                  {!editingBillerId && (
                    <div>
                      <label htmlFor="bl-acc" className="block text-xs font-semibold text-gray-700 mb-1">Account Reference (Last 4)</label>
                      <input
                        id="bl-acc"
                        type="text"
                        maxLength={12}
                        value={billerAccNum}
                        onChange={(e) => setBillerAccNum(e.target.value)}
                        placeholder="e.g., 4412"
                        className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={billerAutoPay}
                        onChange={(e) => setBillerAutoPay(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      Auto-Pay Enabled
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={billerDueDay}
                      onChange={(e) => setBillerDueDay(e.target.value)}
                      aria-label="Due Day of Month"
                      className="w-16 px-2 py-1 text-xs bg-white border border-gray-300 rounded"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2.5 bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> {editingBillerId ? 'Update Biller' : 'Add Biller'}
                    </button>
                    {editingBillerId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBillerId(null);
                          setBillerName('');
                        }}
                        className="px-3 py-2.5 bg-white border border-gray-300 text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7">
                <h3 className="text-sm font-bold text-gray-900 mb-3">Your Billers</h3>
                <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
                  {billers.map((b) => (
                    <div key={b.id} className="p-4 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900">{b.name}</p>
                        <p className="text-xs text-gray-500">
                          {b.category} · {b.accountNumberMasked} · Typical {formatCurrency(b.defaultAmount)}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          Due day {b.dueDay} · Auto-Pay: {b.autoPayEnabled ? 'On' : 'Off'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBillerId(String(b.id));
                            setAmount(String(b.defaultAmount));
                            setTab('pay');
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-[#0167C2] bg-[#EFF5FC] hover:bg-[#DCE9F8] rounded-full cursor-pointer"
                        >
                          Pay
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditBiller(b)}
                          aria-label={`Edit ${b.name}`}
                          className="p-2 text-gray-400 hover:text-[#0167C2] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBiller(b.id)}
                          aria-label={`Delete ${b.name}`}
                          className="p-2 text-gray-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {billers.length === 0 && (
                    <p className="p-6 text-xs text-gray-500 text-center">No billers saved yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'history' && (
            <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
              {payments.map((p) => (
                <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-gray-400 shrink-0" />
                      <p className="text-sm font-bold text-gray-900">{p.billerName}</p>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      From {p.accountName} · Date: {formatDate(p.scheduledDate)} · <span className="font-mono">{p.referenceCode}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-gray-900">{formatCurrency(p.amount)}</p>
                      <p className={`text-xs font-semibold ${statusColor(p.status)}`}>{p.status}</p>
                    </div>
                    {p.status === 'Scheduled' && (
                      <button
                        type="button"
                        onClick={() => handleCancelScheduled(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {payments.length === 0 && (
                <p className="p-8 text-xs text-gray-500 text-center">No bill payments recorded yet.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
