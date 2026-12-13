import { all, type Env } from "../_shared/d1";
import { requireSession, roleError } from "../_shared/auth";

interface Context { request: Request; env: Env; }
interface AccountStatementRow {
  id: number;
  user_id: number;
  nickname: string;
  masked_number: string;
  current_balance: number;
  total_credits: number;
  total_debits: number;
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  const now = new Date();
  const statementDate = now.toISOString().slice(0, 10);
  const monthKey = statementDate.slice(0, 7);
  const periodLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(now);

  // Build each current statement from live account balances and this month's posted ledger activity.
  const rows = await all<AccountStatementRow>(
    env.DB,
    `SELECT
       a.id,
       a.user_id,
       a.nickname,
       a.masked_number,
       a.current_balance,
       COALESCE(SUM(CASE WHEN t.direction = 'credit' THEN t.amount ELSE 0 END), 0) AS total_credits,
       COALESCE(SUM(CASE WHEN t.direction = 'debit' THEN t.amount ELSE 0 END), 0) AS total_debits
     FROM accounts a
     LEFT JOIN transactions t
       ON t.account_id = a.id
       AND t.user_id = a.user_id
       AND substr(t.occurred_at, 1, 7) = ?
     WHERE a.user_id = ?
     GROUP BY a.id, a.user_id, a.nickname, a.masked_number, a.current_balance
     ORDER BY a.id ASC`,
    [monthKey, session.user.id],
  );

  const statements = rows.map((row) => {
    const closingBalance = Number(row.current_balance);
    const totalCredits = Number(row.total_credits);
    const totalDebits = Number(row.total_debits);
    const openingBalance = Math.round((closingBalance - totalCredits + totalDebits) * 100) / 100;

    return {
      id: row.id,
      userId: row.user_id,
      accountId: row.id,
      accountNickname: row.nickname,
      maskedNumber: row.masked_number,
      periodLabel,
      statementDate,
      openingBalance,
      closingBalance,
      totalCredits,
      totalDebits,
    };
  });

  return Response.json({ statements }, { headers: { "Cache-Control": "no-store" } });
}
