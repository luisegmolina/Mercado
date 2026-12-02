import type { CartItem, Product } from '../types';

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

export const HERO_IMAGES = [
  { src: '/hero-habana.jpg', label: 'La Habana' },
  { src: '/hero-malecon.jpg', label: 'El Malecón, La Habana' },
  { src: '/hero-trinidad.jpg', label: 'Trinidad, Sancti Spíritus' },
  { src: '/hero-varadero.jpg', label: 'Varadero, Matanzas' },
  { src: '/hero-vinales.jpg', label: 'Valle de Viñales, Pinar del Río' },
  { src: '/hero-capitolio.jpg', label: 'El Capitolio, La Habana' },
] as const;

export const CLOUDINARY_CLOUD_NAME =
  import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'fzeuvndq';
export const CLOUDINARY_UPLOAD_PRESET =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'mercado-cuba';

export function cleanName(v: unknown): string {
  return String(v ?? '').trim();
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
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

export function formatPhone(raw: unknown): string {
  const n = normalizePhone(raw);
  if (!n) return '';
  if (n.startsWith('53') && n.length === 10) {
    return `+53 ${n.slice(2, 6)} ${n.slice(6)}`;
  }
  if (n.startsWith('1') && n.length === 11) {
    return `+1 (${n.slice(1, 4)}) ${n.slice(4, 7)}-${n.slice(7)}`;
  }
  return `+${n}`;
}

export function waLink(raw: unknown, text?: string): string {
  const n = normalizePhone(raw);
  if (!n) return '#';
  const base = `https://wa.me/${n}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function formatPrice(value: unknown, code: 'CUP' | 'USD'): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '';
  const hasDecimals = Math.abs(n % 1) > 0.001;
  const formatted = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(n);
  return `${formatted} ${code}`;
}

export function priceLabel(p: Pick<Product, 'price_cup' | 'price_usd'>): string {
  const parts: string[] = [];
  const cup = formatPrice(p.price_cup, 'CUP');
  const usd = formatPrice(p.price_usd, 'USD');
  if (cup) parts.push(cup);
  if (usd) parts.push(usd);
  return parts.length > 0 ? parts.join(' · ') : 'Consultar precio';
}

export function isFeatured(p: Pick<Product, 'featured_until'>): boolean {
  if (!p.featured_until) return false;
  return new Date(p.featured_until).getTime() > Date.now();
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'ahora';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'hace un momento';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `hace ${plural(days, 'día', 'días')}`;
  const months = Math.floor(days / 30);
  return `hace ${plural(months, 'mes', 'meses')}`;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function orderMessage(opts: {
  name: string;
  prices: string;
  storeName?: string;
  province?: string;
  slug?: string;
}): string {
  const lines = [
    `Hola${opts.storeName ? ` ${opts.storeName}` : ''}, vi este producto en Mercado Cuba y me interesa:`,
    `• ${cleanName(opts.name)} (${opts.prices})`,
  ];
  if (opts.province) lines.push(`Ubicación: ${opts.province}`);
  lines.push('¿Está disponible para entrega o recogida?');
  return lines.join('\n');
}

export function cartOrderMessage(storeName: string, items: CartItem[]): string {
  let totalCup = 0;
  let totalUsd = 0;
  const lines = [`Hola ${storeName}, quiero hacer este pedido desde Mercado Cuba:`];

  for (const { product, quantity } of items) {
    lines.push(`• ${quantity}× ${cleanName(product.name)} (${priceLabel(product)})`);
    if (product.price_cup) totalCup += product.price_cup * quantity;
    if (product.price_usd) totalUsd += product.price_usd * quantity;
  }

  const totals: string[] = [];
  if (totalCup > 0) totals.push(formatPrice(totalCup, 'CUP'));
  if (totalUsd > 0) totals.push(formatPrice(totalUsd, 'USD'));
  if (totals.length > 0) {
    lines.push(`Total estimado: ${totals.join(' · ')}`);
  }
  lines.push('¿Podemos coordinar la entrega y el pago?');
  return lines.join('\n');
}

/**
 * Injects Cloudinary automatic format (WebP/AVIF), quality, and width resizing
 * for dramatically faster image loads on Cuban mobile networks.
 */
export function optimizeCloudinaryUrl(url: string, width = 640): string {
  if (!url || typeof url !== 'string') return '';
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }
  if (url.includes('/image/upload/f_auto')) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width},c_limit/`);
}

export function isSafeImageUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  return /^https:\/\//i.test(trimmed) || /^\/[a-zA-Z0-9._/-]+$/.test(trimmed);
}

/**
 * Safely extracts an array of image URLs from a product record regardless of
 * whether the backend returns `images: string[]`, a JSON-encoded string,
 * or legacy `image` / `image_url` fields.
 */
export function parseProductImages(
  product: Partial<Product> & { image?: unknown; image_url?: unknown } | null | undefined,
): string[] {
  if (!product) return [];
  const raw: unknown = product.images ?? product.image ?? product.image_url;
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item.trim() : typeof (item as { url?: unknown })?.url === 'string' ? String((item as { url: string }).url).trim() : ''))
      .filter((u) => isSafeImageUrl(u));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => String(item ?? '').trim())
            .filter((u) => isSafeImageUrl(u));
        }
      } catch {
        // fall through to single/comma string handling
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter((u) => isSafeImageUrl(u));
  }
  return [];
}

export function normalizeProduct(
  raw: Partial<Product> & { image?: unknown; image_url?: unknown },
): Product {
  return {
    id: String(raw.id ?? ''),
    store_id: String(raw.store_id ?? ''),
    name: cleanName(raw.name),
    description: String(raw.description ?? ''),
    price_cup:
      raw.price_cup === null || raw.price_cup === undefined || raw.price_cup === ('' as unknown)
        ? null
        : Number(raw.price_cup),
    price_usd:
      raw.price_usd === null || raw.price_usd === undefined || raw.price_usd === ('' as unknown)
        ? null
        : Number(raw.price_usd),
    category: String(raw.category ?? 'Otros'),
    stock:
      raw.stock === null || raw.stock === undefined || raw.stock === ('' as unknown)
        ? null
        : Number(raw.stock),
    images: parseProductImages(raw),
    featured_until: raw.featured_until ?? null,
    created_at: raw.created_at ?? '',
    updated_at: raw.updated_at ?? '',
    store_name: raw.store_name,
    store_slug: raw.store_slug,
    store_whatsapp: raw.store_whatsapp,
    store_verified: Boolean(raw.store_verified),
    province_id: raw.province_id,
    province_name: raw.province_name,
    municipality_id: raw.municipality_id ?? null,
    municipality_name: raw.municipality_name ?? null,
  };
}

export async function uploadToCloudinary(file: File): Promise<string> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('La imagen supera el máximo de 5 MB.');
  }
  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', 'mercado-cuba');

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: 'POST', body: formData },
  );
  if (!res.ok) {
    throw new Error('No se pudo subir la foto. Verifica tu conexión.');
  }
  const data = (await res.json()) as { secure_url?: string };
  if (!data.secure_url) throw new Error('Respuesta inválida del servidor de imágenes.');
  return data.secure_url;
}
