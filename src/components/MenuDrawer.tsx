import React, { useEffect } from 'react';
import {
  X,
  Wallet,
  LayoutDashboard,
  ShoppingBag,
  ArrowLeftRight,
  Users,
  Receipt,
  Camera,
  History,
  FileText,
  Award,
  User,
  Settings,
  HelpCircle,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import type { UserProfile } from '../types/banking.ts';

export type CustomerRoute =
  | 'accounts'
  | 'account-details'
  | 'open-account'
  | 'dashboard'
  | 'products'
  | 'transfers'
  | 'recipients'
  | 'bill-pay'
  | 'deposit-checks'
  | 'transactions'
  | 'statements'
  | 'rewards'
  | 'profile'
  | 'settings'
  | 'help'
  | 'notifications'
  | 'cart';

interface MenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentRoute: CustomerRoute;
  onNavigate: (route: CustomerRoute) => void;
  onSignOut: () => void;
  user: UserProfile;
}

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  isOpen,
  onClose,
  currentRoute,
  onNavigate,
  onSignOut,
  user,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const menuItems: { route: CustomerRoute; label: string; icon: React.ReactNode }[] = [
    { route: 'accounts', label: 'Accounts', icon: <Wallet className="w-4 h-4" /> },
    { route: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { route: 'products', label: 'Products', icon: <ShoppingBag className="w-4 h-4" /> },
    { route: 'transfers', label: 'Transfers', icon: <ArrowLeftRight className="w-4 h-4" /> },
    { route: 'recipients', label: 'Recipients', icon: <Users className="w-4 h-4" /> },
    { route: 'bill-pay', label: 'Bill Pay', icon: <Receipt className="w-4 h-4" /> },
    { route: 'deposit-checks', label: 'Deposit Checks', icon: <Camera className="w-4 h-4" /> },
    { route: 'transactions', label: 'Transaction History', icon: <History className="w-4 h-4" /> },
    { route: 'statements', label: 'Statements', icon: <FileText className="w-4 h-4" /> },
    { route: 'rewards', label: 'Rewards', icon: <Award className="w-4 h-4" /> },
    { route: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { route: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    { route: 'help', label: 'Help and Support', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Banking Navigation Menu">
      <div
        className="fixed inset-0 bg-black/45 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-xs sm:max-w-sm bg-white h-full shadow-2xl flex flex-col z-10">
        <div className="bg-gradient-to-r from-[#8F1629] via-[#9E1B32] to-[#B0223B] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <p className="text-base font-bold leading-tight">Hello, {user.greetingName}</p>
            <p className="text-xs text-white/85 mt-0.5">{user.membershipTier}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 text-[11px] text-gray-600">
          Bank of America · Unofficial Banking Concept
        </div>

        <nav className="flex-1 overflow-y-auto divide-y divide-gray-100">
          {menuItems.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  onNavigate(item.route);
                  onClose();
                }}
                className={`w-full px-5 py-3.5 flex items-center justify-between text-left text-sm transition-colors cursor-pointer ${
                  active ? 'bg-[#EFF5FC] text-[#0167C2] font-semibold' : 'text-gray-800 hover:bg-gray-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={active ? 'text-[#0167C2]' : 'text-gray-500'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="w-full px-5 py-4 flex items-center justify-between text-left text-sm font-semibold text-[#9E1B32] hover:bg-red-50 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </span>
          </button>
        </nav>
      </aside>
    </div>
  );
};
