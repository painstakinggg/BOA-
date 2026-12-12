import { errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import {
  createSession,
  formatUserRow,
  requireSession,
  writeAuditLog,
} from "../../_shared/auth";
import {
  hashPassword,
  hashSessionToken,
  verifyPassword,
  verifyPlainPasscodeTimingSafe,
} from "../../_shared/crypto";

interface UserRow {
  id: number;
  email: string;
  username: string;
  password_hash: string | null;
  role_name: "customer" | "admin";
  [key: string]: unknown;
}

interface ActionContext {
  request: Request;
  env: Env;
  params: { action: string };
}

async function findUserByIdentifier(env: Env, identifier: string, role: "customer" | "admin") {
  return first<UserRow>(
    env.DB,
    `SELECT u.*, r.name AS role_name
     FROM users u JOIN roles r ON u.role_id = r.id
     WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = ?`,
    [identifier, identifier, role],
  );
}

export async function onRequest(context: ActionContext): Promise<Response> {
  const { request, env, params } = context;
  const action = params.action;

  if (action === "admin-status" && request.method === "GET") {
    const setting = await first<{ value: string }>(
      env.DB,
      "SELECT value FROM system_settings WHERE key = 'admin_password_hash'",
    );
    return json({
      configured: Boolean(env.ADMIN_DEMO_PASSCODE?.trim() || setting?.value),
      usesEnv: Boolean(env.ADMIN_DEMO_PASSCODE?.trim()),
    });
  }

  if (action === "demo-customer" && request.method === "POST") {
    const row = await findUserByIdentifier(env, "customer@meridiancrest.demo", "customer");
    if (!row) return errorJson("Demo customer profile is unavailable.", 500);

    const token = await createSession(env, row.id, "customer");
    await writeAuditLog(
      env, row.id, row.email, "customer", "DEMO_CUSTOMER_LOGIN",
      "user", String(row.id), "Signed into simulated customer session",
    );
    return json({ token, user: formatUserRow(row) });
  }

  if (action === "login" && request.method === "POST") {
    const body = await readJson<{ email?: unknown; password?: unknown }>(request);
    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!identifier || !password) {
      return errorJson("Please enter both email/username and password.", 400);
    }

    const row = await findUserByIdentifier(env, identifier, "customer");
    if (!row) return errorJson("Invalid demonstration customer credentials.", 401);
    if (!row.password_hash) {
      return errorJson(
        'This demonstration profile does not have a custom password yet. Use "Continue as Demo Customer" or set one via "Forgot / Set Demo Password".',
        400,
      );
    }
    if (!(await verifyPassword(password, row.password_hash))) {
      return errorJson("Incorrect password for this demonstration account.", 401);
    }

    const token = await createSession(env, row.id, "customer");
    await writeAuditLog(
      env, row.id, row.email, "customer", "CUSTOMER_LOGIN",
      "user", String(row.id), "Customer signed in with password",
    );
    return json({ token, user: formatUserRow(row) });
  }

  if (action === "admin-login" && request.method === "POST") {
    const body = await readJson<{ email?: unknown; password?: unknown }>(request);
    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!identifier || !password) {
      return errorJson("Administrator email/username and password are required.", 400);
    }

    const row = await findUserByIdentifier(env, identifier, "admin");
    if (!row) return errorJson("Invalid administrator credentials.", 401);

    let valid = false;
    const envPasscode = env.ADMIN_DEMO_PASSCODE?.trim();
    if (envPasscode) {
      valid = await verifyPlainPasscodeTimingSafe(password, envPasscode);
    } else {
      const setting = await first<{ value: string }>(
        env.DB,
        "SELECT value FROM system_settings WHERE key = 'admin_password_hash'",
      );
      if (setting?.value) valid = await verifyPassword(password, setting.value);
    }
    if (!valid) return errorJson("Invalid administrator credentials.", 401);

    const token = await createSession(env, row.id, "admin");
    await writeAuditLog(
      env, row.id, row.email, "admin", "ADMIN_LOGIN",
      "user", String(row.id), "Administrator signed in",
    );
    return json({ token, user: formatUserRow(row) });
  }

  if (action === "logout" && request.method === "POST") {
    const header = request.headers.get("Authorization");
    if (header?.startsWith("Bearer ")) {
      const token = header.slice("Bearer ".length).trim();
      if (token) {
        const tokenHash = await hashSessionToken(token);
        await run(env.DB, "DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
      }
    }
    return json({ message: "Signed out successfully." });
  }

  if (action === "me" && request.method === "GET") {
    const session = await requireSession(request, env);
    if (session.response) return session.response;
    const row = await first<UserRow>(
      env.DB,
      `SELECT u.*, r.name AS role_name
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE u.id = ?`,
      [session.user.id],
    );
    if (!row) return errorJson("Authenticated user profile is unavailable.", 404);
    return json({ user: formatUserRow(row) });
  }

  return errorJson("Not found.", 404);
}
