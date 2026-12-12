import { all, errorJson, first, json, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";

interface Context {
  request: Request;
  env: Env;
  params: Record<string, string>;
}

interface AccountRow {
  id: number;
  user_id: number;
  institution_name: string;
  account_type: string;
  nickname: string;
  masked_number: string;
  available_balance: number;
  current_balance: number;
  credit_limit: number | null;
  apy_or_apr: string;
  status: string;
  created_at: string;
}

interface TransactionRow {
  id: number;
  account_id: number;
  account_nickname?: string;
  user_id: number;
  tx_type: string;
  category: string;
  merchant_or_title: string;
  description: string;
  amount: number;
  direction: string;
  status: string;
  balance_after: number;
  reference_code: string;
  is_simulated: number;
  occurred_at: string;
}

function formatAccount(row: AccountRow) {
  return {
    id: row.id,
    userId: row.user_id,
    institutionName: row.institution_name,
    accountType: row.account_type,
    nickname: row.nickname,
    maskedNumber: row.masked_number,
    availableBalance: Number(row.available_balance),
    currentBalance: Number(row.current_balance),
    creditLimit: row.credit_limit !== null ? Number(row.credit_limit) : null,
    apyOrApr: row.apy_or_apr,
    status: row.status,
    createdAt: row.created_at,
  };
}

function formatTransaction(row: TransactionRow) {
  return {
    id: row.id,
    accountId: row.account_id,
    accountNickname: row.account_nickname || undefined,
    userId: row.user_id,
    txType: row.tx_type,
    category: row.category,
    merchantOrTitle: row.merchant_or_title,
    description: row.description,
    amount: Number(row.amount),
    direction: row.direction,
    status: row.status,
    balanceAfter: Number(row.balance_after),
    referenceCode: row.reference_code,
    isSimulated: Boolean(row.is_simulated),
    occurredAt: row.occurred_at,
  };
}

export async function onRequestGet({ request, env, params }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  if (!params.id) {
    const accounts = await all<AccountRow>(
      env.DB,
      "SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC",
      [session.user.id],
    );
    return json({ accounts: accounts.map(formatAccount) });
  }

  const accountId = Number(params.id);
  if (!Number.isSafeInteger(accountId) || accountId <= 0) {
    return errorJson("Account not found.", 404);
  }
  const account = await first<AccountRow>(
    env.DB,
    "SELECT * FROM accounts WHERE id = ? AND user_id = ?",
    [accountId, session.user.id],
  );
  if (!account) return errorJson("Account not found.", 404);

  const transactions = await all<TransactionRow>(
    env.DB,
    `SELECT t.*, a.nickname AS account_nickname
     FROM transactions t
     JOIN accounts a ON t.account_id = a.id
     WHERE t.account_id = ? AND t.user_id = ?
     ORDER BY t.occurred_at DESC, t.id DESC`,
    [accountId, session.user.id],
  );

  return json({
    account: formatAccount(account),
    transactions: transactions.map(formatTransaction),
  });
}
