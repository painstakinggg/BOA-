import React from 'react';
import {
  Bell,
  HelpCircle,
  ShoppingCart,
  LogOut,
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
} from 'lucide-react';
import {
  NavAccountsIcon,
  NavTransferIcon,
  NavBillPayIcon,
  NavDepositIcon,
  NavMenuIcon,
} from './BankIcons.tsx';
import type { CustomerRoute } from './MenuDrawer.tsx';
import type { UserProfile } from '../types/banking.ts';

interface BankingShellProps {
  user: UserProfile;
  currentRoute: CustomerRoute;
  onNavigate: (route: CustomerRoute) => void;
  onOpenMenu: () => void;
  onSignOut: () => void;
  unreadNotifications: number;
  cartCount: number;
  isMenuOpen: boolean;
  children: React.ReactNode;
}

export const BankingShell: React.FC<BankingShellProps> = ({
  user,
  currentRoute,
  onNavigate,
  onOpenMenu,
  onSignOut,
  unreadNotifications,
  cartCount,
  isMenuOpen,
  children,
}) => {
  const isAccountsActive =
    currentRoute === 'accounts' || currentRoute === 'account-details' || currentRoute === 'open-account';
  const isDashboardActive = currentRoute === 'dashboard';
  const isProductsActive = currentRoute === 'products';

  const bottomActive = (key: 'accounts' | 'transfers' | 'bill-pay' | 'deposit-checks' | 'menu') => {
    if (isMenuOpen) return key === 'menu';
    if (key === 'accounts') return isAccountsActive;
    if (key === 'transfers') return currentRoute === 'transfers' || currentRoute === 'recipients';
    if (key === 'bill-pay') return currentRoute === 'bill-pay';
    if (key === 'deposit-checks') return currentRoute === 'deposit-checks';
    return false;
  };

  const sidebarItems: { route: CustomerRoute; label: string; icon: React.ReactNode }[] = [
    { route: 'accounts', label: 'Accounts', icon: <Wallet className="w-4 h-4" /> },
    { route: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { route: 'products', label: 'Products', icon: <ShoppingBag className="w-4 h-4" /> },
    { route: 'transfers', label: 'Transfer | Zelle®', icon: <ArrowLeftRight className="w-4 h-4" /> },
    { route: 'recipients', label: 'Recipients', icon: <Users className="w-4 h-4" /> },
    { route: 'bill-pay', label: 'Bill Pay', icon: <Receipt className="w-4 h-4" /> },
    { route: 'deposit-checks', label: 'Deposit Checks', icon: <Camera className="w-4 h-4" /> },
    { route: 'transactions', label: 'Transaction History', icon: <History className="w-4 h-4" /> },
    { route: 'statements', label: 'Statements', icon: <FileText className="w-4 h-4" /> },
    { route: 'rewards', label: 'My Rewards', icon: <Award className="w-4 h-4" /> },
    { route: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { route: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    { route: 'help', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-col">
      {/* TOP NAVIGATION (Consistent across main banking pages, faithful to screenshot on mobile) */}
      <header className="sticky top-0 z-30 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
        {/* Desktop & Tablet Brand + Utility Bar */}
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          {/* Row 1: Mobile matches screenshot [Bell] ---- [?] ---- [Cart(badge) SignOut] */}
          <div className="h-12 md:h-14 flex items-center justify-between">
            {/* Mobile Left: Notification Bell | Desktop Left: Brand Wordmark */}
            <div className="flex items-center gap-3 min-w-[72px]">
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                aria-label="Notifications"
                className="md:hidden relative w-11 h-11 flex items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <Bell className="w-[22px] h-[22px] stroke-[1.7]" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 bg-[#0167C2] text-white text-[10px] font-bold rounded flex items-center justify-center leading-none">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="hidden md:flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="w-8 h-8 rounded-lg bg-[#9E1B32] text-white font-bold text-base flex items-center justify-center">
                  M
                </span>
                <span>
                  <span className="block text-sm font-bold text-gray-900 leading-none">
                    Meridian Commercial Bank
                  </span>
                </span>
              </button>
            </div>

            {/* Mobile Center: Help (?) icon | Desktop Center: Help & Utility */}
            <div className="flex items-center justify-center md:hidden">
              <button
                type="button"
                onClick={() => onNavigate('help')}
                aria-label="Help and Support"
                className="w-11 h-11 flex items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <HelpCircle className="w-[24px] h-[24px] stroke-[1.6]" />
              </button>
            </div>

            {/* Right Utility Icons (Mobile: Cart + SignOut; Desktop: Bell + Help + Cart + SignOut) */}
            <div className="flex items-center justify-end gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                aria-label="Notifications"
                className="hidden md:flex relative w-10 h-10 items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <Bell className="w-[21px] h-[21px] stroke-[1.7]" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 bg-[#0167C2] text-white text-[10px] font-bold rounded flex items-center justify-center leading-none">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('help')}
                aria-label="Help and Support"
                className="hidden md:flex w-10 h-10 items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <HelpCircle className="w-[21px] h-[21px] stroke-[1.7]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('cart')}
                aria-label="Shopping Cart"
                className="relative w-11 h-11 md:w-10 md:h-10 flex items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <ShoppingCart className="w-[22px] h-[22px] stroke-[1.7]" />
                {cartCount > 0 && (
                  <span className="absolute top-1 right-0.5 min-w-[18px] h-[18px] px-1 bg-[#0167C2] text-white text-[11px] font-bold rounded flex items-center justify-center leading-none tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign Out"
                title="Sign Out"
                className="w-11 h-11 md:w-10 md:h-10 flex items-center justify-center text-[#9E1B32] hover:bg-gray-50 rounded-full transition-colors cursor-pointer"
              >
                <LogOut className="w-[22px] h-[22px] stroke-[1.7]" />
              </button>
            </div>
          </div>

          {/* Row 2: Main 3 Navigation Tabs (Accounts | Dashboard | Products) */}
          <nav aria-label="Primary banking tabs" className="grid grid-cols-3 md:flex md:items-center md:gap-10 border-t border-gray-100 md:border-t-0">
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className={`py-2.5 text-center md:text-left text-[15px] font-medium transition-colors border-b-[2.5px] whitespace-nowrap cursor-pointer ${
                isAccountsActive
                  ? 'text-[#9E1B32] border-[#9E1B32] font-semibold'
                  : 'text-[#5C5E62] border-transparent hover:text-gray-900'
              }`}
            >
              Accounts
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className={`py-2.5 text-center md:text-left text-[15px] font-medium transition-colors border-b-[2.5px] whitespace-nowrap cursor-pointer ${
                isDashboardActive
                  ? 'text-[#9E1B32] border-[#9E1B32] font-semibold'
                  : 'text-[#5C5E62] border-transparent hover:text-gray-900'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className={`py-2.5 text-center md:text-left text-[15px] font-medium transition-colors border-b-[2.5px] whitespace-nowrap cursor-pointer ${
                isProductsActive
                  ? 'text-[#9E1B32] border-[#9E1B32] font-semibold'
                  : 'text-[#5C5E62] border-transparent hover:text-gray-900'
              }`}
            >
              Products
            </button>
          </nav>
        </div>
      </header>

      {/* BODY LAYOUT: Mobile single-column | Tablet & Desktop Sidebar + Main Content */}
      <div className="flex-1 w-full max-w-7xl mx-auto md:flex md:gap-6 md:px-6 md:py-6">
        {/* Desktop & Tablet Sidebar Navigation */}
        <aside className="hidden md:flex md:flex-col md:w-56 lg:w-64 shrink-0">
          <div className="bg-white rounded-xl shadow-[0_2px_10px_rgba(0,0,0,0.05)] overflow-hidden sticky top-[120px]">
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#8F1629] to-[#9E1B32] text-white">
              <p className="text-sm font-bold">Hello, {user.greetingName}</p>
              <p className="text-[11px] text-white/85 truncate">{user.membershipTier}</p>
            </div>
            <nav className="py-1.5 divide-y divide-gray-50">
              {sidebarItems.map((item) => {
                const active =
                  currentRoute === item.route ||
                  (item.route === 'accounts' && isAccountsActive);
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className={`w-full px-4 py-2.5 flex items-center gap-3 text-left text-[13px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EFF5FC] text-[#0167C2] font-semibold'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <span className={active ? 'text-[#0167C2]' : 'text-gray-400'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Scrollable Content Area */}
        <main className="flex-1 min-w-0 px-3.5 pt-3.5 pb-[106px] md:p-0">
          {children}
        </main>
      </div>

      {/* CRITICAL: FIXED FIVE-ITEM BOTTOM MOBILE NAVIGATION (Mobile only; adapted to sidebar on Tablet/Desktop) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E1E4E8] pb-safe"
      >
        <div className="grid grid-cols-5 h-[86px] items-center">
          <button
            type="button"
            onClick={() => onNavigate('accounts')}
            className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
              bottomActive('accounts') ? 'text-[#0167C2]' : 'text-[#5F6368]'
            }`}
          >
            <NavAccountsIcon className="w-7 h-7" />
            <span className={`text-[11px] leading-tight text-center ${bottomActive('accounts') ? 'font-semibold' : 'font-normal'}`}>
              Accounts
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className={`h-full flex flex-col items-center justify-center gap-1 px-0.5 transition-colors cursor-pointer ${
              bottomActive('transfers') ? 'text-[#0167C2]' : 'text-[#5F6368]'
            }`}
          >
            <NavTransferIcon className="w-8 h-7" />
            <span className={`text-[10.5px] leading-tight text-center whitespace-nowrap ${bottomActive('transfers') ? 'font-semibold' : 'font-normal'}`}>
              Transfer | Zelle®
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bill-pay')}
            className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
              bottomActive('bill-pay') ? 'text-[#0167C2]' : 'text-[#5F6368]'
            }`}
          >
            <NavBillPayIcon className="w-7 h-7" />
            <span className={`text-[11px] leading-tight text-center ${bottomActive('bill-pay') ? 'font-semibold' : 'font-normal'}`}>
              Bill Pay
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('deposit-checks')}
            className={`h-full flex flex-col items-center justify-center gap-1 px-0.5 transition-colors cursor-pointer ${
              bottomActive('deposit-checks') ? 'text-[#0167C2]' : 'text-[#5F6368]'
            }`}
          >
            <NavDepositIcon className="w-7 h-7" />
            <span className={`text-[10.5px] leading-tight text-center whitespace-nowrap ${bottomActive('deposit-checks') ? 'font-semibold' : 'font-normal'}`}>
              Deposit Checks
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            className={`h-full flex flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
              bottomActive('menu') ? 'text-[#0167C2]' : 'text-[#5F6368]'
            }`}
          >
            <NavMenuIcon className="w-7 h-7" />
            <span className={`text-[11px] leading-tight text-center ${bottomActive('menu') ? 'font-semibold' : 'font-normal'}`}>
              Menu
            </span>
          </button>
        </div>
      </nav>
      <footer className="w-full border-t border-gray-100 bg-white px-4 py-3 text-center text-[11px] leading-relaxed text-gray-500">
        Meridian Commercial Bank is an independently developed banking software experience. All displayed profiles, accounts, balances, transfers, and transactions use simulated data; no real financial services or payments are provided.
      </footer>
    </div>
  );
};
