export interface KVNamespacePutOptions {
  expiration?: number;
  expirationTtl?: number;
  metadata?: unknown;
}

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  get<T = unknown>(key: string, type: 'json'): Promise<T | null>;
  put(key: string, value: string, options?: KVNamespacePutOptions): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  RESEND_API_KEY: string;
  RESEND_FROM_EMAIL?: string;
  OTP_SECRET: string;
  AUTH_KV: KVNamespace;
  APP_NAME?: string;
}

export interface EventContext<EnvType = Env, ParamsType = Record<string, string>, DataType = Record<string, unknown>> {
  request: Request;
  env: EnvType;
  params: ParamsType;
  data: DataType;
  waitUntil(promise: Promise<unknown>): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
}

export type PagesFunction<EnvType = Env, ParamsType = Record<string, string>, DataType = Record<string, unknown>> = (
  context: EventContext<EnvType, ParamsType, DataType>
) => Response | Promise<Response>;
