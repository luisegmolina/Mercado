export interface Province {
  id: string;
  name: string;
}

export interface Municipality {
  id: string;
  province_id: string;
  name: string;
  province_name?: string;
}

export interface UserRecord {
  id: string;
  whatsapp: string;
  owner_name: string;
  password_hash: string;
  is_active: boolean;
  is_suspended: boolean;
  must_reset_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export type SafeUser = Omit<UserRecord, 'password_hash'>;

export interface StoreRecord {
  id: string;
  owner_id: string;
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
  created_at: string;
  updated_at: string;
}

export interface ProductRecord {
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
  // Denormalized join fields returned on public endpoints
  store_name?: string;
  store_slug?: string;
  store_whatsapp?: string;
  store_verified?: boolean;
  province_id?: string;
  province_name?: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
}

export interface LicenseRecord {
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

export interface ExchangeRateRecord {
  currency: string;
  rate_cup: number;
  source: string;
  updated_at: string;
}

export interface FeaturedPriceRecord {
  duration_days: 3 | 7 | 30;
  price_cup: number | null;
  price_usd: number | null;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_type: 'admin' | 'vendor';
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface AdminRecord {
  id: string;
  password_hash: string;
  support_whatsapp: string;
  password_changed_at: string;
  created_at: string;
}

export interface AuthTokenPayload {
  id: string;
  role: 'vendor' | 'admin';
  v: number;
}
