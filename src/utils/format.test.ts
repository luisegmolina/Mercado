import { describe, expect, it } from 'vitest';
import {
  cartOrderMessage,
  cleanName,
  formatPhone,
  formatPrice,
  isFeatured,
  isSafeImageUrl,
  normalizePhone,
  normalizeProduct,
  optimizeCloudinaryUrl,
  orderMessage,
  parseProductImages,
  plural,
  priceLabel,
  waLink,
} from './format';
import type { Product } from '../types';

const sampleProduct: Product = {
  id: 'p1',
  store_id: 's1',
  name: 'Café Cubano 500g',
  description: 'Tueste oscuro',
  price_cup: 4500,
  price_usd: 11.5,
  category: 'Alimentos',
  stock: 10,
  images: [],
  featured_until: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  store_name: 'Finca La Habana',
  store_slug: 'finca-la-habana',
  store_whatsapp: '5359150911',
  province_name: 'La Habana',
};

describe('Phone normalization and WhatsApp links', () => {
  it('normalizes 8-digit Cuban phones to 53 prefix', () => {
    expect(normalizePhone('59150911')).toBe('5359150911');
    expect(normalizePhone('5359150911')).toBe('5359150911');
    expect(normalizePhone('591 509 11')).toBe('5359150911');
  });

  it('normalizes 10-digit US phones to 1 prefix', () => {
    expect(normalizePhone('8063168743')).toBe('18063168743');
    expect(normalizePhone('18063168743')).toBe('18063168743');
    expect(normalizePhone('(806) 316-8743')).toBe('18063168743');
  });

  it('returns empty string for invalid or empty inputs', () => {
    expect(normalizePhone('')).toBe('');
    expect(normalizePhone(null)).toBe('');
    expect(normalizePhone('abc')).toBe('');
  });

  it('formats Cuban and US phone numbers cleanly', () => {
    expect(formatPhone('59150911')).toBe('+53 5915 0911');
    expect(formatPhone('18063168743')).toBe('+1 (806) 316-8743');
    expect(formatPhone('')).toBe('');
  });

  it('builds encoded wa.me URLs', () => {
    expect(waLink('59150911')).toBe('https://wa.me/5359150911');
    expect(waLink('59150911', 'Hola, me interesa')).toBe(
      'https://wa.me/5359150911?text=Hola%2C%20me%20interesa',
    );
  });
});

describe('Pricing, pluralization, and WhatsApp order builders', () => {
  it('formats integer and decimal prices in CUP and USD', () => {
    expect(formatPrice(1100, 'CUP')).toMatch(/^1\.?100 CUP$/);
    expect(formatPrice(5, 'USD')).toBe('5 USD');
    expect(formatPrice(5.5, 'USD')).toBe('5,50 USD');
    expect(formatPrice(0, 'CUP')).toBe('');
    expect(formatPrice(-10, 'CUP')).toBe('');
    expect(formatPrice('abc', 'CUP')).toBe('');
  });

  it('combines CUP and USD in priceLabel', () => {
    expect(priceLabel({ price_cup: 4500, price_usd: 11.5 })).toContain('CUP');
    expect(priceLabel({ price_cup: 4500, price_usd: 11.5 })).toContain('11,50 USD');
    expect(priceLabel({ price_cup: null, price_usd: null })).toBe('Consultar precio');
  });

  it('generates clean single-item and multi-item WhatsApp messages', () => {
    const single = orderMessage({
      name: 'Café Cubano',
      prices: '4500 CUP',
      storeName: 'Finca La Habana',
      province: 'La Habana',
    });
    expect(single).toContain('Finca La Habana');
    expect(single).toContain('Café Cubano (4500 CUP)');

    const multi = cartOrderMessage('Finca La Habana', [{ product: sampleProduct, quantity: 2 }]);
    expect(multi).toContain('2× Café Cubano 500g');
    expect(multi).toContain('Total estimado:');
    expect(multi).toContain('23 USD');
  });

  it('handles pluralization, cleanName, and featured window checks', () => {
    expect(plural(1, 'tienda', 'tiendas')).toBe('1 tienda');
    expect(plural(0, 'tienda', 'tiendas')).toBe('0 tiendas');
    expect(cleanName('  La Habana  ')).toBe('La Habana');
    expect(cleanName(null)).toBe('');
    expect(isFeatured({ featured_until: new Date(Date.now() + 60_000).toISOString() })).toBe(true);
    expect(isFeatured({ featured_until: new Date(Date.now() - 60_000).toISOString() })).toBe(false);
    expect(isFeatured({ featured_until: null })).toBe(false);
  });
});

describe('Image URL safety and Cloudinary optimization', () => {
  it('injects f_auto,q_auto,w_<width>,c_limit into Cloudinary URLs', () => {
    const raw = 'https://res.cloudinary.com/fzeuvndq/image/upload/v17000/mercado-cuba/cafe.jpg';
    const opt = optimizeCloudinaryUrl(raw, 480);
    expect(opt).toBe(
      'https://res.cloudinary.com/fzeuvndq/image/upload/f_auto,q_auto,w_480,c_limit/v17000/mercado-cuba/cafe.jpg',
    );
    // Idempotent if already optimized
    expect(optimizeCloudinaryUrl(opt, 480)).toBe(opt);
  });

  it('blocks javascript: and data: image URLs while allowing safe https and local paths', () => {
    expect(isSafeImageUrl('https://res.cloudinary.com/demo/image/upload/sample.jpg')).toBe(true);
    expect(isSafeImageUrl('/src/assets/images/product_cuban_coffee_1796175699105.jpg')).toBe(true);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('data:image/svg+xml,<svg/>')).toBe(false);
    expect(isSafeImageUrl('http://insecure.example.com/a.jpg')).toBe(false);
  });

  it('normalizes legacy product image formats (undefined, JSON array string, single URL, object array)', () => {
    expect(parseProductImages(null)).toEqual([]);
    expect(parseProductImages({ image: 'https://res.cloudinary.com/demo/a.jpg' })).toEqual([
      'https://res.cloudinary.com/demo/a.jpg',
    ]);
    expect(
      parseProductImages({
        images: '["https://res.cloudinary.com/demo/a.jpg", "javascript:alert(1)"]' as unknown as string[],
      }),
    ).toEqual(['https://res.cloudinary.com/demo/a.jpg']);

    const norm = normalizeProduct({
      id: 'legacy-1',
      name: '  Arroz Criollo  ',
      price_cup: '900' as unknown as number,
    });
    expect(norm.name).toBe('Arroz Criollo');
    expect(norm.price_cup).toBe(900);
    expect(norm.images).toEqual([]);
  });
});
