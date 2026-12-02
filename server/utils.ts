export const PRODUCT_CATEGORIES = [
  'Alimentos',
  'Bebidas',
  'Electrodomésticos',
  'Celulares',
  'Ropa y calzado',
  'Hogar',
  'Motos',
  'Belleza',
  'Salud',
  'Ferretería',
  'Juguetes',
  'Otros',
] as const;

export const FEATURED_DURATIONS = [3, 7, 30] as const;

export const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function createSlug(name: string): string {
  return String(name ?? '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function escapeLike(s: string): string {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

export function normalizePhone(raw: unknown): string {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('53') && d.length === 10) return d;
  if (d.length === 8) return '53' + d;
  if (d.startsWith('1') && d.length === 11) return d;
  if (d.length === 10) return '1' + d;
  return d;
}

export function stripCountryCode(normalized: string): string {
  if (normalized.startsWith('53') && normalized.length === 10) return normalized.slice(2);
  if (normalized.startsWith('1') && normalized.length === 11) return normalized.slice(1);
  return normalized;
}

export function isValidPhone(normalized: string): boolean {
  return (
    (normalized.startsWith('53') && normalized.length === 10) ||
    (normalized.startsWith('1') && normalized.length === 11)
  );
}

/**
 * Validates image URLs strictly:
 * - Allows safe HTTPS URLs (e.g. Cloudinary)
 * - Allows safe local app asset paths (/src/assets/images/..., /hero-...)
 * - Rejects javascript:, data:, vbscript:, file:, and protocol-relative //
 */
export function isSafeImageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return false;
  if (trimmed.startsWith('//')) return false;
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }
  return /^\/(src\/assets\/images\/|hero-|Logo\.png)[a-zA-Z0-9._/-]+$/.test(trimmed);
}

export function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string') return 'La contraseña es obligatoria.';
  if (password.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (password.length > 128) return 'La contraseña no puede superar los 128 caracteres.';
  return null;
}

export interface PaginationParams {
  limit: number;
  offset: number;
}

export function parsePagination(query: Record<string, unknown>): PaginationParams {
  let limit = parseInt(String(query.limit ?? '24'), 10);
  let offset = parseInt(String(query.offset ?? '0'), 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 24;
  if (limit > 100) limit = 100;
  if (!Number.isFinite(offset) || offset < 0) offset = 0;
  return { limit, offset };
}

export interface ProductFilters {
  q?: string;
  category?: string;
  municipalityId?: string;
  minCup?: number;
  maxCup?: number;
  minUsd?: number;
  maxUsd?: number;
  ids?: string[];
  onlyFeatured?: boolean;
}

export function parseProductFilters(
  query: Record<string, unknown>,
): { filters: ProductFilters } | { error: string } {
  const filters: ProductFilters = {};

  if (typeof query.q === 'string' && query.q.trim()) {
    filters.q = query.q.trim().slice(0, 120);
  }
  if (typeof query.category === 'string' && query.category.trim()) {
    filters.category = query.category.trim().slice(0, 60);
  }
  if (typeof query.municipality === 'string' && query.municipality.trim()) {
    filters.municipalityId = query.municipality.trim();
  }
  if (query.featured === 'true' || query.featured === '1') {
    filters.onlyFeatured = true;
  }

  for (const key of ['minCup', 'maxCup', 'minUsd', 'maxUsd'] as const) {
    const raw = query[key];
    if (raw !== undefined && raw !== null && raw !== '') {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        return { error: `El filtro ${key} debe ser un número mayor o igual a 0.` };
      }
      filters[key] = n;
    }
  }

  if (
    filters.minCup !== undefined &&
    filters.maxCup !== undefined &&
    filters.minCup > filters.maxCup
  ) {
    return { error: 'El precio mínimo en CUP no puede ser mayor que el máximo.' };
  }
  if (
    filters.minUsd !== undefined &&
    filters.maxUsd !== undefined &&
    filters.minUsd > filters.maxUsd
  ) {
    return { error: 'El precio mínimo en USD no puede ser mayor que el máximo.' };
  }

  if (typeof query.ids === 'string' && query.ids.trim()) {
    const ids = query.ids
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length > 100) {
      return { error: 'Máximo 100 productos por consulta.' };
    }
    filters.ids = ids;
  }

  return { filters };
}

/**
 * Bounded TTL cache for hot public API responses.
 * Prevents unbounded growth and supports instant prefix invalidation on mutations.
 */
export class TTLCache<T = unknown> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
      const firstKey = this.store.keys().next().value;
      if (firstKey !== undefined) this.store.delete(firstKey);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  invalidatePrefix(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
    }
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  size(): number {
    return this.store.size;
  }
}

/**
 * Bounded per-account brute-force lockout tracker with automatic pruning.
 */
export class LoginLockoutTracker {
  private readonly failures = new Map<
    string,
    { count: number; firstAt: number; blockedUntil: number }
  >();
  private readonly maxFails: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;

  constructor(maxFails = 5, windowMs = 15 * 60 * 1000, maxTrackedKeys = 5000) {
    this.maxFails = maxFails;
    this.windowMs = windowMs;
    this.maxTrackedKeys = maxTrackedKeys;
  }

  isLocked(key: string): boolean {
    const rec = this.failures.get(key);
    if (!rec) return false;
    if (rec.blockedUntil > Date.now()) return true;
    if (Date.now() - rec.firstAt > this.windowMs) {
      this.failures.delete(key);
    }
    return false;
  }

  recordFailure(key: string): boolean {
    const now = Date.now();
    this.pruneIfNeeded(now);
    const rec = this.failures.get(key);
    if (!rec || now - rec.firstAt > this.windowMs) {
      this.failures.set(key, { count: 1, firstAt: now, blockedUntil: 0 });
      return false;
    }
    rec.count += 1;
    if (rec.count >= this.maxFails) {
      rec.blockedUntil = now + this.windowMs;
      return true;
    }
    return false;
  }

  clear(key: string): void {
    this.failures.delete(key);
  }

  prune(now = Date.now()): void {
    for (const [k, rec] of this.failures) {
      if (now - rec.firstAt > this.windowMs && rec.blockedUntil <= now) {
        this.failures.delete(k);
      }
    }
  }

  private pruneIfNeeded(now: number): void {
    if (this.failures.size >= this.maxTrackedKeys) {
      this.prune(now);
      while (this.failures.size >= this.maxTrackedKeys) {
        const oldest = this.failures.keys().next().value;
        if (oldest === undefined) break;
        this.failures.delete(oldest);
      }
    }
  }
}

export function escapeHtmlAttr(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
