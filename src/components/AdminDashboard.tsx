import React, { useEffect, useState } from 'react';
import {
  Shield,
  Users,
  Wallet,
  Activity,
  Bell,
  FileSearch,
  LogOut,
  Search,
  Plus,
  Pencil,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatDateTime } from '../lib/format.ts';
import type { AuditLogRecord, BankAccount, TransactionRecord, UserProfile } from '../types/banking.ts';

interface AdminDashboardProps {
  adminUser: UserProfile;
  onSignOut: () => void;
}

type AdminTab = 'overview' | 'customers' | 'accounts' | 'activity' | 'notifications' | 'audit';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ adminUser, onSignOut }) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<any>(null);
  const [customers, setCustomers] = useState<(UserProfile & { accountCount: number; totalCash: number })[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<{
    customer: UserProfile;
    accounts: BankAccount[];
    transactions: TransactionRecord[];
  } | null>(null);

  const [activity, setActivity] = useState<{
    transactions: (TransactionRecord & { userEmail?: string })[];
    transfers: any[];
    payments: any[];
    deposits: any[];
    accounts: (BankAccount & { ownerName?: string; ownerEmail?: string })[];
  } | null>(null);
  const [activitySubTab, setActivitySubTab] = useState<'transactions' | 'transfers' | 'payments' | 'deposits'>('transactions');
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  // Admin Account Actions
  const [newAccUserId, setNewAccUserId] = useState('');
  const [newAccType, setNewAccType] = useState('Checking');
  const [newAccNickname, setNewAccNickname] = useState('');
  const [newAccBalance, setNewAccBalance] = useState('1000');

  const [editingAcc, setEditingAcc] = useState<BankAccount | null>(null);
  const [editNicknameVal, setEditNicknameVal] = useState('');

  const [adjustAcc, setAdjustAcc] = useState<BankAccount | null>(null);
  const [adjustType, setAdjustType] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Notification dispatch
  const [notifUserId, setNotifUserId] = useState('');
  const [notifCategory, setNotifCategory] = useState('Announcement');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadAll = async (searchQuery = customerSearch) => {
    try {
      const [ovRes, custRes, actRes, audRes] = await Promise.all([
        apiFetch<{ stats: any }>('/admin/overview'),
        apiFetch<{ customers: any[] }>(`/admin/customers?search=${encodeURIComponent(searchQuery)}`),
        apiFetch<any>('/admin/activity'),
        apiFetch<{ logs: AuditLogRecord[] }>('/admin/audit-logs'),
      ]);
      setStats(ovRes.stats);
      setCustomers(custRes.customers);
      setActivity(actRes);
      setAuditLogs(audRes.logs);
      if (custRes.customers.length > 0 && !newAccUserId) {
        setNewAccUserId(String(custRes.customers[0].id));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load administrator data.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const inspectCustomer = async (id: number) => {
    setError(null);
    try {
      const res = await apiFetch<any>(`/admin/customers/${id}`);
      setSelectedCustomer(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer profile.');
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!newAccUserId || newAccNickname.trim().length < 2) {
      setError('Select a customer and enter an account nickname.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/admin/accounts', {
        method: 'POST',
        body: JSON.stringify({
          userId: Number(newAccUserId),
          accountType: newAccType,
          nickname: newAccNickname.trim(),
          initialBalance: Number(newAccBalance || 0),
        }),
      });
      setNewAccNickname('');
      setFeedback('Created simulated account and recorded audit log.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAcc) return;
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/admin/accounts/${editingAcc.id}/nickname`, {
        method: 'PUT',
        body: JSON.stringify({ nickname: editNicknameVal.trim() }),
      });
      setEditingAcc(null);
      setFeedback('Account nickname updated and audited.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to rename account.');
    }
  };

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustAcc) return;
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/admin/accounts/${adjustAcc.id}/adjust-balance`, {
        method: 'POST',
        body: JSON.stringify({
          adjustmentType: adjustType,
          amount: Number(adjustAmount),
          reason: adjustReason.trim(),
        }),
      });
      setAdjustAcc(null);
      setAdjustAmount('');
      setAdjustReason('');
      setFeedback('Simulated balance adjustment applied and logged.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Balance adjustment failed.');
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (notifTitle.trim().length < 3 || notifMessage.trim().length < 5) {
      setError('Notification title and message are required.');
      return;
    }
    try {
      const res = await apiFetch<{ sentCount: number }>('/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          userId: notifUserId ? Number(notifUserId) : null,
          category: notifCategory,
          title: notifTitle.trim(),
          message: notifMessage.trim(),
        }),
      });
      setNotifTitle('');
      setNotifMessage('');
      setFeedback(`Dispatched simulated notification to ${res.sentCount} customer(s) and recorded audit log.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to send notification.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-col">
      <header className="bg-[#012169] text-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Shield className="w-6 h-6 text-blue-200 shrink-0" />
            <div>
              <h1 className="text-base font-bold leading-tight">Meridian Commercial Bank — Admin Console</h1>
              <p className="text-[11px] text-blue-200 leading-tight">
                Protected RBAC Operations · Signed in as {adminUser.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>

        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 border-t border-white/10">
          {[
            { id: 'overview', label: 'Overview', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'customers', label: 'Customers', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'accounts', label: 'Accounts & Balances', icon: <Wallet className="w-3.5 h-3.5" /> },
            { id: 'activity', label: 'Activity Review', icon: <DollarSign className="w-3.5 h-3.5" /> },
            { id: 'notifications', label: 'Notifications', icon: <Bell className="w-3.5 h-3.5" /> },
            { id: 'audit', label: 'Audit Logs', icon: <FileSearch className="w-3.5 h-3.5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminTab)}
              className={`px-4 py-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'border-white text-white bg-white/10'
                  : 'border-transparent text-blue-100 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {feedback && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback}</span>
          </div>
        )}

        {tab === 'overview' && stats && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 shadow-xs border-t-[3px] border-[#012169]">
                <p className="text-xs text-gray-500">Demo Customers</p>
                <p className="text-2xl font-bold text-black tabular-nums mt-1">{stats.customerCount}</p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-xs border-t-[3px] border-[#0167C2]">
                <p className="text-xs text-gray-500">Simulated Accounts</p>
                <p className="text-2xl font-bold text-black tabular-nums mt-1">{stats.accountCount}</p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-xs border-t-[3px] border-emerald-600">
                <p className="text-xs text-gray-500">Total Simulated Deposits</p>
                <p className="text-2xl font-bold text-black tabular-nums mt-1">
                  {formatCurrency(stats.totalSimulatedDeposits)}
                </p>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-xs border-t-[3px] border-[#9E1B32]">
                <p className="text-xs text-gray-500">Audit Log Entries</p>
                <p className="text-2xl font-bold text-black tabular-nums mt-1">{stats.auditCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl p-5 shadow-xs space-y-2">
                <h2 className="text-sm font-bold text-gray-900">Simulated Operations Summary</h2>
                <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-500">Transactions</span>
                    <p className="text-lg font-bold tabular-nums">{stats.txCount}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-500">Transfers</span>
                    <p className="text-lg font-bold tabular-nums">{stats.transferCount}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-500">Bill Payments</span>
                    <p className="text-lg font-bold tabular-nums">{stats.paymentCount}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <span className="text-gray-500">Check Deposits</span>
                    <p className="text-lg font-bold tabular-nums">{stats.depositCount}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl p-5 shadow-xs space-y-2">
                <h2 className="text-sm font-bold text-gray-900">Recent Audit Activity</h2>
                <div className="divide-y divide-gray-100">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-2 text-xs">
                      <p className="font-semibold text-gray-900">
                        {log.action} · <span className="text-gray-500 font-normal">{log.actorEmail}</span>
                      </p>
                      <p className="text-gray-600 truncate">{log.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'customers' && (
          <div className="bg-white rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900">Demonstration Customers</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadAll(customerSearch);
                }}
                className="flex gap-2"
              >
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="pl-9 pr-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-[#0167C2] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Search
                </button>
              </form>
            </div>

            <div className="divide-y divide-gray-200">
              {customers.map((c) => (
                <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-gray-900">{c.fullName}</p>
                    <p className="text-xs text-gray-500">
                      {c.email} · {c.phone} · {c.membershipTier}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5 tabular-nums">
                      {c.accountCount} account(s) · Cash Total {formatCurrency(c.totalCash)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => inspectCustomer(c.id)}
                    className="px-4 py-1.5 rounded-full bg-[#EFF3F7] hover:bg-[#E1E8F0] text-[#00529B] text-xs font-bold cursor-pointer"
                  >
                    INSPECT PROFILE
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'accounts' && activity && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 bg-white rounded-xl shadow-xs p-5 space-y-3 h-fit">
              <h2 className="text-sm font-bold text-gray-900">Create Simulated Account</h2>
              <form onSubmit={handleCreateAccount} className="space-y-3">
                <div>
                  <label htmlFor="adm-new-cust" className="block text-xs font-semibold text-gray-700 mb-1">Customer</label>
                  <select
                    id="adm-new-cust"
                    value={newAccUserId}
                    onChange={(e) => setNewAccUserId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-new-type" className="block text-xs font-semibold text-gray-700 mb-1">Account Type</label>
                  <select
                    id="adm-new-type"
                    value={newAccType}
                    onChange={(e) => setNewAccType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="Checking">Checking</option>
                    <option value="Savings">Savings</option>
                    <option value="Credit Card">Credit Card</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="adm-new-nick" className="block text-xs font-semibold text-gray-700 mb-1">Account Nickname</label>
                  <input
                    id="adm-new-nick"
                    type="text"
                    value={newAccNickname}
                    onChange={(e) => setNewAccNickname(e.target.value)}
                    placeholder="e.g., Executive Checking"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="adm-new-bal" className="block text-xs font-semibold text-gray-700 mb-1">Initial Balance (USD)</label>
                  <input
                    id="adm-new-bal"
                    type="number"
                    min="0"
                    step="0.01"
                    value={newAccBalance}
                    onChange={(e) => setNewAccBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#012169] hover:bg-[#00174A] text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Create Account
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 bg-white rounded-xl shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-200">
                <h2 className="text-sm font-bold text-gray-900">All Demonstration Accounts</h2>
              </div>
              <div className="divide-y divide-gray-200">
                {activity.accounts.map((acc) => (
                  <div key={acc.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900">{acc.nickname}</p>
                      <p className="text-xs text-gray-500">
                        Owner: {acc.ownerName} ({acc.ownerEmail}) · {acc.accountType} · {acc.maskedNumber}
                      </p>
                      <p className="text-xs font-semibold text-gray-800 mt-0.5 tabular-nums">
                        Available: {formatCurrency(acc.availableBalance)} · Current: {formatCurrency(acc.currentBalance)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAcc(acc);
                          setEditNicknameVal(acc.nickname);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-xs font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Nickname
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdjustAcc(acc)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0167C2] hover:bg-[#00529B] text-white text-xs font-semibold cursor-pointer"
                      >
                        <DollarSign className="w-3.5 h-3.5" /> Adjust Balance
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'activity' && activity && (
          <div className="bg-white rounded-xl shadow-xs overflow-hidden">
            <div className="flex border-b border-gray-200 bg-gray-50 px-3 gap-1 overflow-x-auto">
              {[
                { id: 'transactions', label: `Transactions (${activity.transactions.length})` },
                { id: 'transfers', label: `Transfers (${activity.transfers.length})` },
                { id: 'payments', label: `Bill Payments (${activity.payments.length})` },
                { id: 'deposits', label: `Check Deposits (${activity.deposits.length})` },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActivitySubTab(s.id as any)}
                  className={`px-4 py-3 text-xs font-semibold border-b-2 whitespace-nowrap cursor-pointer ${
                    activitySubTab === s.id
                      ? 'border-[#012169] text-[#012169] bg-white'
                      : 'border-transparent text-gray-600'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="divide-y divide-gray-200">
              {activitySubTab === 'transactions' &&
                activity.transactions.map((t) => (
                  <div key={t.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">{t.merchantOrTitle}</p>
                      <p className="text-gray-500">
                        {t.userEmail} · {t.accountNickname} · {formatDateTime(t.occurredAt)} · <span className="font-mono">{t.referenceCode}</span>
                      </p>
                    </div>
                    <span className={`font-bold tabular-nums ${t.direction === 'credit' ? 'text-emerald-700' : 'text-gray-900'}`}>
                      {t.direction === 'credit' ? '+' : '-'}{formatCurrency(t.amount)}
                    </span>
                  </div>
                ))}

              {activitySubTab === 'transfers' &&
                activity.transfers.map((tr) => (
                  <div key={tr.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">
                        {tr.sourceAccountName} → {tr.destinationAccountName || tr.recipientName}
                      </p>
                      <p className="text-gray-500">
                        {tr.userEmail} · {tr.transferKind} · {formatDateTime(tr.createdAt)} · <span className="font-mono">{tr.referenceCode}</span>
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-gray-900">{formatCurrency(tr.amount)}</span>
                  </div>
                ))}

              {activitySubTab === 'payments' &&
                activity.payments.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">{p.billerName} ({p.status})</p>
                      <p className="text-gray-500">
                        {p.userEmail} · {p.accountName} · Date: {p.scheduledDate} · <span className="font-mono">{p.referenceCode}</span>
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-gray-900">{formatCurrency(p.amount)}</span>
                  </div>
                ))}

              {activitySubTab === 'deposits' &&
                activity.deposits.map((d) => (
                  <div key={d.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-bold text-gray-900">Check #{d.checkNumber} → {d.accountName}</p>
                      <p className="text-gray-500">
                        {d.userEmail} · {formatDateTime(d.createdAt)} · <span className="font-mono">{d.referenceCode}</span>
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-emerald-700">+{formatCurrency(d.amount)}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="max-w-xl bg-white rounded-xl shadow-xs p-5 space-y-4">
            <h2 className="text-base font-bold text-gray-900">Dispatch Demonstration Notification</h2>
            <form onSubmit={handleSendNotification} className="space-y-3">
              <div>
                <label htmlFor="adm-notif-target" className="block text-xs font-semibold text-gray-700 mb-1">Target Customer</label>
                <select
                  id="adm-notif-target"
                  value={notifUserId}
                  onChange={(e) => setNotifUserId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  <option value="">All Demonstration Customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.fullName} ({c.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="adm-notif-cat" className="block text-xs font-semibold text-gray-700 mb-1">Category</label>
                <select
                  id="adm-notif-cat"
                  value={notifCategory}
                  onChange={(e) => setNotifCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  <option>Announcement</option>
                  <option>Account</option>
                  <option>Security</option>
                  <option>Payment</option>
                </select>
              </div>
              <div>
                <label htmlFor="adm-notif-title" className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
                <input
                  id="adm-notif-title"
                  type="text"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="Simulated Maintenance Notice"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="adm-notif-msg" className="block text-xs font-semibold text-gray-700 mb-1">Message</label>
                <textarea
                  id="adm-notif-msg"
                  rows={3}
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="Write announcement details..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#012169] hover:bg-[#00174A] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Send Notification
              </button>
            </form>
          </div>
        )}

        {tab === 'audit' && (
          <div className="bg-white rounded-xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">Administrative &amp; System Audit Logs</h2>
              <span className="text-xs text-gray-500">{auditLogs.length} entries</span>
            </div>
            <div className="divide-y divide-gray-200">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-gray-900">
                      <span className="font-mono text-[#012169]">{log.action}</span> · {log.targetType} #{log.targetId}
                    </p>
                    <p className="text-gray-700 mt-0.5">{log.details}</p>
                    <p className="text-gray-400 mt-0.5">
                      Actor: {log.actorEmail} ({log.actorRole})
                    </p>
                  </div>
                  <span className="text-gray-500 font-mono shrink-0">{formatDateTime(log.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Customer Profile Inspector Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="bg-[#012169] px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">{selectedCustomer.customer.fullName}</h3>
                <p className="text-xs text-blue-200">{selectedCustomer.customer.email}</p>
              </div>
              <button type="button" onClick={() => setSelectedCustomer(null)} className="p-1 hover:bg-white/15 rounded-full cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-gray-50 p-3 rounded-lg border border-gray-200">
                <div><span className="text-gray-500">Phone:</span> <strong>{selectedCustomer.customer.phone}</strong></div>
                <div><span className="text-gray-500">Tier:</span> <strong>{selectedCustomer.customer.membershipTier}</strong></div>
                <div className="col-span-2"><span className="text-gray-500">Address:</span> <strong>{selectedCustomer.customer.addressLine}, {selectedCustomer.customer.city}, {selectedCustomer.customer.state} {selectedCustomer.customer.postalCode}</strong></div>
              </div>
              <div>
                <h4 className="font-bold text-gray-900 mb-2">Customer Accounts</h4>
                <div className="space-y-2">
                  {selectedCustomer.accounts.map((a) => (
                    <div key={a.id} className="p-3 border border-gray-200 rounded-lg flex justify-between">
                      <div>
                        <p className="font-bold">{a.nickname}</p>
                        <p className="text-gray-500">{a.accountType} · {a.maskedNumber}</p>
                      </div>
                      <p className="font-bold tabular-nums">{formatCurrency(a.availableBalance)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Account Nickname Modal */}
      {editingAcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveNickname} className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-gray-900">Edit Account Nickname</h3>
            <input
              type="text"
              value={editNicknameVal}
              onChange={(e) => setEditNicknameVal(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingAcc(null)} className="px-4 py-2 text-xs font-semibold border border-gray-300 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#012169] text-white rounded-lg cursor-pointer">
                Save Nickname
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Adjust Balance Modal */}
      {adjustAcc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <form onSubmit={handleAdjustBalance} className="bg-white rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-bold text-gray-900">Adjust Simulated Balance</h3>
              <p className="text-xs text-gray-500 mt-0.5">{adjustAcc.nickname} (Current Available: {formatCurrency(adjustAcc.availableBalance)})</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustType('credit')}
                className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  adjustType === 'credit' ? 'bg-emerald-50 border-emerald-600 text-emerald-800' : 'border-gray-300 text-gray-700'
                }`}
              >
                Credit (+)
              </button>
              <button
                type="button"
                onClick={() => setAdjustType('debit')}
                className={`py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  adjustType === 'debit' ? 'bg-red-50 border-red-600 text-red-800' : 'border-gray-300 text-gray-700'
                }`}
              >
                Debit (-)
              </button>
            </div>
            <div>
              <label htmlFor="adj-amt" className="block text-xs font-semibold text-gray-700 mb-1">Amount (USD)</label>
              <input
                id="adj-amt"
                type="number"
                min="0.01"
                step="0.01"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm font-mono border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="adj-reason" className="block text-xs font-semibold text-gray-700 mb-1">Administrative Reason (Logged)</label>
              <input
                id="adj-reason"
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="e.g., Demonstration balance replenishment"
                required
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustAcc(null)} className="px-4 py-2 text-xs font-semibold border border-gray-300 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0167C2] text-white rounded-lg cursor-pointer">
                Apply Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
