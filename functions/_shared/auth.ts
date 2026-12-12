import { first, run, type Env } from "./d1";
import {
  generateSessionToken,
  hashSessionToken,
} from "./crypto";

export type RoleName = "customer" | "admin";

export interface AuthUser {
  id: number;
  email: string;
  username: string;
  fullName: string;
  greetingName: string;
  role: RoleName;
}

interface SessionRow {
  token_hash: string;
  expires_at: string;
  id: number;
  email: string;
  username: string;
  full_name: string;
  greeting_name: string;
  role_name: RoleName;
}

export type SessionResult =
  | { user: AuthUser; tokenHash: string; response?: never }
  | { user?: never; tokenHash?: never; response: Response };

export async function createSession(
  env: Env,
  userId: number,
  roleName: RoleName,
): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = await hashSessionToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 12 * 60 * 60 * 1000);

  await run(
    env.DB,
    `INSERT INTO sessions (token_hash, user_id, role_name, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [tokenHash, userId, roleName, expires.toISOString(), now.toISOString()],
  );
  return token;
}

export async function requireSession(
  request: Request,
  env: Env,
): Promise<SessionResult> {
  const header = request.headers.get("Authorization");
  if (!header || !header.startsWith("Bearer ")) {
    return {
      response: new Response(
        JSON.stringify({ error: "Authentication required. Please sign in to continue." }),
        { status: 401, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
      ),
    };
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return {
      response: new Response(
        JSON.stringify({ error: "Invalid session token." }),
        { status: 401, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
      ),
    };
  }

  const tokenHash = await hashSessionToken(token);
  const row = await first<SessionRow>(
    env.DB,
    `SELECT s.token_hash, s.expires_at, u.id, u.email, u.username,
            u.full_name, u.greeting_name, r.name AS role_name
     FROM sessions s
     JOIN users u ON s.user_id = u.id
     JOIN roles r ON u.role_id = r.id
     WHERE s.token_hash = ?`,
    [tokenHash],
  );

  if (!row) {
    return {
      response: new Response(
        JSON.stringify({ error: "Your demonstration session has expired. Please sign in again." }),
        { status: 401, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
      ),
    };
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await run(env.DB, "DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
    return {
      response: new Response(
        JSON.stringify({ error: "Session expired. Please sign in again." }),
        { status: 401, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
      ),
    };
  }

  return {
    user: {
      id: row.id,
      email: row.email,
      username: row.username,
      fullName: row.full_name,
      greetingName: row.greeting_name,
      role: row.role_name,
    },
    tokenHash,
  };
}

export function roleError(user: AuthUser, required: RoleName): Response | null {
  if (user.role === required) return null;
  if (required === "customer") {
    return new Response(
      JSON.stringify({ error: "Customer session required for this action." }),
      { status: 403, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
    );
  }
  return new Response(
    JSON.stringify({ error: "Administrator privileges are required. Customer sessions cannot access admin routes." }),
    { status: 403, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

export async function writeAuditLog(
  env: Env,
  actorUserId: number | null,
  actorEmail: string,
  actorRole: RoleName,
  action: string,
  targetType: string,
  targetId: string,
  details: string,
): Promise<void> {
  await run(
    env.DB,
    `INSERT INTO audit_logs
      (actor_user_id, actor_email, actor_role, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [actorUserId, actorEmail, actorRole, action, targetType, targetId, details, new Date().toISOString()],
  );
}

export function formatUserRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    fullName: row.full_name,
    greetingName: row.greeting_name,
    phone: row.phone,
    addressLine: row.address_line,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    role: row.role_name as RoleName,
    membershipTier: row.membership_tier,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    paperlessStatements: Boolean(row.paperless_statements),
    loginAlerts: Boolean(row.login_alerts),
    notifyTransfers: Boolean(row.notify_transfers),
    notifyBillPay: Boolean(row.notify_bill_pay),
    notifyDeposits: Boolean(row.notify_deposits),
    notifySecurity: Boolean(row.notify_security),
    createdAt: row.created_at,
  };
}
