import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Trash2, Check, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime } from '../lib/format.ts';
import type { BankNotification } from '../types/banking.ts';

interface NotificationsPageProps {
  onNotificationsUpdated: () => void;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({ onNotificationsUpdated }) => {
  const [notifications, setNotifications] = useState<BankNotification[]>([]);
  const [filter, setFilter] = useState('All');
  const [selected, setSelected] = useState<BankNotification | null>(null);
  const [loading, setLoading] = useState(true);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: BankNotification[] }>('/notifications');
      setNotifications(res.notifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markRead = async (id: number) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
    await loadNotifications();
    onNotificationsUpdated();
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    await loadNotifications();
    onNotificationsUpdated();
  };

  const deleteNotification = async (id: number) => {
    await apiFetch(`/notifications/${id}`, { method: 'DELETE' });
    if (selected?.id === id) setSelected(null);
    await loadNotifications();
    onNotificationsUpdated();
  };

  const categories = ['All', 'Account', 'Transfer', 'Payment', 'Deposit', 'Security', 'Announcement'];
  const filtered =
    filter === 'All' ? notifications : notifications.filter((n) => n.category === filter);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-[0_2px_12px_rgba(0,0,0,0.06)] overflow-hidden">
        <div className="bg-gradient-to-r from-[#8F1629] to-[#9E1B32] px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5" />
            <div>
              <h2 className="text-lg font-bold">Notifications Center</h2>
              <p className="text-xs text-white/85">Simulated account, transfer, payment, and security alerts</p>
            </div>
          </div>
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" /> Mark All Read
          </button>
        </div>

        <div className="p-4 border-b border-gray-200 flex flex-wrap gap-1.5 bg-gray-50">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                filter === cat ? 'bg-[#0167C2] text-white' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="divide-y divide-gray-200">
          {loading ? (
            <p className="p-8 text-center text-sm text-gray-500">Loading notifications...</p>
          ) : filtered.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500">No notifications in this category.</p>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                  n.isRead ? 'bg-white' : 'bg-[#F5F9FF]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelected(n);
                    if (!n.isRead) markRead(n.id);
                  }}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <p className="text-[11px] font-semibold text-[#9E1B32]">
                    {n.category} · {formatDateTime(n.createdAt)} {!n.isRead && '· Unread'}
                  </p>
                  <p className={`text-sm mt-0.5 ${n.isRead ? 'font-medium text-gray-800' : 'font-bold text-gray-900'}`}>
                    {n.title}
                  </p>
                  <p className="text-xs text-gray-600 mt-0.5 line-clamp-2">{n.message}</p>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id)}
                      title="Mark as read"
                      className="p-2 text-[#0167C2] hover:bg-blue-50 rounded-lg cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteNotification(n.id)}
                    title="Delete notification"
                    className="p-2 text-gray-400 hover:text-red-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-[#9E1B32] px-5 py-4 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">{selected.category} Notification</h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close notification"
                className="p-1 hover:bg-white/15 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-gray-500">{formatDateTime(selected.createdAt)}</p>
              <h4 className="text-base font-bold text-gray-900">{selected.title}</h4>
              <p className="text-sm text-gray-700 leading-relaxed">{selected.message}</p>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => deleteNotification(selected.id)}
                className="px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 text-xs font-semibold bg-[#0167C2] text-white rounded-lg cursor-pointer"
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
