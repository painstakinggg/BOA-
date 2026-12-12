interface SecurityContext { request: Request; next: () => Promise<Response>; }
export async function onRequest({ request, next }: SecurityContext): Promise<Response> {
  let response: Response;
  try {
    response = await next();
  } catch (error) {
    const invalidJson = error instanceof Error && error.message === "Invalid JSON request body.";
    response = Response.json(
      { error: invalidJson ? "Invalid JSON request body." : "Internal server error." },
      { status: invalidJson ? 400 : 500 },
    );
  }
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self'",
      "script-src-attr 'none'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://generativelanguage.googleapis.com https://*.googleapis.com",
      "upgrade-insecure-requests",
    ].join("; "),
  );
  if (new URL(request.url).pathname.startsWith("/api/")) {
    headers.set("Cache-Control", "no-store, max-age=0");
    headers.set("Pragma", "no-cache");
    headers.set("Expires", "0");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
