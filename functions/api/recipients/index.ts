import { all, errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";

interface Context { request: Request; env: Env; }
interface RecipientRow {
  id: number; user_id: number; name: string; email: string; phone: string;
  bank_name: string; account_ending: string; is_zelle_enrolled: number; created_at: string;
}
function formatRecipient(row: RecipientRow) {
  return {
    id: row.id, userId: row.user_id, name: row.name, email: row.email,
    phone: row.phone, bankName: row.bank_name, accountEnding: row.account_ending,
    isZelleEnrolled: Boolean(row.is_zelle_enrolled), createdAt: row.created_at,
  };
}
export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const rows = await all<RecipientRow>(
    env.DB, "SELECT * FROM recipients WHERE user_id = ? ORDER BY name ASC", [session.user.id],
  );
  return json({ recipients: rows.map(formatRecipient) });
}
export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;

  const body = await readJson<{ name?: unknown; email?: unknown; phone?: unknown; bankName?: unknown }>(request);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const bankName = typeof body.bankName === "string" ? body.bankName.trim() : "External Demo Bank";
  if (name.length < 2 || name.length > 60) {
    return errorJson("Recipient name must be between 2 and 60 characters.", 400);
  }
  if (!email && !phone) {
    return errorJson("Please provide a recipient email or mobile number.", 400);
  }

  const now = new Date().toISOString();
  const ending = `•••• ${1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)}`;
  const inserted = await run(
    env.DB,
    `INSERT INTO recipients
      (user_id, name, email, phone, bank_name, account_ending, is_zelle_enrolled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [session.user.id, name, email || "not-provided@demo", phone || "(555) 000-0000", bankName || "External Demo Bank", ending, now],
  );
  const id = Number(inserted.meta?.last_row_id);
  const created = await first<RecipientRow>(
    env.DB, "SELECT * FROM recipients WHERE id = ? AND user_id = ?", [id, session.user.id],
  );
  if (!created) return errorJson("Recipient could not be created.", 500);
  return json({ recipient: formatRecipient(created) }, 201);
}
