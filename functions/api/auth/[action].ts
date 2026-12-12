import { errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { seedCustomerPortfolio } from "../../_shared/seed-customer";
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
    if (row.password_hash.includes(":")) {
      return errorJson(
        "This account uses an older demonstration password format that cannot be checked on the new hosting platform. Use \"Forgot / Set Demo Password\" to create a new password, then sign in again.",
        409,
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

  if (action === "register" && request.method === "POST") {
    const body = await readJson<{ fullName?: unknown; email?: unknown; password?: unknown }>(request);
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (fullName.length < 2 || fullName.length > 80) {
      return errorJson("Full name must be between 2 and 80 characters.", 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorJson("Please provide a valid demonstration email address.", 400);
    }
    if (password.length < 8) {
      return errorJson("Demonstration password must be at least 8 characters.", 400);
    }

    const existing = await first<{ id: number }>(
      env.DB, "SELECT id FROM users WHERE LOWER(email) = ?", [email],
    );
    if (existing) {
      return errorJson("An account with that demonstration email already exists.", 409);
    }

    const customerRole = await first<{ id: number }>(
      env.DB, "SELECT id FROM roles WHERE name = 'customer'",
    );
    if (!customerRole) return errorJson("Customer role is not configured.", 500);

    const localPart = email.split("@")[0].replace(/[^a-z0-9._-]/g, "") || "customer";
    let username = "";
    for (let attempt = 0; attempt < 8; attempt++) {
      const random = crypto.getRandomValues(new Uint32Array(1))[0] % 900 + 100;
      const candidate = `${localPart}.${random}`;
      const collision = await first<{ id: number }>(
        env.DB, "SELECT id FROM users WHERE username = ?", [candidate],
      );
      if (!collision) { username = candidate; break; }
    }
    if (!username) return errorJson("Could not create a unique customer username. Please try registering again.", 503);

    const firstName = fullName.split(/\s+/)[0] || "Customer";
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);
    const created = await first<{ id: number }>(
      env.DB,
      `INSERT INTO users (
        email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
        password_hash, role_id, membership_tier, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id`,
      [
        email, username, fullName, firstName, "(555) 010-2000", "100 Demo Boulevard",
        "Austin", "TX", "78701", passwordHash, customerRole.id,
        "Preferred Rewards Member", now, now,
      ],
    );
    if (!created) return errorJson("Customer profile could not be created.", 500);

    try {
      await seedCustomerPortfolio(env, Number(created.id));
    } catch {
      await run(env.DB, "DELETE FROM users WHERE id = ?", [created.id]);
      return errorJson("Customer portfolio setup failed. Please try registering again.", 500);
    }

    const row = await first<UserRow>(
      env.DB,
      `SELECT u.*, r.name AS role_name
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
      [created.id],
    );
    if (!row) {
      await run(env.DB, "DELETE FROM users WHERE id = ?", [created.id]);
      return errorJson("Customer profile could not be loaded after setup.", 500);
    }

    const token = await createSession(env, row.id, "customer");
    await writeAuditLog(
      env, row.id, row.email, "customer", "CUSTOMER_REGISTER",
      "user", String(row.id), "Created new demonstration customer profile",
    );
    return json({ token, user: formatUserRow(row) }, 201);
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


  if (action === "request-reset" && request.method === "POST") {
    const body = await readJson<{ email?: unknown }>(request);
    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!identifier) return errorJson("Please enter your demonstration email or username.", 400);

    const user = await first<{ id: number; email: string }>(
      env.DB,
      `SELECT u.id, u.email FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = 'customer'`,
      [identifier, identifier],
    );
    if (!user) {
      return errorJson("No demonstration customer profile matches that email or username.", 404);
    }

    // Generate a cryptographically random six-digit code for the simulated inbox flow.
    const bytes = crypto.getRandomValues(new Uint32Array(1));
    const code = String(100000 + (bytes[0] % 900000));
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60 * 1000);
    await run(
      env.DB,
      `INSERT INTO password_resets (user_id, code, expires_at, used, created_at)
       VALUES (?, ?, ?, 0, ?)`,
      [user.id, code, expires.toISOString(), now.toISOString()],
    );
    return json({
      message: "Simulated password reset code generated.",
      demoInboxCode: code,
      email: user.email,
    });
  }

  if (action === "reset-password" && request.method === "POST") {
    const body = await readJson<{ email?: unknown; code?: unknown; newPassword?: unknown }>(request);
    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (!identifier || /^\d{6}$/.test(code) === false || newPassword.length < 8) {
      return errorJson("Valid email, 6-digit code, and new password (min 8 chars) are required.", 400);
    }

    const user = await first<{ id: number; email: string }>(
      env.DB,
      `SELECT u.id, u.email FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = 'customer'`,
      [identifier, identifier],
    );
    if (!user) return errorJson("Customer profile not found.", 404);

    const reset = await first<{ id: number; expires_at: string }>(
      env.DB,
      `SELECT id, expires_at FROM password_resets
       WHERE user_id = ? AND code = ? AND used = 0
       ORDER BY id DESC LIMIT 1`,
      [user.id, code],
    );
    if (!reset || new Date(reset.expires_at).getTime() < Date.now()) {
      return errorJson("Invalid or expired simulated reset code.", 400);
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date().toISOString();
    // Both statements run in one D1 batch transaction. The password update checks
    // that this reset is still unused, preventing a code from being replayed.
    const results = await env.DB.batch([
      env.DB.prepare(
        `UPDATE users SET password_hash = ?, updated_at = ?
         WHERE id = ? AND EXISTS (
           SELECT 1 FROM password_resets
           WHERE id = ? AND user_id = ? AND used = 0 AND expires_at >= ?
         )`,
      ).bind(passwordHash, now, user.id, reset.id, user.id, now),
      env.DB.prepare(
        "UPDATE password_resets SET used = 1 WHERE id = ? AND user_id = ? AND used = 0",
      ).bind(reset.id, user.id),
    ]);
    const changed = Number(results[0]?.meta?.changes ?? 0);
    if (changed !== 1) return errorJson("Invalid or expired simulated reset code.", 400);

    await writeAuditLog(
      env, user.id, user.email, "customer", "PASSWORD_RESET",
      "user", String(user.id), "Demonstration password updated via reset flow",
    );
    return json({
      message: "Demonstration password updated. You can now sign in with your email and new password.",
    });
  }

  if (action === "admin-claim" && request.method === "POST") {
    if (env.ADMIN_DEMO_PASSCODE?.trim()) {
      return errorJson("Administrator passcode is already configured via environment secrets.", 403);
    }
    const existing = await first<{ value: string }>(
      env.DB,
      "SELECT value FROM system_settings WHERE key = 'admin_password_hash'",
    );
    if (existing) {
      return errorJson("Administrator account has already been claimed. Please sign in.", 403);
    }

    const body = await readJson<{ password?: unknown }>(request);
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8) {
      return errorJson("Administrator password must be at least 8 characters.", 400);
    }

    const admin = await first<UserRow>(
      env.DB,
      `SELECT u.*, r.name AS role_name FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE r.name = 'admin' LIMIT 1`,
    );
    if (!admin) return errorJson("Administrator profile missing.", 500);

    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();
    try {
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO system_settings (key, value) VALUES ('admin_password_hash', ?)",
        ).bind(passwordHash),
        env.DB.prepare(
          "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
        ).bind(passwordHash, now, admin.id),
      ]);
    } catch {
      return errorJson("Administrator account has already been claimed. Please sign in.", 403);
    }

    const token = await createSession(env, admin.id, "admin");
    await writeAuditLog(
      env, admin.id, admin.email, "admin", "ADMIN_CLAIM_SETUP",
      "user", String(admin.id), "Initial demonstration administrator password configured",
    );
    return json({ token, user: formatUserRow(admin) }, 201);
  }

  return errorJson("Not found.", 404);
}
