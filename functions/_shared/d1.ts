export interface D1Result<T = unknown> {
  success: boolean;
  results?: T[];
  meta?: Record<string, unknown>;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(columnName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}

export interface Env {
  DB: D1Database;
  ADMIN_DEMO_PASSCODE?: string;
  GEMINI_API_KEY?: string;
  APP_URL?: string;
  GMAIL_RELAY_URL?: string;
  GMAIL_RELAY_SECRET?: string;
  RESEND_API_KEY?: string;
}

export async function first<T>(
  db: D1Database,
  sql: string,
  values: unknown[] = [],
): Promise<T | null> {
  return db.prepare(sql).bind(...values).first<T>();
}

export async function all<T>(
  db: D1Database,
  sql: string,
  values: unknown[] = [],
): Promise<T[]> {
  const result = await db.prepare(sql).bind(...values).all<T>();
  if (!result.success) throw new Error("Database query failed.");
  return result.results ?? [];
}

export async function run(
  db: D1Database,
  sql: string,
  values: unknown[] = [],
): Promise<D1Result> {
  const result = await db.prepare(sql).bind(...values).run();
  if (!result.success) throw new Error("Database operation failed.");
  return result;
}

export async function batch(
  db: D1Database,
  statements: D1PreparedStatement[],
): Promise<D1Result[]> {
  return db.batch(statements);
}

export function json(
  data: unknown,
  status = 200,
  headers: HeadersInit = {},
): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Content-Type", "application/json; charset=utf-8");
  responseHeaders.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

export function errorJson(message: string, status: number): Response {
  return json({ error: message }, status);
}

export async function readJson<T = Record<string, unknown>>(
  request: Request,
): Promise<T> {
  try {
    return await request.json() as T;
  } catch {
    throw new Error("Invalid JSON request body.");
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
