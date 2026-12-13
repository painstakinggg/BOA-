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

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(() => Boolean(getAuthToken()));
  const [route, setRoute] = useState<CustomerRoute>('accounts');
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
    setAccounts([]);
    setRecentTransactions([]);
    setUnreadNotifications(0);
    setCartCount(0);
    setIsMenuOpen(false);
  };

  const handleNavigate = (nextRoute: CustomerRoute) => {
    setRoute(nextRoute);
    setIsMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewAccount = (accountId: number) => {
    setSelectedAccountId(accountId);
    setRoute('account-details');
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
