function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'mercado-cuba.onrender.com' ||
      window.location.hostname === 'mercado-cuba.pages.dev')
  ) {
    return 'https://mercado-backend-o8vl.onrender.com/api';
  }
  return '/api';
}

export const API_BASE = resolveApiBase();

// Memory-only auth token (never persisted to localStorage/sessionStorage for XSS resilience)
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
const MAX_CACHE_SIZE = 120;

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (key.startsWith(prefix)) responseCache.delete(key);
  }
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface FetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  cacheTtlMs?: number;
  signal?: AbortSignal;
  skipAuth?: boolean;
}

export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const url = path.startsWith('http')
    ? path
    : `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const isGet = method === 'GET';
  const cacheTtl = opts.cacheTtlMs ?? 0;

  if (isGet && cacheTtl > 0) {
    const cached = responseCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = inflightRequests.get(url);
    if (existing && !opts.signal) {
      return existing as Promise<T>;
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!opts.skipAuth && authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const exec = async (): Promise<T> => {
    const res = await fetch(url, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });

    const text = await res.text();
    let parsed: unknown = null;
    let jsonParseFailed = false;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        jsonParseFailed = true;
        parsed = { error: text };
      }
    }

    if (!res.ok) {
      const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
      const msg =
        typeof errObj.error === 'string' && !errObj.error.trim().startsWith('<')
          ? errObj.error
          : `Error de red (${res.status})`;
      throw new ApiError(msg, res.status, errObj);
    }

    // Guard against static-site SPA HTML fallbacks returning 200 OK on /api/*
    if (jsonParseFailed) {
      throw new ApiError(
        'No se pudo conectar con la API de datos. Verifica la configuración del servidor.',
        502,
      );
    }

    if (isGet && cacheTtl > 0) {
      if (responseCache.size >= MAX_CACHE_SIZE) {
        const firstKey = responseCache.keys().next().value;
        if (firstKey !== undefined) responseCache.delete(firstKey);
      }
      responseCache.set(url, { data: parsed, expiresAt: Date.now() + cacheTtl });
    } else if (!isGet) {
      // Invalidate public GET cache after mutations so UI stays consistent
      clearApiCache();
    }

    return parsed as T;
  };

  if (isGet && cacheTtl > 0 && !opts.signal) {
    const promise = exec().finally(() => {
      inflightRequests.delete(url);
    });
    inflightRequests.set(url, promise);
    return promise;
  }

  return exec();
}
