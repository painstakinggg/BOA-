import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api.ts';
import type { BankAccount, TransactionRecord, UserProfile } from './types/banking.ts';
import { AuthView } from './components/AuthView.tsx';
import { BankingShell } from './components/BankingShell.tsx';
import { MenuDrawer, type CustomerRoute } from './components/MenuDrawer.tsx';
import { AccountsPage } from './components/AccountsPage.tsx';
import { AccountDetailsPage } from './components/AccountDetailsPage.tsx';
import { OpenAccountPage } from './components/OpenAccountPage.tsx';
import { TransferPage } from './components/TransferPage.tsx';
import { BillPayPage } from './components/BillPayPage.tsx';
import { DepositChecksPage } from './components/DepositChecksPage.tsx';
import { DashboardPage } from './components/DashboardPage.tsx';
import { ProductsPage } from './components/ProductsPage.tsx';
import { CartPage } from './components/CartPage.tsx';
import { NotificationsPage } from './components/NotificationsPage.tsx';
import { RewardsPage } from './components/RewardsPage.tsx';
import { TransactionsPage } from './components/TransactionsPage.tsx';
import { ProfileSettingsPage } from './components/ProfileSettingsPage.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';

const CUSTOMER_ROUTES: CustomerRoute[] = [
  'accounts', 'account-details', 'open-account', 'dashboard', 'products',
  'transfers', 'recipients', 'bill-pay', 'deposit-checks', 'transactions',
  'statements', 'rewards', 'profile', 'settings', 'help', 'notifications', 'cart',
];

function readRouteFromUrl(): { route: CustomerRoute; accountId: number | null } {
  // Support both the existing hash URLs (/#/rewards) and direct paths (/rewards).
  // This keeps a customer on the same page when the browser reloads a deep link.
  const hashPath = window.location.hash.replace(/^#\/?/, '');
  const pathname = window.location.pathname.replace(/^\/+|\/+$/g, '');
  const routePath = hashPath || pathname;
  const segments = routePath.split('/').filter(Boolean);
  const candidate = segments[0] as CustomerRoute | undefined;
  if (candidate === 'account-details') {
    const accountId = Number(segments[1]);
    return { route: 'account-details', accountId: Number.isInteger(accountId) && accountId > 0 ? accountId : null };
  }
  return { route: candidate && CUSTOMER_ROUTES.includes(candidate) ? candidate : 'accounts', accountId: null };
}

function routeHash(route: CustomerRoute, accountId: number | null = null): string {
  return route === 'account-details' && accountId !== null
    ? `#/account-details/${accountId}`
    : `#/${route}`;
}

export default function App() {
  const initialRoute = readRouteFromUrl();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => Boolean(getAuthToken()));
  const [route, setRoute] = useState<CustomerRoute>(initialRoute.route);
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(initialRoute.accountId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(false);

  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<TransactionRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [cartCount, setCartCount] = useState(0);

  const refreshCustomerState = useCallback(async () => {
    try {
      const [accRes, txRes, notifRes, cartRes] = await Promise.all([
        apiFetch<{ accounts: BankAccount[] }>('/accounts'),
        apiFetch<{ transactions: TransactionRecord[] }>('/transactions'),
        apiFetch<{ notifications: { isRead: boolean }[] }>('/notifications'),
        apiFetch<{ items: { quantity: number }[] }>('/cart'),
      ]);
      setAccounts(accRes.accounts);
      setRecentTransactions(txRes.transactions);
      setUnreadNotifications(notifRes.notifications.filter((n) => !n.isRead).length);
      setCartCount(cartRes.items.reduce((sum, i) => sum + i.quantity, 0));
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    const restoreRouteFromUrl = () => {
      const next = readRouteFromUrl();
      setRoute(next.route);
      setSelectedAccountId(next.accountId);
      setIsMenuOpen(false);
    };
    window.addEventListener('hashchange', restoreRouteFromUrl);
    return () => window.removeEventListener('hashchange', restoreRouteFromUrl);
  }, []);

  useEffect(() => {
    if (!getAuthToken()) return;
    let active = true;
    apiFetch<{ user: UserProfile }>('/auth/me')
      .then((res) => { if (active) setUser(res.user); })
      .catch(() => { if (active) setAuthToken(null); })
      .finally(() => { if (active) setIsRestoringSession(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (user && user.role === 'customer') {
      refreshCustomerState();
    }
  }, [user, refreshCustomerState]);

  const handleAuthenticated = (authedUser: UserProfile) => {
    setUser(authedUser);
    setRoute('accounts');
    setSelectedAccountId(null);
    window.location.hash = routeHash('accounts');
    setIsMenuOpen(false);
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore if already expired
    }
    setAuthToken(null);
    setUser(null);
    setRoute('accounts');
    setSelectedAccountId(null);
    window.location.hash = '';
    setAccounts([]);
    setRecentTransactions([]);
    setUnreadNotifications(0);
    setCartCount(0);
    setIsMenuOpen(false);
  };

  const showPageLoader = () => {
    setIsPageLoading(true);
    window.setTimeout(() => setIsPageLoading(false), 260);
  };

  const handleNavigate = (nextRoute: CustomerRoute) => {
    if (nextRoute !== route) showPageLoader();
    setRoute(nextRoute);
    if (nextRoute !== 'account-details') setSelectedAccountId(null);
    window.location.hash = routeHash(nextRoute, nextRoute === 'account-details' ? selectedAccountId : null);
    setIsMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewAccount = (accountId: number) => {
    showPageLoader();
    setSelectedAccountId(accountId);
    setRoute('account-details');
    window.location.hash = routeHash('account-details', accountId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isRestoringSession) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] text-sm text-gray-600">Restoring your session…</div>;
  }

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  if (user.role === 'admin') {
    return <AdminDashboard adminUser={user} onSignOut={handleSignOut} />;
  }

  return (
    <>
      {isPageLoading && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#F4F5F7]/80 backdrop-blur-[2px]" role="status" aria-label="Loading page">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#D8DCE3] border-t-[#9E1B32]" />
        </div>
      )}
      <BankingShell
        user={user}
        currentRoute={route}
        onNavigate={handleNavigate}
        onOpenMenu={() => setIsMenuOpen(true)}
        onSignOut={handleSignOut}
        unreadNotifications={unreadNotifications}
        cartCount={cartCount}
        isMenuOpen={isMenuOpen}
      >
        {route === 'accounts' && (
          <AccountsPage
            user={user}
            accounts={accounts}
            recentTransactions={recentTransactions}
            onViewAccount={handleViewAccount}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'account-details' && selectedAccountId !== null && (
          <AccountDetailsPage
            accountId={selectedAccountId}
            onBack={() => handleNavigate('accounts')}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'open-account' && (
          <OpenAccountPage
            onBack={() => handleNavigate('accounts')}
            onAccountCreated={() => {
              refreshCustomerState();
              handleNavigate('accounts');
            }}
          />
        )}

        {(route === 'transfers' || route === 'recipients') && (
          <TransferPage
            accounts={accounts}
            initialTab={route === 'recipients' ? 'recipients' : 'internal'}
            onBalancesUpdated={refreshCustomerState}
          />
        )}

        {route === 'bill-pay' && (
          <BillPayPage accounts={accounts} onBalancesUpdated={refreshCustomerState} />
        )}

        {route === 'deposit-checks' && (
          <DepositChecksPage accounts={accounts} onBalancesUpdated={refreshCustomerState} />
        )}

        {route === 'dashboard' && (
          <DashboardPage onViewAccount={handleViewAccount} onNavigate={handleNavigate} />
        )}

        {route === 'products' && (
          <ProductsPage
            onCartUpdated={refreshCustomerState}
            onOpenCart={() => handleNavigate('cart')}
          />
        )}

        {route === 'cart' && (
          <CartPage
            onContinueShopping={() => handleNavigate('products')}
            onCartUpdated={refreshCustomerState}
          />
        )}

        {route === 'notifications' && (
          <NotificationsPage onNotificationsUpdated={refreshCustomerState} />
        )}

        {route === 'rewards' && (
          <RewardsPage accounts={accounts} onBalancesUpdated={refreshCustomerState} />
        )}

        {route === 'transactions' && <TransactionsPage accounts={accounts} />}

        {(route === 'profile' || route === 'settings' || route === 'statements' || route === 'help') && (
          <ProfileSettingsPage
            user={user}
            initialSection={route}
            onUserUpdated={(updated) => setUser(updated)}
          />
        )}
      </BankingShell>

      <MenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        currentRoute={route}
        onNavigate={handleNavigate}
        onSignOut={handleSignOut}
        user={user}
      />
    </>
  );
}
