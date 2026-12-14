import { all, json, type Env } from "../_shared/d1";
import { requireSession, roleError } from "../_shared/auth";

interface Context { request: Request; env: Env; }
interface TransactionRow {
  recipient_name: string; account_masked_number: string;
  id: number; account_id: number; account_nickname?: string; user_id: number;
  tx_type: string; category: string; merchant_or_title: string; description: string;
  amount: number; direction: string; status?: string | null; balance_after: number;
  reference_code: string; is_simulated: number; occurred_at: string;
}
function formatTransaction(row: TransactionRow) {
  return {
    id: row.id, accountId: row.account_id,
    accountNickname: row.account_nickname || undefined, userId: row.user_id,
    recipientName: row.recipient_name, accountMaskedNumber: row.account_masked_number,
    txType: row.tx_type, category: row.category, merchantOrTitle: row.merchant_or_title,
    description: row.description, amount: Number(row.amount), direction: row.direction,
    ...(row.status == null ? {} : { status: row.status }),
    balanceAfter: Number(row.balance_after),
    referenceCode: row.reference_code, isSimulated: Boolean(row.is_simulated),
    occurredAt: row.occurred_at,
  };
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  const url = new URL(request.url);
  const accountId = url.searchParams.get("accountId");
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();
  const dateFrom = (url.searchParams.get("dateFrom") || "").trim();
  const dateTo = (url.searchParams.get("dateTo") || "").trim();

  let sql = `SELECT t.*, a.nickname AS account_nickname, a.masked_number AS account_masked_number, u.full_name AS recipient_name
    FROM transactions t JOIN accounts a ON t.account_id = a.id JOIN users u ON u.id = t.user_id
    WHERE t.user_id = ?`;
  const values: unknown[] = [session.user.id];

  if (accountId) {
    const parsed = Number(accountId);
    if (Number.isFinite(parsed) && parsed > 0) {
      sql += " AND t.account_id = ?";
      values.push(parsed);
    }
  }
  if (dateFrom) { sql += " AND substr(t.occurred_at, 1, 10) >= ?"; values.push(dateFrom); }
  if (dateTo) { sql += " AND substr(t.occurred_at, 1, 10) <= ?"; values.push(dateTo); }
  if (search) {
    sql += " AND (LOWER(t.merchant_or_title) LIKE ? OR LOWER(t.category) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(t.reference_code) LIKE ?)";
    const like = `%${search}%`;
    values.push(like, like, like, like);
  }
  sql += " ORDER BY t.occurred_at DESC, t.id DESC LIMIT 200";

  const rows = await all<TransactionRow>(env.DB, sql, values);
  return json({ transactions: rows.map(formatTransaction) });
}
