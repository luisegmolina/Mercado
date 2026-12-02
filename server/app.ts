import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import compression from 'compression';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import { MarketplaceStore } from './store';
import type { AuthTokenPayload, StoreRecord } from './types';
import {
  FEATURED_DURATIONS,
  LoginLockoutTracker,
  PRODUCT_CATEGORIES,
  TTLCache,
  createSlug,
  escapeHtmlAttr,
  isSafeImageUrl,
  isValidPhone,
  normalizePhone,
  parsePagination,
  parseProductFilters,
  stripCountryCode,
  validatePassword,
} from './utils';

export interface AppOptions {
  store?: MarketplaceStore;
  jwtSecret?: string;
  disableRateLimit?: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthTokenPayload;
}

const PUBLIC_CACHE_TTL_MS = 30_000;

export function injectStoreOpenGraph(html: string, store: StoreRecord): string {
  const title = escapeHtmlAttr(`${store.name} | Mercado Cuba`);
  const desc = escapeHtmlAttr(
    store.description ||
      `Compra en ${store.name} (${store.province_name}) con pedidos directos por WhatsApp en Mercado Cuba.`,
  );
  const image = escapeHtmlAttr(store.cover_url || store.logo_url || '/hero-habana.jpg');

  return html
    .replace(/<title>.*?<\/title>/i, `<title>${title}</title>`)
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${desc}" />`,
    )
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${desc}" />`,
    )
    .replace('</head>', `  <meta property="og:image" content="${image}" />\n  </head>`);
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const store = options.store ?? new MarketplaceStore(process.env.SUPER_ADMIN_PASS);
  const jwtSecret =
    options.jwtSecret || process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
  const cache = new TTLCache<unknown>(250);
  const lockout = new LoginLockoutTracker(5, 15 * 60 * 1000, 5000);

  const invalidatePublicCache = () => cache.invalidatePrefix('public:');

  app.set('trust proxy', 1);
  app.use(compression());
  app.use(
    helmet({
      // Allow iframe preview embedding while preserving MIME, referrer & XSS protections
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginResourcePolicy: false,
    }),
  );

  // Request timing header for performance profiling
  app.use((_req, res, next) => {
    const start = performance.now();
    const origEnd = res.end.bind(res);
    res.end = ((...args: Parameters<typeof res.end>) => {
      if (!res.headersSent) {
        const ms = (performance.now() - start).toFixed(1);
        res.setHeader('X-Response-Time', `${ms}ms`);
      }
      return origEnd(...args);
    }) as typeof res.end;
    next();
  });

  const allowedOrigins = new Set(
    [
      'https://mercado-cuba.onrender.com',
      'https://mercado-cuba.pages.dev',
      'capacitor://localhost',
      'http://localhost:3000',
      'http://localhost:3001',
      'http://127.0.0.1:3000',
      process.env.APP_URL,
    ].filter(Boolean) as string[],
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (allowedOrigins.has(origin) || /\.run\.app$/.test(new URL(origin).hostname)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ limit: '1mb', extended: true }));

  const noopMiddleware = (_req: Request, _res: Response, next: NextFunction) => next();

  const authLimiter = options.disableRateLimit
    ? noopMiddleware
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 25,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.' },
      });

  const apiLimiter = options.disableRateLimit
    ? noopMiddleware
    : rateLimit({
        windowMs: 60 * 1000,
        limit: 240,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: 'Demasiadas peticiones. Intenta nuevamente en unos segundos.' },
      });

  const writeLimiter = options.disableRateLimit
    ? noopMiddleware
    : rateLimit({
        windowMs: 60 * 1000,
        limit: 60,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: 'Límite de cambios alcanzado temporalmente. Intenta en un minuto.' },
      });

  app.use('/api', apiLimiter);

  // --- Authentication middleware ---
  const authenticateToken = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
      return;
    }

    try {
      const payload = jwt.verify(token, jwtSecret, {
        algorithms: ['HS256'],
      }) as AuthTokenPayload;

      if (payload.role === 'vendor') {
        if (payload.v !== 2) {
          res.status(401).json({ error: 'Sesión anterior expirada. Vuelve a iniciar sesión.' });
          return;
        }
        const user = store.data.users.find((u) => u.id === payload.id);
        if (!user || !user.is_active) {
          res.status(403).json({ error: 'Token inválido.' });
          return;
        }
        if (user.is_suspended) {
          res.status(403).json({ error: 'Tu cuenta se encuentra suspendida.' });
          return;
        }
      }

      req.user = payload;
      next();
    } catch {
      res.status(403).json({ error: 'Token inválido o expirado.' });
    }
  };

  const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Se requieren permisos de administrador.' });
      return;
    }
    next();
  };

  const requireVendor = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (req.user?.role !== 'vendor') {
      res.status(403).json({ error: 'Acceso solo para vendedores.' });
      return;
    }
    next();
  };

  const setPublicCacheHeaders = (res: Response, seconds = 30) => {
    res.setHeader(
      'Cache-Control',
      `public, max-age=${seconds}, stale-while-revalidate=${seconds * 2}`,
    );
  };

  // =========================================================================
  // PUBLIC ROUTES
  // =========================================================================

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'mercado-cuba-api',
      storage: process.env.DATABASE_URL ? 'postgres' : 'memory',
      timestamp: new Date().toISOString(),
      cacheEntries: cache.size(),
    });
  });

  app.get('/api/public/config', (_req, res) => {
    setPublicCacheHeaders(res, 60);
    res.json({
      support_whatsapp:
        store.data.admin?.support_whatsapp ||
        normalizePhone(process.env.ADMIN_SUPPORT_WHATSAPP || '18063168743'),
      categories: PRODUCT_CATEGORIES,
      featured_durations: FEATURED_DURATIONS,
    });
  });

  app.get('/api/public/categories', (_req, res) => {
    setPublicCacheHeaders(res, 300);
    res.json(PRODUCT_CATEGORIES);
  });

  app.get('/api/public/provinces', (_req, res) => {
    setPublicCacheHeaders(res, 120);
    const key = 'public:provinces';
    const cached = cache.get(key);
    if (cached) {
      res.json(cached);
      return;
    }
    const activeStores = store.getPublicStores();
    const list = store.data.provinces.map((p) => ({
      ...p,
      store_count: activeStores.filter((s) => s.province_id === p.id).length,
    }));
    cache.set(key, list, PUBLIC_CACHE_TTL_MS * 4);
    res.json(list);
  });

  app.get('/api/public/municipalities', (req, res) => {
    setPublicCacheHeaders(res, 120);
    const provinceId = typeof req.query.province_id === 'string' ? req.query.province_id : '';
    const key = `public:municipalities:${provinceId || 'all'}`;
    const cached = cache.get(key);
    if (cached) {
      res.json(cached);
      return;
    }
    const items = provinceId
      ? store.data.municipalities.filter((m) => m.province_id === provinceId)
      : store.data.municipalities;
    cache.set(key, items, PUBLIC_CACHE_TTL_MS * 4);
    res.json(items);
  });

  app.get('/api/public/rates', (_req, res) => {
    setPublicCacheHeaders(res, 60);
    const key = 'public:rates';
    const cached = cache.get(key);
    if (cached) {
      res.json(cached);
      return;
    }
    cache.set(key, store.data.exchangeRates, PUBLIC_CACHE_TTL_MS * 2);
    res.json(store.data.exchangeRates);
  });

  app.get('/api/public/featured-prices', (_req, res) => {
    setPublicCacheHeaders(res, 60);
    res.json(store.data.featuredPrices);
  });

  app.get('/api/public/stores', (_req, res) => {
    setPublicCacheHeaders(res, 30);
    const key = 'public:stores';
    const cached = cache.get(key);
    if (cached) {
      res.json(cached);
      return;
    }
    const stores = store.getPublicStores();
    cache.set(key, stores, PUBLIC_CACHE_TTL_MS);
    res.json(stores);
  });

  app.get('/api/public/landing', (_req, res) => {
    setPublicCacheHeaders(res, 30);
    const key = 'public:landing';
    const cached = cache.get(key);
    if (cached) {
      res.json(cached);
      return;
    }
    const stores = store.getPublicStores();
    const { items: featured } = store.queryPublicProducts({
      filters: { onlyFeatured: true },
      limit: 12,
      offset: 0,
    });
    const { total: productsTotal } = store.queryPublicProducts({
      filters: {},
      limit: 1,
      offset: 0,
    });

    const covers: Record<string, string> = {};
    for (const s of stores) {
      if (s.cover_url) {
        covers[s.id] = s.cover_url;
      } else {
        const firstProd = store.data.products.find((p) => p.store_id === s.id && p.images[0]);
        if (firstProd?.images[0]) covers[s.id] = firstProd.images[0];
      }
    }

    const payload = {
      featured,
      stores,
      products: productsTotal,
      covers,
    };
    cache.set(key, payload, PUBLIC_CACHE_TTL_MS);
    res.json(payload);
  });

  app.get('/api/public/all-products', (req, res) => {
    const parsed = parseProductFilters(req.query as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
    setPublicCacheHeaders(res, 20);
    const result = store.queryPublicProducts({
      filters: parsed.filters,
      limit,
      offset,
    });
    res.json(result);
  });

  app.get('/api/public/products/province/:id', (req, res) => {
    const provinceId = req.params.id;
    const parsed = parseProductFilters(req.query as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    const { limit, offset } = parsePagination(req.query as Record<string, unknown>);
    setPublicCacheHeaders(res, 20);
    const result = store.queryPublicProducts({
      provinceId: provinceId === 'all' ? undefined : provinceId,
      filters: parsed.filters,
      limit,
      offset,
    });
    res.json(result);
  });

  app.get('/api/store/:identifier', (req, res) => {
    const identifier = String(req.params.identifier ?? '').trim().toLowerCase();
    const found = store.data.stores.find(
      (s) => s.slug.toLowerCase() === identifier || s.id.toLowerCase() === identifier,
    );
    if (!found || !store.isStoreLicensedAndActive(found)) {
      res.status(404).json({ error: 'Tienda no encontrada o inactiva.' });
      return;
    }
    setPublicCacheHeaders(res, 20);
    const now = Date.now();
    const products = store.data.products
      .filter((p) => p.store_id === found.id)
      .map((p) => store.enrichProduct(p))
      .sort((a, b) => {
        const aFeat = a.featured_until && new Date(a.featured_until).getTime() > now ? 1 : 0;
        const bFeat = b.featured_until && new Date(b.featured_until).getTime() > now ? 1 : 0;
        if (bFeat !== aFeat) return bFeat - aFeat;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    res.json({ store: found, products });
  });

  // =========================================================================
  // VENDOR AUTH & ACCOUNT ROUTES
  // =========================================================================

  app.post('/api/register', authLimiter, async (req, res) => {
    const {
      whatsapp,
      owner_name,
      password,
      store_name,
      province_id,
      municipality_id,
      license_code,
      description,
      address,
      schedule,
    } = req.body ?? {};

    const normalizedWa = normalizePhone(whatsapp);
    if (!isValidPhone(normalizedWa)) {
      res.status(400).json({
        error: 'Número de WhatsApp inválido. Usa 8 dígitos de Cuba (53) o 10 dígitos de EE.UU. (1).',
      });
      return;
    }

    const passErr = validatePassword(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }

    const cleanStoreName = String(store_name ?? '').trim();
    if (cleanStoreName.length < 2 || cleanStoreName.length > 80) {
      res.status(400).json({ error: 'El nombre de la tienda debe tener entre 2 y 80 caracteres.' });
      return;
    }

    const cleanOwner = String(owner_name ?? '').trim() || cleanStoreName;
    const prov = store.data.provinces.find((p) => p.id === province_id);
    if (!prov) {
      res.status(400).json({ error: 'Selecciona una provincia válida.' });
      return;
    }

    const mun = municipality_id
      ? store.data.municipalities.find(
          (m) => m.id === municipality_id && m.province_id === prov.id,
        )
      : null;

    const cleanCode = String(license_code ?? '').trim().toUpperCase();
    const license = store.data.licenses.find((l) => l.code.toUpperCase() === cleanCode);
    if (!license) {
      res.status(400).json({ error: 'Código de licencia no válido.' });
      return;
    }
    if (license.status !== 'active') {
      res.status(400).json({
        error:
          license.status === 'used'
            ? 'Este código de licencia ya fue utilizado.'
            : 'Este código de licencia está revocado o vencido.',
      });
      return;
    }

    const stripped = stripCountryCode(normalizedWa);
    const duplicate = store.data.users.some(
      (u) => u.whatsapp === normalizedWa || stripCountryCode(u.whatsapp) === stripped,
    );
    if (duplicate) {
      res.status(409).json({ error: 'Este número de WhatsApp ya tiene una cuenta registrada.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = `usr-${crypto.randomUUID()}`;
    const storeId = `store-${crypto.randomUUID()}`;
    const slug = store.generateUniqueSlug(cleanStoreName);

    const newUser = {
      id: userId,
      whatsapp: normalizedWa,
      owner_name: cleanOwner,
      password_hash: passwordHash,
      is_active: true,
      is_suspended: false,
      must_reset_password: false,
      last_login_at: nowIso,
      created_at: nowIso,
    };

    const newStore: StoreRecord = {
      id: storeId,
      owner_id: userId,
      name: cleanStoreName,
      slug,
      whatsapp: normalizedWa,
      description: String(description ?? '').trim().slice(0, 600),
      address: String(address ?? '').trim().slice(0, 200),
      schedule: String(schedule ?? '').trim().slice(0, 120),
      logo_url: null,
      cover_url: null,
      province_id: prov.id,
      province_name: prov.name,
      municipality_id: mun?.id ?? null,
      municipality_name: mun?.name ?? null,
      is_active: true,
      is_verified: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    license.status = 'used';
    license.store_id = storeId;
    license.store_name = cleanStoreName;
    license.activated_at = nowIso;
    license.expires_at = new Date(
      Date.now() + license.duration_days * 24 * 60 * 60 * 1000,
    ).toISOString();

    store.data.users.push(newUser);
    store.data.stores.push(newStore);
    store.addAudit({
      actor_type: 'vendor',
      actor_id: userId,
      action: 'register_store',
      target_type: 'store',
      target_id: storeId,
      details: { store: cleanStoreName, slug, license_code: license.code },
    });

    invalidatePublicCache();

    const token = jwt.sign({ id: userId, role: 'vendor', v: 2 } satisfies AuthTokenPayload, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '24h',
    });

    res.status(201).json({
      token,
      user: store.getSafeUser(newUser),
      store: newStore,
      license,
    });
  });

  app.post('/api/login', authLimiter, async (req, res) => {
    const { whatsapp, password } = req.body ?? {};
    const normalizedWa = normalizePhone(whatsapp);
    if (!normalizedWa || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Ingresa tu WhatsApp y contraseña.' });
      return;
    }

    const lockKey = `vendor:${normalizedWa}`;
    if (lockout.isLocked(lockKey)) {
      res.status(429).json({
        error: 'Cuenta bloqueada temporalmente por demasiados intentos fallidos. Espera 15 minutos.',
      });
      return;
    }

    const stripped = stripCountryCode(normalizedWa);
    const user = store.data.users.find(
      (u) => u.whatsapp === normalizedWa || stripCountryCode(u.whatsapp) === stripped,
    );

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      lockout.recordFailure(lockKey);
      res.status(401).json({ error: 'Credenciales incorrectas.' });
      return;
    }

    if (user.is_suspended || !user.is_active) {
      res.status(403).json({ error: 'Tu cuenta se encuentra suspendida.' });
      return;
    }

    lockout.clear(lockKey);
    user.last_login_at = new Date().toISOString();

    const vendorStore = store.data.stores.find((s) => s.owner_id === user.id) ?? null;
    const token = jwt.sign({ id: user.id, role: 'vendor', v: 2 } satisfies AuthTokenPayload, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '24h',
    });

    res.json({
      token,
      user: store.getSafeUser(user),
      store: vendorStore,
    });
  });

  app.get('/api/me', authenticateToken, (req: AuthedRequest, res) => {
    if (req.user?.role === 'admin') {
      res.json({
        role: 'admin',
        support_whatsapp: store.data.admin?.support_whatsapp ?? '',
        password_changed_at: store.data.admin?.password_changed_at ?? null,
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === req.user?.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const vendorStore = store.data.stores.find((s) => s.owner_id === user.id) ?? null;
    const products = vendorStore
      ? store.data.products
          .filter((p) => p.store_id === vendorStore.id)
          .map((p) => store.enrichProduct(p))
      : [];
    const license = vendorStore
      ? store.data.licenses.find((l) => l.store_id === vendorStore.id) ?? null
      : null;

    res.json({
      role: 'vendor',
      user: store.getSafeUser(user),
      store: vendorStore,
      products,
      license,
    });
  });

  // --- Vendor Product CRUD ---
  app.post('/api/products', authenticateToken, requireVendor, writeLimiter, (req: AuthedRequest, res) => {
    const vendorStore = store.data.stores.find((s) => s.owner_id === req.user?.id);
    if (!vendorStore) {
      res.status(404).json({ error: 'No se encontró tu tienda.' });
      return;
    }

    const { name, description, price_cup, price_usd, category, stock, images } = req.body ?? {};
    const cleanName = String(name ?? '').trim();
    if (cleanName.length < 2 || cleanName.length > 120) {
      res.status(400).json({ error: 'El nombre del producto debe tener entre 2 y 120 caracteres.' });
      return;
    }

    const cup = price_cup === '' || price_cup === null || price_cup === undefined ? null : Number(price_cup);
    const usd = price_usd === '' || price_usd === null || price_usd === undefined ? null : Number(price_usd);

    if ((cup === null || cup <= 0) && (usd === null || usd <= 0)) {
      res.status(400).json({ error: 'Indica al menos un precio mayor a 0 en CUP o USD.' });
      return;
    }
    if ((cup !== null && (!Number.isFinite(cup) || cup < 0)) || (usd !== null && (!Number.isFinite(usd) || usd < 0))) {
      res.status(400).json({ error: 'Los precios deben ser valores numéricos válidos.' });
      return;
    }

    const parsedStock =
      stock === '' || stock === null || stock === undefined ? null : Math.max(0, Math.floor(Number(stock)));
    if (parsedStock !== null && !Number.isFinite(parsedStock)) {
      res.status(400).json({ error: 'El stock debe ser un número entero.' });
      return;
    }

    const imgList: string[] = Array.isArray(images)
      ? images.map((i) => String(i).trim()).filter(Boolean)
      : [];
    if (imgList.length > 6) {
      res.status(400).json({ error: 'Máximo 6 fotos por producto.' });
      return;
    }
    for (const img of imgList) {
      if (!isSafeImageUrl(img)) {
        res.status(400).json({ error: 'URL de imagen no válida. Solo se permiten enlaces HTTPS seguros.' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const product = {
      id: `prod-${crypto.randomUUID()}`,
      store_id: vendorStore.id,
      name: cleanName,
      description: String(description ?? '').trim().slice(0, 1200),
      price_cup: cup && cup > 0 ? cup : null,
      price_usd: usd && usd > 0 ? usd : null,
      category: String(category ?? 'Otros').trim().slice(0, 50) || 'Otros',
      stock: parsedStock,
      images: imgList,
      featured_until: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    store.data.products.unshift(product);
    invalidatePublicCache();

    res.status(201).json(store.enrichProduct(product));
  });

  app.put('/api/products/:id', authenticateToken, requireVendor, writeLimiter, (req: AuthedRequest, res) => {
    const vendorStore = store.data.stores.find((s) => s.owner_id === req.user?.id);
    if (!vendorStore) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }

    const product = store.data.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    if (product.store_id !== vendorStore.id) {
      res.status(403).json({ error: 'No tienes permiso para modificar este producto.' });
      return;
    }

    const { name, description, price_cup, price_usd, category, stock, images } = req.body ?? {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2 || cleanName.length > 120) {
        res.status(400).json({ error: 'El nombre debe tener entre 2 y 120 caracteres.' });
        return;
      }
      product.name = cleanName;
    }
    if (description !== undefined) {
      product.description = String(description).trim().slice(0, 1200);
    }
    if (category !== undefined) {
      product.category = String(category).trim().slice(0, 50) || 'Otros';
    }
    if (price_cup !== undefined) {
      const n = price_cup === '' || price_cup === null ? null : Number(price_cup);
      if (n !== null && (!Number.isFinite(n) || n < 0)) {
        res.status(400).json({ error: 'Precio CUP inválido.' });
        return;
      }
      product.price_cup = n && n > 0 ? n : null;
    }
    if (price_usd !== undefined) {
      const n = price_usd === '' || price_usd === null ? null : Number(price_usd);
      if (n !== null && (!Number.isFinite(n) || n < 0)) {
        res.status(400).json({ error: 'Precio USD inválido.' });
        return;
      }
      product.price_usd = n && n > 0 ? n : null;
    }
    if (!product.price_cup && !product.price_usd) {
      res.status(400).json({ error: 'El producto debe conservar al menos un precio en CUP o USD.' });
      return;
    }
    if (stock !== undefined) {
      product.stock =
        stock === '' || stock === null ? null : Math.max(0, Math.floor(Number(stock)));
    }
    if (images !== undefined) {
      if (!Array.isArray(images) || images.length > 6) {
        res.status(400).json({ error: 'Las imágenes deben ser una lista de máximo 6 URLs.' });
        return;
      }
      const cleanImages = images.map((i) => String(i).trim()).filter(Boolean);
      for (const img of cleanImages) {
        if (!isSafeImageUrl(img)) {
          res.status(400).json({ error: 'URL de imagen no válida.' });
          return;
        }
      }
      product.images = cleanImages;
    }

    product.updated_at = new Date().toISOString();
    invalidatePublicCache();
    res.json(store.enrichProduct(product));
  });

  app.delete('/api/products/:id', authenticateToken, requireVendor, writeLimiter, (req: AuthedRequest, res) => {
    const vendorStore = store.data.stores.find((s) => s.owner_id === req.user?.id);
    if (!vendorStore) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }
    const idx = store.data.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    if (store.data.products[idx].store_id !== vendorStore.id) {
      res.status(403).json({ error: 'No tienes permiso para eliminar este producto.' });
      return;
    }
    store.data.products.splice(idx, 1);
    invalidatePublicCache();
    res.json({ ok: true });
  });

  app.put('/api/store/settings', authenticateToken, requireVendor, writeLimiter, (req: AuthedRequest, res) => {
    const vendorStore = store.data.stores.find((s) => s.owner_id === req.user?.id);
    if (!vendorStore) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }

    const {
      name,
      description,
      address,
      schedule,
      whatsapp,
      province_id,
      municipality_id,
      logo_url,
      cover_url,
    } = req.body ?? {};

    if (name !== undefined) {
      const clean = String(name).trim();
      if (clean.length < 2 || clean.length > 80) {
        res.status(400).json({ error: 'El nombre de la tienda debe tener entre 2 y 80 caracteres.' });
        return;
      }
      vendorStore.name = clean;
    }
    if (description !== undefined) {
      vendorStore.description = String(description).trim().slice(0, 600);
    }
    if (address !== undefined) {
      vendorStore.address = String(address).trim().slice(0, 200);
    }
    if (schedule !== undefined) {
      vendorStore.schedule = String(schedule).trim().slice(0, 120);
    }
    if (whatsapp !== undefined) {
      const norm = normalizePhone(whatsapp);
      if (!isValidPhone(norm)) {
        res.status(400).json({ error: 'Número de WhatsApp inválido.' });
        return;
      }
      vendorStore.whatsapp = norm;
    }
    if (province_id !== undefined) {
      const prov = store.data.provinces.find((p) => p.id === province_id);
      if (!prov) {
        res.status(400).json({ error: 'Provincia inválida.' });
        return;
      }
      vendorStore.province_id = prov.id;
      vendorStore.province_name = prov.name;
    }
    if (municipality_id !== undefined) {
      if (!municipality_id) {
        vendorStore.municipality_id = null;
        vendorStore.municipality_name = null;
      } else {
        const mun = store.data.municipalities.find(
          (m) => m.id === municipality_id && m.province_id === vendorStore.province_id,
        );
        if (!mun) {
          res.status(400).json({ error: 'Municipio inválido para la provincia elegida.' });
          return;
        }
        vendorStore.municipality_id = mun.id;
        vendorStore.municipality_name = mun.name;
      }
    }
    if (logo_url !== undefined) {
      if (logo_url === null || logo_url === '') {
        vendorStore.logo_url = null;
      } else if (isSafeImageUrl(logo_url)) {
        vendorStore.logo_url = String(logo_url).trim();
      } else {
        res.status(400).json({ error: 'URL de logo no válida.' });
        return;
      }
    }
    if (cover_url !== undefined) {
      if (cover_url === null || cover_url === '') {
        vendorStore.cover_url = null;
      } else if (isSafeImageUrl(cover_url)) {
        vendorStore.cover_url = String(cover_url).trim();
      } else {
        res.status(400).json({ error: 'URL de portada no válida.' });
        return;
      }
    }

    vendorStore.updated_at = new Date().toISOString();
    invalidatePublicCache();
    res.json({ store: vendorStore });
  });

  app.put('/api/account/password', authenticateToken, requireVendor, writeLimiter, async (req: AuthedRequest, res) => {
    const user = store.data.users.find((u) => u.id === req.user?.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      res.status(401).json({ error: 'La contraseña actual no es correcta.' });
      return;
    }
    const passErr = validatePassword(newPassword);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }
    user.password_hash = await bcrypt.hash(newPassword, 10);
    user.must_reset_password = false;
    res.json({ ok: true });
  });

  app.delete('/api/account', authenticateToken, requireVendor, writeLimiter, (req: AuthedRequest, res) => {
    const userIdx = store.data.users.findIndex((u) => u.id === req.user?.id);
    if (userIdx === -1) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const userId = store.data.users[userIdx].id;
    const ownedStoreIds = store.data.stores.filter((s) => s.owner_id === userId).map((s) => s.id);
    store.data.products = store.data.products.filter((p) => !ownedStoreIds.includes(p.store_id));
    store.data.stores = store.data.stores.filter((s) => s.owner_id !== userId);
    store.data.users.splice(userIdx, 1);
    invalidatePublicCache();
    res.json({ ok: true });
  });

  // =========================================================================
  // SUPER ADMIN AUTH (WITH FIRST-RUN SECURE BOOTSTRAP CLAIM)
  // =========================================================================

  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const envConfigured = Boolean(process.env.SUPER_ADMIN_PASS && process.env.SUPER_ADMIN_PASS.trim().length >= 10);
    res.json({
      needsSetup: !store.data.admin && !envConfigured,
      envConfigured,
    });
  });

  app.post('/api/admin/bootstrap', authLimiter, async (req, res) => {
    const envConfigured = Boolean(process.env.SUPER_ADMIN_PASS && process.env.SUPER_ADMIN_PASS.trim().length >= 10);
    if (store.data.admin || envConfigured) {
      res.status(409).json({ error: 'El administrador ya está configurado.' });
      return;
    }
    const { password, support_whatsapp } = req.body ?? {};
    const passErr = validatePassword(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }
    const nowIso = new Date().toISOString();
    const normWa = support_whatsapp ? normalizePhone(support_whatsapp) : '18063168743';
    store.data.admin = {
      id: 'admin-root',
      password_hash: await bcrypt.hash(password, 10),
      support_whatsapp: isValidPhone(normWa) ? normWa : '18063168743',
      password_changed_at: nowIso,
      created_at: nowIso,
    };
    store.addAudit({
      actor_type: 'admin',
      actor_id: 'admin-root',
      action: 'admin_bootstrap',
      target_type: 'admin',
      target_id: 'admin-root',
      details: { mode: 'first_run_claim' },
    });
    const token = jwt.sign({ id: 'admin-root', role: 'admin', v: 2 } satisfies AuthTokenPayload, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '12h',
    });
    res.status(201).json({ token, role: 'admin' });
  });

  app.post('/api/admin/login', authLimiter, async (req, res) => {
    const { password } = req.body ?? {};
    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Ingresa la clave maestra.' });
      return;
    }

    const lockKey = 'admin:root';
    if (lockout.isLocked(lockKey)) {
      res.status(429).json({ error: 'Acceso bloqueado temporalmente por intentos fallidos.' });
      return;
    }

    // Configured env SUPER_ADMIN_PASS always overrides claimed fallback hash
    const envPass = process.env.SUPER_ADMIN_PASS?.trim();
    let valid = false;
    if (envPass && envPass.length >= 10) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPass);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (store.data.admin) {
      valid = await bcrypt.compare(password, store.data.admin.password_hash);
    } else {
      res.status(409).json({
        error: 'Aún no se ha configurado la clave de administrador. Usa la configuración inicial.',
        needsSetup: true,
      });
      return;
    }

    if (!valid) {
      lockout.recordFailure(lockKey);
      res.status(401).json({ error: 'Clave maestra incorrecta.' });
      return;
    }

    lockout.clear(lockKey);
    const token = jwt.sign({ id: 'admin-root', role: 'admin', v: 2 } satisfies AuthTokenPayload, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: '12h',
    });
    res.json({ token, role: 'admin' });
  });

  // =========================================================================
  // SUPER ADMIN PROTECTED ROUTES
  // =========================================================================

  app.get('/api/admin/dashboard', authenticateToken, requireAdmin, (_req, res) => {
    const stores = store.data.stores.map((s) => {
      const owner = store.data.users.find((u) => u.id === s.owner_id);
      const license = store.data.licenses.find((l) => l.store_id === s.id);
      const product_count = store.data.products.filter((p) => p.store_id === s.id).length;
      return {
        ...s,
        owner_name: owner?.owner_name ?? '',
        owner_suspended: owner?.is_suspended ?? false,
        product_count,
        license_code: license?.code ?? null,
        license_expires_at: license?.expires_at ?? null,
      };
    });

    res.json({
      stores,
      users: store.data.users.map((u) => store.getSafeUser(u)),
      licenses: store.data.licenses,
      rates: store.data.exchangeRates,
      featured_prices: store.data.featuredPrices,
      provinces: store.data.provinces,
      municipalities: store.data.municipalities,
      audit: store.data.auditLogs.slice(0, 100),
      support_whatsapp: store.data.admin?.support_whatsapp ?? '18063168743',
      stats: {
        totalStores: store.data.stores.length,
        activeStores: store.getPublicStores().length,
        verifiedStores: store.data.stores.filter((s) => s.is_verified).length,
        totalProducts: store.data.products.length,
        activeLicenses: store.data.licenses.filter((l) => l.status === 'active').length,
      },
    });
  });

  app.post('/api/admin/codes', authenticateToken, requireAdmin, writeLimiter, (req: AuthedRequest, res) => {
    const count = Math.min(20, Math.max(1, parseInt(String(req.body?.count ?? '1'), 10) || 1));
    const durationDays = Math.min(3650, Math.max(1, parseInt(String(req.body?.duration_days ?? '90'), 10) || 90));
    const notes = String(req.body?.notes ?? '').trim().slice(0, 160) || null;
    const nowIso = new Date().toISOString();

    const created = [];
    for (let i = 0; i < count; i++) {
      const code = `MC-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${durationDays}D`;
      const rec = {
        id: `lic-${crypto.randomUUID()}`,
        code,
        duration_days: durationDays,
        status: 'active' as const,
        store_id: null,
        store_name: null,
        activated_at: null,
        expires_at: null,
        notes,
        created_at: nowIso,
      };
      store.data.licenses.unshift(rec);
      created.push(rec);
    }

    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'create_licenses',
      target_type: 'license',
      target_id: created[0]?.id ?? null,
      details: { count, duration_days: durationDays },
    });

    res.status(201).json({ codes: created });
  });

  app.put('/api/admin/codes/:id/revoke', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const lic = store.data.licenses.find((l) => l.id === req.params.id);
    if (!lic) {
      res.status(404).json({ error: 'Licencia no encontrada.' });
      return;
    }
    lic.status = 'revoked';
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'revoke_license',
      target_type: 'license',
      target_id: lic.id,
      details: { code: lic.code },
    });
    invalidatePublicCache();
    res.json({ license: lic });
  });

  app.put('/api/admin/codes/:id/extend', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const lic = store.data.licenses.find((l) => l.id === req.params.id);
    if (!lic) {
      res.status(404).json({ error: 'Licencia no encontrada.' });
      return;
    }
    const extraDays = Math.min(365, Math.max(1, parseInt(String(req.body?.days ?? '30'), 10) || 30));
    const baseTime = lic.expires_at ? Math.max(Date.now(), new Date(lic.expires_at).getTime()) : Date.now();
    lic.expires_at = new Date(baseTime + extraDays * 24 * 60 * 60 * 1000).toISOString();
    lic.duration_days += extraDays;
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'extend_license',
      target_type: 'license',
      target_id: lic.id,
      details: { code: lic.code, extra_days: extraDays },
    });
    invalidatePublicCache();
    res.json({ license: lic });
  });

  app.delete('/api/admin/codes/:id', authenticateToken, requireAdmin, (req, res) => {
    const idx = store.data.licenses.findIndex((l) => l.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Licencia no encontrada.' });
      return;
    }
    store.data.licenses.splice(idx, 1);
    invalidatePublicCache();
    res.json({ ok: true });
  });

  app.put('/api/admin/store/:id/status', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const st = store.data.stores.find((s) => s.id === req.params.id);
    if (!st) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }
    st.is_active = Boolean(req.body?.is_active);
    st.updated_at = new Date().toISOString();
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'toggle_store_status',
      target_type: 'store',
      target_id: st.id,
      details: { store: st.name, is_active: st.is_active },
    });
    invalidatePublicCache();
    res.json({ store: st });
  });

  app.put('/api/admin/store/:id/verified', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const st = store.data.stores.find((s) => s.id === req.params.id);
    if (!st) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }
    st.is_verified = Boolean(req.body?.is_verified);
    st.updated_at = new Date().toISOString();
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'verify_store',
      target_type: 'store',
      target_id: st.id,
      details: { store: st.name, verified: st.is_verified },
    });
    invalidatePublicCache();
    res.json({ store: st });
  });

  app.delete('/api/admin/store/:id', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const idx = store.data.stores.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Tienda no encontrada.' });
      return;
    }
    const removed = store.data.stores[idx];
    store.data.products = store.data.products.filter((p) => p.store_id !== removed.id);
    store.data.stores.splice(idx, 1);
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'delete_store',
      target_type: 'store',
      target_id: removed.id,
      details: { store: removed.name },
    });
    invalidatePublicCache();
    res.json({ ok: true });
  });

  app.put('/api/admin/user/:id/suspend', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const user = store.data.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    user.is_suspended = Boolean(req.body?.is_suspended);
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: user.is_suspended ? 'suspend_user' : 'unsuspend_user',
      target_type: 'user',
      target_id: user.id,
      details: { whatsapp: user.whatsapp },
    });
    invalidatePublicCache();
    res.json({ user: store.getSafeUser(user) });
  });

  app.get('/api/admin/featured', authenticateToken, requireAdmin, (_req, res) => {
    const now = Date.now();
    const items = store.data.products
      .filter((p) => p.featured_until && new Date(p.featured_until).getTime() > now)
      .map((p) => store.enrichProduct(p));
    res.json({ items, prices: store.data.featuredPrices });
  });

  app.put('/api/admin/product/:id/featured', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const prod = store.data.products.find((p) => p.id === req.params.id);
    if (!prod) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const days = req.body?.days;
    if (days === null || days === 0 || days === false) {
      prod.featured_until = null;
    } else {
      const n = Number(days);
      if (!Number.isFinite(n) || n < 1 || n > 365) {
        res.status(400).json({ error: 'Duración de destacado inválida.' });
        return;
      }
      prod.featured_until = new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString();
    }
    prod.updated_at = new Date().toISOString();
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'update_featured_product',
      target_type: 'product',
      target_id: prod.id,
      details: { name: prod.name, featured_until: prod.featured_until },
    });
    invalidatePublicCache();
    res.json({ product: store.enrichProduct(prod) });
  });

  app.put('/api/admin/featured-prices', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const updates = Array.isArray(req.body?.prices) ? req.body.prices : [];
    const nowIso = new Date().toISOString();
    for (const item of updates) {
      const target = store.data.featuredPrices.find(
        (fp) => fp.duration_days === Number(item.duration_days),
      );
      if (!target) continue;
      target.price_cup =
        item.price_cup === '' || item.price_cup === null ? null : Math.max(0, Number(item.price_cup));
      target.price_usd =
        item.price_usd === '' || item.price_usd === null ? null : Math.max(0, Number(item.price_usd));
      target.updated_at = nowIso;
    }
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'update_featured_prices',
      target_type: 'featured_prices',
      target_id: null,
      details: { count: updates.length },
    });
    invalidatePublicCache();
    res.json({ prices: store.data.featuredPrices });
  });

  app.put('/api/admin/rates', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const incoming = req.body?.rates;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Formato de tasas inválido.' });
      return;
    }
    const nowIso = new Date().toISOString();
    for (const row of incoming) {
      const code = String(row.currency ?? '').trim().toUpperCase().slice(0, 10);
      const rate = Number(row.rate_cup);
      if (!code || !Number.isFinite(rate) || rate <= 0) continue;
      const existing = store.data.exchangeRates.find((r) => r.currency === code);
      if (existing) {
        existing.rate_cup = Math.round(rate * 100) / 100;
        existing.source = 'manual';
        existing.updated_at = nowIso;
      } else {
        store.data.exchangeRates.push({
          currency: code,
          rate_cup: Math.round(rate * 100) / 100,
          source: 'manual',
          updated_at: nowIso,
        });
      }
    }
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'update_rates',
      target_type: 'exchange_rates',
      target_id: null,
      details: { count: incoming.length },
    });
    invalidatePublicCache();
    res.json({ rates: store.data.exchangeRates });
  });

  app.post('/api/admin/rates/refresh', authenticateToken, requireAdmin, async (_req, res) => {
    const apiKey = process.env.ELTOQUE_API_KEY?.trim();
    if (!apiKey) {
      res.json({
        ok: false,
        message: 'ELTOQUE_API_KEY no configurada; se mantienen las tasas actuales.',
        rates: store.data.exchangeRates,
      });
      return;
    }
    try {
      const response = await fetch('https://tasas.eltoque.com/v1/trmi', {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Origin: process.env.ELTOQUE_ORIGIN || 'https://mercado-cuba.onrender.com',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as { tasas?: Record<string, number> };
      const nowIso = new Date().toISOString();
      if (payload.tasas) {
        for (const [currency, val] of Object.entries(payload.tasas)) {
          const code = currency.toUpperCase();
          const num = Number(val);
          if (!Number.isFinite(num) || num <= 0) continue;
          const existing = store.data.exchangeRates.find((r) => r.currency === code);
          if (existing) {
            existing.rate_cup = num;
            existing.source = 'elTOQUE';
            existing.updated_at = nowIso;
          }
        }
      }
      invalidatePublicCache();
      res.json({ ok: true, rates: store.data.exchangeRates });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'No se pudo conectar con la API de elTOQUE en este momento.',
        rates: store.data.exchangeRates,
      });
    }
  });

  app.post('/api/admin/provinces', authenticateToken, requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Nombre de provincia inválido.' });
      return;
    }
    if (store.data.provinces.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'Esa provincia ya existe.' });
      return;
    }
    const created = { id: `prov-${createSlug(name)}-${Date.now().toString(36)}`, name };
    store.data.provinces.push(created);
    invalidatePublicCache();
    res.status(201).json(created);
  });

  app.post('/api/admin/municipalities', authenticateToken, requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const provinceId = String(req.body?.province_id ?? '').trim();
    const prov = store.data.provinces.find((p) => p.id === provinceId);
    if (!prov || name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Provincia o nombre de municipio inválido.' });
      return;
    }
    const created = {
      id: `mun-${createSlug(name)}-${Date.now().toString(36)}`,
      province_id: prov.id,
      province_name: prov.name,
      name,
    };
    store.data.municipalities.push(created);
    invalidatePublicCache();
    res.status(201).json(created);
  });

  app.get('/api/admin/audit', authenticateToken, requireAdmin, (_req, res) => {
    res.json({ items: store.data.auditLogs.slice(0, 150) });
  });

  app.put('/api/admin/password', authenticateToken, requireAdmin, async (req: AuthedRequest, res) => {
    const { password } = req.body ?? {};
    const passErr = validatePassword(password);
    if (passErr) {
      res.status(400).json({ error: passErr });
      return;
    }
    const nowIso = new Date().toISOString();
    const hash = await bcrypt.hash(password, 10);
    if (!store.data.admin) {
      store.data.admin = {
        id: 'admin-root',
        password_hash: hash,
        support_whatsapp: '18063168743',
        password_changed_at: nowIso,
        created_at: nowIso,
      };
    } else {
      store.data.admin.password_hash = hash;
      store.data.admin.password_changed_at = nowIso;
    }
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'change_admin_password',
      target_type: 'admin',
      target_id: 'admin-root',
      details: null,
    });
    res.json({ ok: true });
  });

  app.put('/api/admin/config/contact', authenticateToken, requireAdmin, (req: AuthedRequest, res) => {
    const norm = normalizePhone(req.body?.whatsapp);
    if (!isValidPhone(norm)) {
      res.status(400).json({ error: 'Número de WhatsApp de soporte inválido.' });
      return;
    }
    if (store.data.admin) {
      store.data.admin.support_whatsapp = norm;
    }
    store.addAudit({
      actor_type: 'admin',
      actor_id: req.user?.id ?? 'admin-root',
      action: 'update_support_contact',
      target_type: 'config',
      target_id: null,
      details: { support_whatsapp: norm },
    });
    invalidatePublicCache();
    res.json({ support_whatsapp: norm });
  });

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  // Centralized safe error handler (never leaks stack traces)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API ERROR]', err.message);
    res.status(500).json({ error: 'Error interno del servidor. Inténtalo de nuevo.' });
  });

  return { app, store, cache };
}
