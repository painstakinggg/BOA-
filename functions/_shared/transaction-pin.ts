import { errorJson, first, run, type Env } from "./d1";
import { verifyPassword } from "./crypto";

interface PinRow { pin_hash: string; failed_attempts: number; locked_until: string | null; }

export async function verifyTransactionPin(
  env: Env,
  userId: number,
  pin: unknown,
): Promise<Response | null> {
  if (typeof pin !== "string" || !/^\\d{6}$/.test(pin)) {
    return errorJson("Enter your 6-digit Transaction PIN to continue.", 400);
  }
  const row = await first<PinRow>(
    env.DB,
    "SELECT pin_hash, failed_attempts, locked_until FROM transaction_pin_security WHERE user_id=?",
    [userId],
  );
  if (!row) return errorJson("Set up your Transaction PIN in Profile & Settings before continuing.", 403);
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return errorJson("Transaction PIN verification is temporarily locked. Try again later or reset your PIN in Security Settings.", 429);
  }
  const valid = await verifyPassword(pin, row.pin_hash);
  if (!valid) {
    const attempts = row.locked_until && new Date(row.locked_until).getTime() <= Date.now()
      ? 1 : Number(row.failed_attempts || 0) + 1;
    const lockedUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
    await run(env.DB,
      "UPDATE transaction_pin_security SET failed_attempts=?, locked_until=?, updated_at=? WHERE user_id=?",
      [attempts, lockedUntil, new Date().toISOString(), userId]);
    return errorJson(lockedUntil
      ? "Too many incorrect PIN attempts. Verification is locked for 15 minutes."
      : "The Transaction PIN you entered is incorrect.", 401);
  }
  await run(env.DB,
    "UPDATE transaction_pin_security SET failed_attempts=0, locked_until=NULL, updated_at=? WHERE user_id=?",
    [new Date().toISOString(), userId]);
  return null;
}
