import { all, batch, errorJson, first, json, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
import { verifyTransactionPin } from "../../_shared/transaction-pin";

interface Context { request: Request; env: Env; }
interface PaymentRow {
  id: number; user_id: number; biller_id: number; biller_name: string;
  account_id: number; account_name?: string; amount: number; scheduled_date: string;
  memo: string; status: string; reference_code: string; created_at: string;
}
interface BillerRow { id: number; name: string; category: string; account_number_masked: string; }
interface AccountRow {
  id: number; nickname: string; account_type: string; status: string;
  available_balance: number; current_balance: number;
}

function formatPayment(payment: PaymentRow) {
  return {
    id: payment.id, userId: payment.user_id, billerId: payment.biller_id,
    billerName: payment.biller_name, accountId: payment.account_id,
    accountName: payment.account_name, amount: Number(payment.amount),
    scheduledDate: payment.scheduled_date, memo: payment.memo, status: payment.status,
    referenceCode: payment.reference_code, createdAt: payment.created_at,
  };
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  const rows = await all<PaymentRow>(env.DB, `SELECT bp.*,a.nickname AS account_name
    FROM bill_payments bp JOIN accounts a ON bp.account_id=a.id
    WHERE bp.user_id=? ORDER BY bp.created_at DESC,bp.id DESC`, [session.user.id]);
  return json({ payments: rows.map(formatPayment) });
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  let body: { billerId?: unknown; accountId?: unknown; amount?: unknown; scheduledDate?: unknown; memo?: unknown; transactionPin?: unknown };
  try { body = await request.json() as typeof body; }
  catch { return errorJson("Invalid JSON request body.", 400); }

  const billerId = Number(body.billerId);
  const accountId = Number(body.accountId);
  const rawAmount = typeof body.amount === "number" ? body.amount : Number(body.amount);
  const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : null;
  const scheduledDate = typeof body.scheduledDate === "string" ? body.scheduledDate.trim() : "";
  const memo = typeof body.memo === "string" ? body.memo.trim().slice(0, 120) : "";

  if (!amount || amount > 100000) return errorJson("Please enter a valid payment amount greater than $0.00.", 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) return errorJson("Please select a valid payment date.", 400);

  const pinError = await verifyTransactionPin(env, session.user.id, body.transactionPin);
  if (pinError) return pinError;

  const biller = await first<BillerRow>(env.DB,
    "SELECT * FROM billers WHERE id=? AND user_id=?", [billerId, session.user.id]);
  if (!biller) return errorJson("Selected biller not found.", 400);

  const account = await first<AccountRow>(env.DB,
    "SELECT * FROM accounts WHERE id=? AND user_id=?", [accountId, session.user.id]);
  if (!account || account.status !== "Active") return errorJson("Selected payment account is unavailable.", 400);
  if (account.account_type === "Credit Card") return errorJson("Please choose a Checking or Savings account for Bill Pay.", 400);
  if (Number(account.available_balance) < amount) {
    return errorJson(`Insufficient funds in ${account.nickname} for this payment.`, 400);
  }

  const now = new Date().toISOString();
  const reference = generateRefCode("BP");
  const immediate = scheduledDate <= now.slice(0, 10);
  const status = immediate ? "Completed" : "Scheduled";
  const paymentValues = [session.user.id, biller.id, biller.name, account.id, amount, scheduledDate, memo, status, reference, now];

  let paymentId = 0;
  if (immediate) {
    const results = await batch(env.DB, [
      env.DB.prepare(`UPDATE accounts
        SET available_balance=ROUND(available_balance-?,2),
            current_balance=ROUND(current_balance-?,2)
        WHERE id=? AND user_id=? AND status='Active'
          AND account_type<>'Credit Card' AND available_balance>=?`)
        .bind(amount, amount, account.id, session.user.id, amount),
      env.DB.prepare(`INSERT INTO bill_payments
        (user_id,biller_id,biller_name,account_id,amount,scheduled_date,memo,status,reference_code,created_at)
        SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(...paymentValues),
      env.DB.prepare(`INSERT INTO transactions
        (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
        SELECT a.id,a.user_id,'Bill Payment',?,?,?,?,'debit','Completed',a.available_balance,?,1,?
        FROM accounts a WHERE a.id=? AND a.user_id=? AND changes()=1`)
        .bind(biller.category, biller.name,
          memo || `Simulated bill payment (${biller.account_number_masked})`,
          amount, reference, now, account.id, session.user.id),
      env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
        SELECT ?,'Payment','Simulated Bill Payment Completed',?,0,? WHERE changes()=1`)
        .bind(session.user.id,
          `${biller.name} payment of $${amount.toFixed(2)} from ${account.nickname} is completed (${reference}).`,
          now),
    ]);
    if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
      return errorJson("Insufficient funds for this payment.", 400);
    }
    paymentId = Number(results[1]?.meta?.last_row_id ?? 0);
  } else {
    const results = await batch(env.DB, [
      env.DB.prepare(`INSERT INTO bill_payments
        (user_id,biller_id,biller_name,account_id,amount,scheduled_date,memo,status,reference_code,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(...paymentValues),
      env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
        SELECT ?,'Payment','Simulated Bill Payment Scheduled',?,0,? WHERE changes()=1`)
        .bind(session.user.id,
          `${biller.name} payment of $${amount.toFixed(2)} from ${account.nickname} is scheduled (${reference}).`,
          now),
    ]);
    paymentId = Number(results[0]?.meta?.last_row_id ?? 0);
  }

  if (!paymentId) return errorJson("Unable to record the simulated bill payment.", 500);
  await writeAuditLog(env, session.user.id, session.user.email, "customer",
    "BILL_PAYMENT", "bill_payment", String(paymentId),
    `Simulated bill payment $${amount.toFixed(2)} to ${biller.name} (${status})`);

  return json({
    payment: {
      id: paymentId, billerName: biller.name, accountName: account.nickname,
      amount, scheduledDate, status, referenceCode: reference,
    },
  }, 201);
}
