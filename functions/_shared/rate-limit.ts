import { first, type Env } from "./d1";
import { sha256Hex } from "./crypto";

interface RateLimitRow {
  attempt_count: number;
  window_started_at: number;
}

export interface RateLimitOptions {
  action: string;
  limit: number;
  windowSeconds: number;
}

export async function enforceAuthRateLimit(
  request: Request,
  env: Env,
  options: RateLimitOptions,
): Promise<Response | null> {
  const address = request.headers.get("CF-Connecting-IP") || "unknown";
  const addressHash = await sha256Hex(address);
  const bucketKey = await sha256Hex(`auth:${options.action}:${addressHash}`);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % options.windowSeconds);

  const row = await first<RateLimitRow>(
    env.DB,
    `INSERT INTO auth_rate_limits (bucket_key, window_started_at, attempt_count)
     VALUES (?, ?, 1)
     ON CONFLICT(bucket_key) DO UPDATE SET
       attempt_count = CASE
         WHEN auth_rate_limits.window_started_at = excluded.window_started_at
           THEN auth_rate_limits.attempt_count + 1
         ELSE 1
       END,
       window_started_at = excluded.window_started_at
     RETURNING attempt_count, window_started_at`,
    [bucketKey, windowStart],
  );

  if (!row || row.attempt_count <= options.limit) return null;

  const retryAfter = Math.max(1, windowStart + options.windowSeconds - now);
  return Response.json(
    { error: "Too many attempts. Please wait before trying again." },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfter),
      },
    },
  );
}
