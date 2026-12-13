const AUTH_TOKEN_KEY = 'boa.auth-token';

function readStoredAuthToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(AUTH_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

let authToken: string | null = readStoredAuthToken();

export function setAuthToken(token: string | null): void {
  authToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
      else window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Keep the in-memory session working if browser storage is unavailable.
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) headers.set('Content-Type', 'application/json');
  if (authToken) headers.set('Authorization', 'Bearer ' + authToken);
  const res = await fetch('/api' + path, { ...options, headers });
  const text = await res.text();
  let data: any = null;
  if (text) {
    try { data = JSON.parse(text); }
    catch { data = { error: text }; }
  }
  if (!res.ok) throw new ApiError(data?.error || ('Request failed (' + res.status + ')'), res.status);
  return data as T;
}
