import { all, errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { requireSession, roleError } from "../../_shared/auth";
interface Context { request: Request; env: Env; }
interface BillerRow {
  id: number; user_id: number; name: string; category: string; account_number_masked: string;
  default_amount: number; auto_pay_enabled: number; due_day: number; created_at: string;
}
function formatBiller(row: BillerRow) {
  return { id: row.id, userId: row.user_id, name: row.name, category: row.category,
    accountNumberMasked: row.account_number_masked, defaultAmount: Number(row.default_amount),
    autoPayEnabled: Boolean(row.auto_pay_enabled), dueDay: Number(row.due_day), createdAt: row.created_at };
}
export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const rows = await all<BillerRow>(env.DB, "SELECT * FROM billers WHERE user_id = ? ORDER BY name ASC", [session.user.id]);
  return json({ billers: rows.map(formatBiller) });
}
export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const body = await readJson<{name?:unknown;category?:unknown;accountNumber?:unknown;defaultAmount?:unknown;dueDay?:unknown;autoPayEnabled?:unknown}>(request);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "Utilities";
  const accountEnding = typeof body.accountNumber === "string" ? body.accountNumber.trim().slice(-4) : "";
  const defaultAmount = Number(body.defaultAmount ?? 0);
  const dueDay = Math.min(28, Math.max(1, Number(body.dueDay ?? 15) || 15));
  const autoPayEnabled = Boolean(body.autoPayEnabled);
  if (name.length < 2 || name.length > 60) return errorJson("Biller name must be between 2 and 60 characters.", 400);
  if (!Number.isFinite(defaultAmount) || defaultAmount < 0) return errorJson("Default amount must be 0 or greater.", 400);
  const masked = `•••• ${accountEnding || String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000))}`;
  const now = new Date().toISOString();
  const inserted = await run(env.DB, `INSERT INTO billers
    (user_id,name,category,account_number_masked,default_amount,auto_pay_enabled,due_day,created_at)
    VALUES (?,?,?,?,?,?,?,?)`,
    [session.user.id,name,category || "Utilities",masked,Math.round(defaultAmount*100)/100,autoPayEnabled?1:0,dueDay,now]);
  const created = await first<BillerRow>(env.DB,"SELECT * FROM billers WHERE id = ? AND user_id = ?",[Number(inserted.meta?.last_row_id),session.user.id]);
  if (!created) return errorJson("Biller could not be created.",500);
  return json({ biller: formatBiller(created) },201);
}
