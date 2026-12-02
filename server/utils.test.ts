// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  LoginLockoutTracker,
  TTLCache,
  createSlug,
  escapeHtmlAttr,
  escapeLike,
  isSafeImageUrl,
  isValidPhone,
  normalizePhone,
  parsePagination,
  parseProductFilters,
  validatePassword,
} from './utils';

describe('Backend slug, sanitization, and validation utilities', () => {
  it('creates accent-free URL slugs', () => {
    expect(createSlug('Cafetería La Habana Vieja!')).toBe('cafeteria-la-habana-vieja');
    expect(createSlug('  Moda   Las Tunas  ')).toBe('moda-las-tunas');
  });

  it('escapes SQL LIKE wildcards safely', () => {
    expect(escapeLike('100%_off\\deal')).toBe('100\\%\\_off\\\\deal');
  });

  it('validates Cuban and US phone numbers', () => {
    expect(isValidPhone(normalizePhone('59150911'))).toBe(true);
    expect(isValidPhone(normalizePhone('8063168743'))).toBe(true);
    expect(isValidPhone(normalizePhone('12345'))).toBe(false);
  });

  it('enforces minimum password strength', () => {
    expect(validatePassword('short')).not.toBeNull();
    expect(validatePassword('SeguroCuba2026!')).toBeNull();
  });

  it('strictly validates safe image URLs and rejects XSS/data URIs', () => {
    expect(isSafeImageUrl('https://res.cloudinary.com/demo/image.jpg')).toBe(true);
    expect(isSafeImageUrl('/src/assets/images/product_1.jpg')).toBe(true);
    expect(isSafeImageUrl('/hero-habana.jpg')).toBe(true);
    expect(isSafeImageUrl('data:image/png;base64,AAA')).toBe(false);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('//evil.com/x.png')).toBe(false);
  });

  it('parses pagination bounds safely', () => {
    expect(parsePagination({})).toEqual({ limit: 24, offset: 0 });
    expect(parsePagination({ limit: '500', offset: '-10' })).toEqual({ limit: 100, offset: 0 });
    expect(parsePagination({ limit: '15', offset: '30' })).toEqual({ limit: 15, offset: 30 });
  });

  it('validates product price range filters', () => {
    const valid = parseProductFilters({ minCup: '1000', maxCup: '5000', category: 'Alimentos' });
    expect('filters' in valid && valid.filters.minCup).toBe(1000);

    const invalidRange = parseProductFilters({ minCup: '5000', maxCup: '1000' });
    expect('error' in invalidRange).toBe(true);

    const negative = parseProductFilters({ minUsd: '-5' });
    expect('error' in negative).toBe(true);
  });

  it('escapes HTML attributes for Open Graph injection', () => {
    expect(escapeHtmlAttr('Tienda "El Sol" <script>')).toBe(
      'Tienda &quot;El Sol&quot; &lt;script&gt;',
    );
  });
});

describe('Bounded TTLCache and LoginLockoutTracker', () => {
  it('caches values, evicts oldest past maxEntries, and invalidates by prefix', () => {
    const cache = new TTLCache<string>(2);
    cache.set('public:a', '1', 5000);
    cache.set('public:b', '2', 5000);
    cache.set('other:c', '3', 5000); // evicts public:a
    expect(cache.get('public:a')).toBeUndefined();
    expect(cache.get('public:b')).toBe('2');
    cache.invalidatePrefix('public:');
    expect(cache.get('public:b')).toBeUndefined();
    expect(cache.get('other:c')).toBe('3');
  });

  it('locks accounts after threshold failures and clears on success', () => {
    const tracker = new LoginLockoutTracker(3, 60_000, 100);
    expect(tracker.isLocked('user1')).toBe(false);
    expect(tracker.recordFailure('user1')).toBe(false);
    expect(tracker.recordFailure('user1')).toBe(false);
    expect(tracker.recordFailure('user1')).toBe(true);
    expect(tracker.isLocked('user1')).toBe(true);
    tracker.clear('user1');
    expect(tracker.isLocked('user1')).toBe(false);
  });
});
