import { errorJson, first, json, run, type Env } from "../_shared/d1";
import { requireSession, roleError, writeAuditLog } from "../_shared/auth";
import { hashPassword, verifyPassword } from "../_shared/crypto";
import { enforceAuthRateLimit } from "../_shared/rate-limit";

interface Context { request: Request; env: Env; }

export async function onRequestGet({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const row = await first<{ user_id: number }>(
    env.DB, "SELECT user_id FROM transaction_pin_security WHERE user_id=?", [session.user.id],
  );
  return json({ configured: Boolean(row) });
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const session = await requireSession(request, env);
  if (session.response) return session.response;
  const forbidden = roleError(session.user, "customer");
  if (forbidden) return forbidden;
  const limited = await enforceAuthRateLimit(request, env, { action: "transaction-pin", limit: 5, windowSeconds: 15 * 60 });
  if (limited) return limited;

  let body: { currentPassword?: unknown; pin?: unknown; confirmPin?: unknown };
  try { body = await request.json() as typeof body; }
  catch { return errorJson("Invalid JSON request body.", 400); }

  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const pin = typeof body.pin === "string" ? body.pin : "";
  const confirmPin = typeof body.confirmPin === "string" ? body.confirmPin : "";
  if (!currentPassword) return errorJson("Enter your sign-in password to verify this change.", 400);
  if (!/^\d{6}$/.test(pin)) return errorJson("Your Transaction PIN must contain exactly 6 digits.", 400);
  if (pin !== confirmPin) return errorJson("The Transaction PIN entries do not match.", 400);

  const user = await first<{ password_hash: string | null }>(
    env.DB, "SELECT password_hash FROM users WHERE id=?", [session.user.id],
  );
  if (!user?.password_hash || !(await verifyPassword(currentPassword, user.password_hash))) {
    return errorJson("Your sign-in password could not be verified.", 401);
  }

  const pinHash = await hashPassword(pin);
  const now = new Date().toISOString();
  await run(env.DB, `INSERT INTO transaction_pin_security (user_id,pin_hash,failed_attempts,locked_until,updated_at)
    VALUES (?,?,0,NULL,?)
    ON CONFLICT(user_id) DO UPDATE SET pin_hash=excluded.pin_hash,
      failed_attempts=0,locked_until=NULL,updated_at=excluded.updated_at`,
    [session.user.id, pinHash, now]);
  await writeAuditLog(env, session.user.id, session.user.email, "customer",
    "TRANSACTION_PIN_UPDATED", "user", String(session.user.id), "Customer created or reset their Transaction PIN");
  return json({ configured: true, message: "Your Transaction PIN has been saved." });
}
