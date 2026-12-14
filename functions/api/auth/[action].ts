import { errorJson, first, json, readJson, run, type Env } from "../../_shared/d1";
import { seedCustomerPortfolio } from "../../_shared/seed-customer";
import {
  createSession,
  formatUserRow,
  requireSession,
  writeAuditLog,
} from "../../_shared/auth";
import { enforceAuthRateLimit } from "../../_shared/rate-limit";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  sha256Hex,
  verifyPassword,
  verifyPlainPasscodeTimingSafe,
} from "../../_shared/crypto";
import { sendVerificationEmail } from "../../_shared/email";

interface UserRow {
  id: number;
  email: string;
  username: string;
  password_hash: string | null;
  role_name: "customer" | "admin";
  [key: string]: unknown;
}

interface LoginChallengeRow {
  challenge_hash: string;
  user_id: number;
  code_hash: string;
  attempts: number;
  resend_available_at: string;
  expires_at: string;
}

interface ActionContext {
  request: Request;
  env: Env;
  params: { action: string };
}

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function generateSixDigitOtp(): string {
  const maxUnbiased = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(buf[0] % 1_000_000).padStart(6, "0");
    }
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

async function findUserByIdentifier(env: Env, identifier: string, role: "customer" | "admin") {
  return first<UserRow>(
    env.DB,
    `SELECT u.*, r.name AS role_name
     FROM users u JOIN roles r ON u.role_id = r.id
     WHERE (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.username)) = ?) AND r.name = ?`,
    [identifier, identifier, role],
  );
}

export async function onRequest(context: ActionContext): Promise<Response> {
  const { request, env, params } = context;
  const action = params.action;

  const rateLimitPolicies: Record<string, { limit: number; windowSeconds: number }> = {
    login: { limit: 8, windowSeconds: 15 * 60 },
    "verify-login-otp": { limit: 10, windowSeconds: 15 * 60 },
    "resend-login-otp": { limit: 5, windowSeconds: 15 * 60 },
    "admin-login": { limit: 5, windowSeconds: 15 * 60 },
    register: { limit: 5, windowSeconds: 60 * 60 },
    "request-reset": { limit: 3, windowSeconds: 60 * 60 },
    "reset-password": { limit: 6, windowSeconds: 15 * 60 },
    "demo-customer": { limit: 10, windowSeconds: 60 * 60 },
  };
  const policy = rateLimitPolicies[action];
  if (policy && request.method === "POST") {
    const limited = await enforceAuthRateLimit(request, env, {
      action,
      ...policy,
    });
    if (limited) return limited;
  }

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
    // This sample-session shortcut is strictly limited to the named Cloudflare Pages Preview branch.
    // CF_PAGES_BRANCH is injected by Pages and cannot be supplied by the request.
    if (env.CF_PAGES_BRANCH !== "meridian-account-page") {
      return errorJson("This sample account is available only in the authorized Preview environment.", 404);
    }
    // Use a dedicated Preview customer identity; never reuse or sign in as an unrelated seeded user.
    let row = await findUserByIdentifier(env, "preview.customer@meridiancommercial.demo", "customer");
    if (!row) {
      const role = await first<{ id: number }>(env.DB, "SELECT id FROM roles WHERE name = 'customer'");
      if (!role) return errorJson("Customer role is not configured in this Preview database.", 500);
      const now = new Date().toISOString();
      const created = await first<{ id: number }>(
        env.DB,
        `INSERT INTO users (
          email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
          password_hash, role_id, membership_tier, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
        RETURNING id`,
        [
          "preview.customer@meridiancommercial.demo", "preview.customer", "Jordan Mercer", "Jordan",
          "(555) 234-8910", "450 Market Street, Suite 1200", "San Francisco", "CA", "94105",
          role.id, "Preferred Rewards Member", now, now,
        ],
      );
      if (!created) return errorJson("Preview customer profile could not be created.", 500);
      try {
        await seedCustomerPortfolio(env, Number(created.id));
      } catch {
        await run(env.DB, "DELETE FROM users WHERE id = ?", [created.id]);
        return errorJson("Preview customer account setup failed. Please try again.", 500);
      }
      row = await first<UserRow>(
        env.DB,
        `SELECT u.*, r.name AS role_name
         FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
        [created.id],
      );
      if (!row) return errorJson("Preview customer profile could not be loaded after setup.", 500);
    }

    // Keep the dedicated simulated Preview portfolio aligned with the requested sample scenario.
    // This runs only after the strict meridian-account-page branch guard above.
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE accounts SET available_balance = 1500000, current_balance = 1500000 WHERE user_id = ? AND account_type = 'Checking'",
      ).bind(row.id),
      env.DB.prepare(
        "UPDATE accounts SET available_balance = 0, current_balance = 0 WHERE user_id = ? AND account_type IN ('Savings', 'Credit Card')",
      ).bind(row.id),
    ]);

    const token = await createSession(env, row.id, "customer");
    await writeAuditLog(
      env, row.id, row.email, "customer", "DEMO_CUSTOMER_LOGIN",
      "user", String(row.id), "Signed into simulated customer session",
    );
    return json({ token, user: formatUserRow(row) });
  }

  if (action === "login" && request.method === "POST") {
    let body: { email?: unknown; password?: unknown };
    try { body = await readJson<{ email?: unknown; password?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }

    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!identifier || !password) {
      return errorJson("Please enter both email/username and password.", 400);
    }

    const row = await findUserByIdentifier(env, identifier, "customer");
    if (!row) return errorJson("Invalid customer credentials.", 401);
    if (!row.password_hash) {
      return errorJson(
        'This customer profile does not have a password set yet. Use "Forgot / Set Password" to create one.',
        400,
      );
    }
    if (row.password_hash.includes(":")) {
      return errorJson(
        "This account uses an older password format that cannot be checked on the new hosting platform. Use \"Forgot / Set Password\" to create a new password, then sign in again.",
        409,
      );
    }
    if (!(await verifyPassword(password, row.password_hash))) {
      return errorJson("Incorrect password.", 401);
    }

    if (!env.BREVO_API_KEY?.trim()) {
      return errorJson("Brevo email verification is not configured on this environment.", 503);
    }

    const code = generateSixDigitOtp();
    const challengeToken = generateSessionToken();
    const challengeHash = await sha256Hex(challengeToken);
    const codeHash = await sha256Hex(`${challengeToken}:${code}`);
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const resendAvailableAt = new Date(now + OTP_RESEND_COOLDOWN_MS).toISOString();
    const expiresAt = new Date(now + OTP_TTL_MS).toISOString();

    await env.DB.batch([
      env.DB.prepare("DELETE FROM login_challenges WHERE user_id = ?").bind(row.id),
      env.DB.prepare(
        `INSERT INTO login_challenges
          (challenge_hash, user_id, code_hash, attempts, resend_available_at, expires_at, created_at)
         VALUES (?, ?, ?, 0, ?, ?, ?)`,
      ).bind(challengeHash, row.id, codeHash, resendAvailableAt, expiresAt, createdAt),
    ]);

    try {
      await sendVerificationEmail(env, {
        to: row.email,
        code,
        expiresInMinutes: 10,
      });
    } catch (err) {
      await run(env.DB, "DELETE FROM login_challenges WHERE challenge_hash = ?", [challengeHash]);
      const message = err instanceof Error ? err.message : "Failed to send verification code.";
      return errorJson(message, 502);
    }

    return json({
      requiresOtp: true,
      challengeToken,
      maskedEmail: maskEmail(row.email),
      expiresInSeconds: 600,
      cooldownSeconds: 60,
    });
  }

  if (action === "verify-login-otp" && request.method === "POST") {
    let body: { challengeToken?: unknown; code?: unknown };
    try { body = await readJson<{ challengeToken?: unknown; code?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }

    const challengeToken = typeof body.challengeToken === "string" ? body.challengeToken.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (!challengeToken || !/^\d{6}$/.test(code)) {
      return errorJson("Please enter the 6-digit verification code.", 400);
    }

    const challengeHash = await sha256Hex(challengeToken);
    const challenge = await first<LoginChallengeRow>(
      env.DB,
      "SELECT * FROM login_challenges WHERE challenge_hash = ?",
      [challengeHash],
    );

    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) {
        await run(env.DB, "DELETE FROM login_challenges WHERE challenge_hash = ?", [challengeHash]);
      }
      return errorJson("Verification code has expired. Please sign in again.", 400);
    }

    const candidateHash = await sha256Hex(`${challengeToken}:${code}`);
    const valid = await verifyPlainPasscodeTimingSafe(candidateHash, challenge.code_hash);

    if (!valid) {
      const nextAttempts = Number(challenge.attempts) + 1;
      if (nextAttempts >= MAX_OTP_ATTEMPTS) {
        await run(env.DB, "DELETE FROM login_challenges WHERE challenge_hash = ?", [challengeHash]);
        return errorJson("Too many incorrect verification attempts. Please sign in again.", 429);
      }

      await run(
        env.DB,
        "UPDATE login_challenges SET attempts = ? WHERE challenge_hash = ?",
        [nextAttempts, challengeHash],
      );
      return json(
        {
          error: "Incorrect verification code.",
          attemptsRemaining: MAX_OTP_ATTEMPTS - nextAttempts,
        },
        401,
      );
    }

    const consumed = await run(
      env.DB,
      "DELETE FROM login_challenges WHERE challenge_hash = ? AND code_hash = ?",
      [challengeHash, challenge.code_hash],
    );
    if (Number(consumed.meta?.changes ?? 0) !== 1) {
      return errorJson("Verification code has already been used. Please sign in again.", 400);
    }

    const row = await first<UserRow>(
      env.DB,
      `SELECT u.*, r.name AS role_name
       FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`,
      [challenge.user_id],
    );
    if (!row) return errorJson("Customer profile could not be loaded.", 404);

    const token = await createSession(env, row.id, "customer");
    await writeAuditLog(
      env, row.id, row.email, "customer", "CUSTOMER_LOGIN",
      "user", String(row.id), "Customer signed in with password and email verification code",
    );
    return json({ token, user: formatUserRow(row) });
  }

  if (action === "resend-login-otp" && request.method === "POST") {
    if (!env.BREVO_API_KEY?.trim()) {
      return errorJson("Brevo email verification is not configured on this environment.", 503);
    }

    let body: { challengeToken?: unknown };
    try { body = await readJson<{ challengeToken?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }

    const challengeToken = typeof body.challengeToken === "string" ? body.challengeToken.trim() : "";
    if (!challengeToken) {
      return errorJson("Pending sign-in session is missing. Please sign in again.", 400);
    }

    const challengeHash = await sha256Hex(challengeToken);
    const challenge = await first<LoginChallengeRow>(
      env.DB,
      "SELECT * FROM login_challenges WHERE challenge_hash = ?",
      [challengeHash],
    );

    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      if (challenge) {
        await run(env.DB, "DELETE FROM login_challenges WHERE challenge_hash = ?", [challengeHash]);
      }
      return errorJson("Verification session has expired. Please sign in again.", 400);
    }

    const cooldownRemainingMs = new Date(challenge.resend_available_at).getTime() - Date.now();
    if (cooldownRemainingMs > 0) {
      const retryAfterSeconds = Math.ceil(cooldownRemainingMs / 1000);
      return json(
        {
          error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
          retryAfterSeconds,
        },
        429,
        { "Retry-After": String(retryAfterSeconds) },
      );
    }

    const user = await first<{ id: number; email: string }>(
      env.DB,
      "SELECT id, email FROM users WHERE id = ?",
      [challenge.user_id],
    );
    if (!user) return errorJson("Customer profile could not be found.", 404);

    const code = generateSixDigitOtp();
    const codeHash = await sha256Hex(`${challengeToken}:${code}`);
    const now = Date.now();
    const resendAvailableAt = new Date(now + OTP_RESEND_COOLDOWN_MS).toISOString();
    const expiresAt = new Date(now + OTP_TTL_MS).toISOString();

    await run(
      env.DB,
      `UPDATE login_challenges
       SET code_hash = ?, attempts = 0, resend_available_at = ?, expires_at = ?
       WHERE challenge_hash = ?`,
      [codeHash, resendAvailableAt, expiresAt, challengeHash],
    );

    try {
      await sendVerificationEmail(env, {
        to: user.email,
        code,
        expiresInMinutes: 10,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to resend verification code.";
      return errorJson(message, 502);
    }

    return json({ ok: true, cooldownSeconds: 60, expiresInSeconds: 600 });
  }

  if (action === "register" && request.method === "POST") {
    let body: { fullName?: unknown; email?: unknown; password?: unknown };
    try { body = await readJson<{ fullName?: unknown; email?: unknown; password?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }

    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (fullName.length < 2 || fullName.length > 80) {
      return errorJson("Full name must be between 2 and 80 characters.", 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorJson("Please provide a valid email address.", 400);
    }
    if (password.length < 8) {
      return errorJson("Password must be at least 8 characters.", 400);
    }

    const existing = await first<{ id: number }>(
      env.DB, "SELECT id FROM users WHERE LOWER(email) = ?", [email],
    );
    if (existing) {
      return errorJson("An account with that email address already exists.", 409);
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
    let body: { email?: unknown; password?: unknown };
    try { body = await readJson<{ email?: unknown; password?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }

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
    let body: { email?: unknown };
    try { body = await readJson<{ email?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }
    const identifier = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!identifier) return errorJson("Please enter your email address or username.", 400);

    const user = await first<{ id: number; email: string }>(
      env.DB,
      `SELECT u.id, u.email FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.username)) = ?) AND r.name = 'customer'`,
      [identifier, identifier],
    );
    if (!user) {
      return errorJson("No customer account matches that email address or username.", 404);
    }

    // Generate a cryptographically random six-digit code for the simulated inbox flow.
    const bytes = crypto.getRandomValues(new Uint32Array(1));
    const code = String(100000 + (bytes[0] % 900000));
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60 * 1000);
    const codeHash = await sha256Hex(code);
    await run(
      env.DB,
      `INSERT INTO password_resets (user_id, code, expires_at, used, created_at)
       VALUES (?, ?, ?, 0, ?)`,
      [user.id, codeHash, expires.toISOString(), now.toISOString()],
    );
    return json({
      message: "Simulated password reset code generated.",
      demoInboxCode: code,
      email: user.email,
    });
  }

  if (action === "reset-password" && request.method === "POST") {
    let body: { email?: unknown; code?: unknown; newPassword?: unknown };
    try { body = await readJson<{ email?: unknown; code?: unknown; newPassword?: unknown }>(request); }
    catch { return errorJson("Invalid JSON request body.", 400); }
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
       WHERE (LOWER(TRIM(u.email)) = ? OR LOWER(TRIM(u.username)) = ?) AND r.name = 'customer'`,
      [identifier, identifier],
    );
    if (!user) return errorJson("Customer profile not found.", 404);

    const reset = await first<{ id: number; expires_at: string }>(
      env.DB,
      `SELECT id, expires_at FROM password_resets
       WHERE user_id = ? AND code = ? AND used = 0
       ORDER BY id DESC LIMIT 1`,
      [user.id, await sha256Hex(code)],
    );
    if (!reset || new Date(reset.expires_at).getTime() < Date.now()) {
      return errorJson("Invalid or expired reset code.", 400);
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
      env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    ]);
    const changed = Number(results[0]?.meta?.changes ?? 0);
    if (changed !== 1) return errorJson("Invalid or expired reset code.", 400);

    await writeAuditLog(
      env, user.id, user.email, "customer", "PASSWORD_RESET",
      "user", String(user.id), "Demonstration password updated via reset flow",
    );
    return json({
      message: "Password updated. You can now sign in with your email address and new password.",
    });
  }

  if (action === "admin-claim" && request.method === "POST") {
    // Never allow an unauthenticated visitor to claim the seeded administrator.
    // The administrator credential must be provisioned out-of-band as a Pages secret.
    if (!env.ADMIN_DEMO_PASSCODE?.trim()) {
      return errorJson("Administrator setup is disabled until ADMIN_DEMO_PASSCODE is configured as a server-side environment secret.", 503);
    }
    return errorJson("Administrator passcode is already configured via environment secrets. Sign in instead.", 403);
  }

  return errorJson("Not found.", 404);
}
