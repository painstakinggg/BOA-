import { all, json, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";

interface Context { request: Request; env: Env; }
interface AccountRow {
  id: number; user_id: number; institution_name: string; account_type: string;
  nickname: string; masked_number: string; available_balance: number; current_balance: number;
  credit_limit: number | null; apy_or_apr: string; status: string; created_at: string;
}
interface TransactionRow {
  id: number; account_id: number; account_nickname?: string; user_id: number;
  tx_type: string; category: string; merchant_or_title: string; description: string;
  amount: number; direction: string; status: string; balance_after: number;
  reference_code: string; is_simulated: number; occurred_at: string;
}
interface NotificationRow {
  id: number; user_id: number; category: string; title: string; message: string;
  is_read: number; created_at: string;
}
const money = (value: number) => Math.round(value * 100) / 100;
function formatAccount(row: AccountRow) {
  return {
    id: row.id, userId: row.user_id, institutionName: row.institution_name,
    accountType: row.account_type, nickname: row.nickname, maskedNumber: row.masked_number,
    availableBalance: Number(row.available_balance), currentBalance: Number(row.current_balance),
    creditLimit: row.credit_limit !== null ? Number(row.credit_limit) : null,
    apyOrApr: row.apy_or_apr, status: row.status, createdAt: row.created_at,
  };
}
function formatTransaction(row: TransactionRow) {
  return {
    id: row.id, accountId: row.account_id, accountNickname: row.account_nickname || undefined,
    userId: row.user_id, txType: row.tx_type, category: row.category,
    merchantOrTitle: row.merchant_or_title, description: row.description,
    amount: Number(row.amount), direction: row.direction, status: row.status,
    balanceAfter: Number(row.balance_after), referenceCode: row.reference_code,
    isSimulated: Boolean(row.is_simulated), occurredAt: row.occurred_at,
  };
}
export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const userId = session.user.id;

  const [accounts, transactions, notifications] = await Promise.all([
    all<AccountRow>(env.DB, "SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC", [userId]),
    all<TransactionRow>(
      env.DB,
      `SELECT t.*, a.nickname AS account_nickname
       FROM transactions t JOIN accounts a ON t.account_id = a.id
       WHERE t.user_id = ? ORDER BY t.occurred_at DESC, t.id DESC`,
      [userId],
    ),
    all<NotificationRow>(
      env.DB,
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 6",
      [userId],
    ),
  ]);

  let totalAvailableCash = 0;
  let checkingTotal = 0;
  let savingsTotal = 0;
  let creditCardBalance = 0;
  let creditCardLimit = 0;
  for (const account of accounts) {
    if (account.account_type === "Checking") {
      checkingTotal += Number(account.available_balance);
      totalAvailableCash += Number(account.available_balance);
    } else if (account.account_type === "Savings") {
      savingsTotal += Number(account.available_balance);
      totalAvailableCash += Number(account.available_balance);
    } else if (account.account_type === "Credit Card") {
      creditCardBalance += Number(account.current_balance);
      creditCardLimit += Number(account.credit_limit || 0);
    }
  }

  let monthlySpending = 0;
  let monthlyIncome = 0;
  const categoryTotals: Record<string, number> = {};
  const monthlySeriesMap: Record<string, { month: string; income: number; spending: number }> = {};
  for (const tx of transactions) {
    const amount = Number(tx.amount);
    const monthKey = String(tx.occurred_at).slice(0, 7);
    monthlySeriesMap[monthKey] ??= { month: monthKey, income: 0, spending: 0 };
    if (tx.direction === "debit" && tx.category !== "Transfer") {
      monthlySpending += amount;
      categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + amount;
      monthlySeriesMap[monthKey].spending += amount;
    } else if (
      tx.direction === "credit" &&
      ["Income", "Interest", "Deposit"].includes(tx.category)
    ) {
      monthlyIncome += amount;
      monthlySeriesMap[monthKey].income += amount;
    }
  }

  const spendingCategories = Object.entries(categoryTotals)
    .map(([category, total]) => ({ category, total: money(total) }))
    .sort((a, b) => b.total - a.total);
  const activitySeries = Object.values(monthlySeriesMap)
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  return json({
    summary: {
      totalAvailableBalances: money(totalAvailableCash),
      checkingTotal: money(checkingTotal),
      savingsTotal: money(savingsTotal),
      creditCardBalance: money(creditCardBalance),
      creditCardLimit: money(creditCardLimit),
      monthlySpending: money(monthlySpending),
      monthlyIncome: money(monthlyIncome),
    },
    accounts: accounts.map(formatAccount),
    recentTransactions: transactions.slice(0, 8).map(formatTransaction),
    spendingCategories,
    activitySeries,
    notifications: notifications.map((notification) => ({
      id: notification.id, userId: notification.user_id,
      category: notification.category, title: notification.title,
      message: notification.message, isRead: Boolean(notification.is_read),
      createdAt: notification.created_at,
    })),
  });
}
