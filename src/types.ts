export interface Province {
  id: string;
  name: string;
  store_count?: number;
}

export interface Municipality {
  id: string;
  province_id: string;
  province_name?: string;
  name: string;
}

export interface Store {
  id: string;
  owner_id?: string;
  name: string;
  slug: string;
  whatsapp: string;
  description: string;
  address: string;
  schedule: string;
  logo_url: string | null;
  cover_url: string | null;
  province_id: string;
  province_name: string;
  municipality_id: string | null;
  municipality_name: string | null;
  is_active: boolean;
  is_verified: boolean;
  product_count?: number;
  owner_name?: string;
  owner_suspended?: boolean;
  license_code?: string | null;
  license_expires_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Product {
  id: string;
  store_id: string;
  name: string;
  description: string;
  price_cup: number | null;
  price_usd: number | null;
  category: string;
  stock: number | null;
  images: string[];
  featured_until: string | null;
  created_at: string;
  updated_at: string;
  store_name?: string;
  store_slug?: string;
  store_whatsapp?: string;
  store_verified?: boolean;
  province_id?: string;
  province_name?: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
}

export interface ExchangeRate {
  currency: string;
  rate_cup: number;
  source: string;
  updated_at: string;
}

export interface FeaturedPrice {
  duration_days: 3 | 7 | 30;
  price_cup: number | null;
  price_usd: number | null;
  updated_at: string;
}

export interface License {
  id: string;
  code: string;
  duration_days: number;
  status: 'active' | 'used' | 'revoked' | 'expired';
  store_id: string | null;
  store_name?: string | null;
  activated_at: string | null;
  expires_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface SafeUser {
  id: string;
  whatsapp: string;
  owner_name: string;
  is_active: boolean;
  is_suspended: boolean;
  must_reset_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_type: 'admin' | 'vendor';
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
