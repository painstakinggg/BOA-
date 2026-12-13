import { all, batch, errorJson, type Env } from "../../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../../_shared/auth";
import { generateRefCode } from "../../_shared/crypto";
import { verifyTransactionPin } from "../../_shared/transaction-pin";

interface Context { request: Request; env: Env; }
interface AccountRow {
  id: number;
  nickname: string;
  account_type: string;
  status: string;
  available_balance: number;
  current_balance: number;
  credit_limit: number | null;
}
interface RecipientRow { id: number; name: string; }
interface TransferRow {
  id: number; user_id: number; source_account_id: number; source_name: string;
  destination_account_id: number | null; destination_name: string | null;
  recipient_id: number | null; recipient_name: string | null; transfer_kind: string;
  amount: number; memo: string; status: string; reference_code: string; created_at: string;
}

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  const rows = await all<TransferRow>(env.DB, `SELECT tr.*,sa.nickname AS source_name,
    da.nickname AS destination_name,r.name AS recipient_name
    FROM transfers tr
    JOIN accounts sa ON tr.source_account_id=sa.id
    LEFT JOIN accounts da ON tr.destination_account_id=da.id
    LEFT JOIN recipients r ON tr.recipient_id=r.id
    WHERE tr.user_id=? ORDER BY tr.created_at DESC,tr.id DESC`, [session.user.id]);

  return Response.json({
    transfers: rows.map((transfer) => ({
      id: transfer.id,
      userId: transfer.user_id,
      sourceAccountId: transfer.source_account_id,
      sourceAccountName: transfer.source_name,
      destinationAccountId: transfer.destination_account_id,
      destinationAccountName: transfer.destination_name,
      recipientId: transfer.recipient_id,
      recipientName: transfer.recipient_name,
      transferKind: transfer.transfer_kind,
      amount: Number(transfer.amount),
      memo: transfer.memo,
      status: transfer.status,
      referenceCode: transfer.reference_code,
      createdAt: transfer.created_at,
    })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  let body: any;
  try { body = await request.json(); }
  catch { return errorJson("Invalid JSON request body.", 400); }

  const kind = body?.transferKind === "zelle" ? "zelle" : "internal";
  const sourceId = Number(body?.sourceAccountId);
  const destinationId = body?.destinationAccountId ? Number(body.destinationAccountId) : null;
  const recipientId = body?.recipientId ? Number(body.recipientId) : null;
  const rawAmount = typeof body?.amount === "number" ? body.amount : Number(body?.amount);
  const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount * 100) / 100 : null;
  const memo = typeof body?.memo === "string" ? body.memo.trim().slice(0, 140) : "";
  const transactionPin = body?.transactionPin;

  if (!amount || amount > 250000) return errorJson("Please enter a valid simulated transfer amount greater than $0.00.", 400);
  if (kind === "internal" && !destinationId) return errorJson("Please select a destination account.", 400);
  if (kind === "internal" && sourceId === destinationId) return errorJson("Source and destination accounts cannot be the same.", 400);
  if (kind === "zelle" && !recipientId) return errorJson("Please select a Zelle® demonstration recipient.", 400);

  const pinError = await verifyTransactionPin(env, session.user.id, transactionPin);
  if (pinError) return pinError;

  const source = await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?")
    .bind(sourceId, session.user.id).first<AccountRow>();
  if (!source) return errorJson("Source account not found.", 400);
  if (source.status !== "Active") return errorJson("Source account is not active.", 400);
  if (source.account_type === "Credit Card") return errorJson("Please choose a Checking or Savings account as the transfer source.", 400);
  if (Number(source.available_balance) < amount) return errorJson(`Insufficient available balance in ${source.nickname}.`, 400);

  let destination: AccountRow | null = null;
  let recipient: RecipientRow | null = null;
  if (kind === "internal") {
    destination = await env.DB.prepare("SELECT * FROM accounts WHERE id=? AND user_id=?")
      .bind(destinationId, session.user.id).first<AccountRow>();
    if (!destination) return errorJson("Destination account not found.", 400);
  } else {
    recipient = await env.DB.prepare("SELECT id,name FROM recipients WHERE id=? AND user_id=?")
      .bind(recipientId, session.user.id).first<RecipientRow>();
    if (!recipient) return errorJson("Recipient not found.", 400);
  }

  const now = new Date().toISOString();
  const reference = generateRefCode("TRF");
  const destinationName = destination?.nickname ?? recipient!.name;
  const statements = [
    env.DB.prepare(`UPDATE accounts
      SET available_balance=ROUND(available_balance-?,2),
          current_balance=ROUND(current_balance-?,2)
      WHERE id=? AND user_id=? AND status='Active'
        AND account_type<>'Credit Card' AND available_balance>=?`)
      .bind(amount, amount, source.id, session.user.id, amount),

    env.DB.prepare(`INSERT INTO transactions
      (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
      SELECT id,user_id,'Internal Transfer','Transfer',?,?,?,'debit','Completed',
        available_balance,?,1,?
      FROM accounts WHERE id=? AND user_id=? AND changes()=1`)
      .bind(`Transfer to ${destinationName}`, memo || "Simulated account transfer", amount,
        reference, now, source.id, session.user.id),
  ];

  if (destination) {
    if (destination.account_type === "Credit Card") {
      statements.push(env.DB.prepare(`UPDATE accounts
        SET current_balance=MAX(0,ROUND(current_balance-?,2)),
            available_balance=MIN(COALESCE(credit_limit,15000),
              ROUND(COALESCE(credit_limit,15000)-MAX(0,ROUND(current_balance-?,2)),2))
        WHERE id=? AND user_id=? AND changes()=1`)
        .bind(amount, amount, destination.id, session.user.id));
      statements.push(env.DB.prepare(`INSERT INTO transactions
        (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
        SELECT id,user_id,'Card Payment','Transfer',?,?,?,'credit','Completed',
          current_balance,?,1,?
        FROM accounts WHERE id=? AND user_id=? AND changes()=1`)
        .bind(`Transfer from ${source.nickname}`, memo || "Simulated internal account transfer",
          amount, reference, now, destination.id, session.user.id));
    } else {
      statements.push(env.DB.prepare(`UPDATE accounts
        SET available_balance=ROUND(available_balance+?,2),
            current_balance=ROUND(current_balance+?,2)
        WHERE id=? AND user_id=? AND changes()=1`)
        .bind(amount, amount, destination.id, session.user.id));
      statements.push(env.DB.prepare(`INSERT INTO transactions
        (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
        SELECT id,user_id,'Internal Transfer','Transfer',?,?,?,'credit','Completed',
          available_balance,?,1,?
        FROM accounts WHERE id=? AND user_id=? AND changes()=1`)
        .bind(`Transfer from ${source.nickname}`, memo || "Simulated internal account transfer",
          amount, reference, now, destination.id, session.user.id));
    }
  } else {
    statements.push(env.DB.prepare(`INSERT INTO transactions
      (account_id,user_id,tx_type,category,merchant_or_title,description,amount,direction,status,balance_after,reference_code,is_simulated,occurred_at)
      SELECT id,user_id,'Zelle® Transfer','Transfer',?,?,?,'debit','Completed',
        available_balance,?,1,?
      FROM accounts WHERE id=? AND user_id=? AND changes()=1`)
      .bind(`Zelle® to ${recipient!.name}`, memo || "Simulated Zelle® peer transfer",
        amount, reference, now, source.id, session.user.id));
  }

  statements.push(env.DB.prepare(`INSERT INTO transfers
    (user_id,source_account_id,destination_account_id,recipient_id,transfer_kind,amount,memo,status,reference_code,created_at)
    SELECT ?,?,?,?,?,?,?,'Completed (Simulated)',?,? WHERE changes()=1`)
    .bind(session.user.id, source.id, destinationId, recipientId, kind, amount, memo, reference, now));

  statements.push(env.DB.prepare(`INSERT INTO notifications(user_id,category,title,message,is_read,created_at)
    SELECT ?,'Transfer',?,?,0,? WHERE changes()=1`)
    .bind(session.user.id,
      kind === "zelle" ? "Simulated Zelle® Transfer Sent" : "Simulated Transfer Completed",
      `A simulated transfer of $${amount.toFixed(2)} from ${source.nickname} to ${destinationName} completed (${reference}).`,
      now));

  const results = await batch(env.DB, statements);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1) {
    return errorJson("Unable to complete simulated transfer. Please verify the source account balance and try again.", 400);
  }

  const transferResultIndex = statements.length - 2;
  const transferId = Number(results[transferResultIndex]?.meta?.last_row_id ?? 0);
  await writeAuditLog(env, session.user.id, session.user.email, "customer",
    kind === "zelle" ? "ZELLE_TRANSFER" : "INTERNAL_TRANSFER", "transfer", String(transferId),
    `Simulated $${amount.toFixed(2)} transfer from ${source.nickname} to ${destinationName}`);

  return Response.json({
    transfer: {
      id: transferId, referenceCode: reference, amount, sourceName: source.nickname,
      destinationName, transferKind: kind, createdAt: now,
    },
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
