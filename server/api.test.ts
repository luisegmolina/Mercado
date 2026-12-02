// @vitest-environment node
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp, injectStoreOpenGraph } from './app';
import { MarketplaceStore } from './store';

function setupTestApp() {
  const store = new MarketplaceStore(); // no env admin pass -> tests first-run bootstrap too
  const { app } = createApp({
    store,
    jwtSecret: 'test-jwt-secret-key-for-vitest-only',
    disableRateLimit: true,
  });
  return { app, store };
}

describe('Mercado Cuba Public API & Caching', () => {
  it('returns health status and X-Response-Time header', async () => {
    const { app } = setupTestApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.headers['x-response-time']).toMatch(/ms$/);
  });

  it('returns 16 Cuban provinces with Cache-Control headers', async () => {
    const { app } = setupTestApp();
    const res = await request(app).get('/api/public/provinces');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(16);
    expect(res.headers['cache-control']).toContain('max-age=');
  });

  it('returns landing data with featured products, active stores, and covers', async () => {
    const { app } = setupTestApp();
    const res = await request(app).get('/api/public/landing');
    expect(res.status).toBe(200);
    expect(res.body.stores.length).toBeGreaterThanOrEqual(6);
    expect(res.body.featured.length).toBeGreaterThanOrEqual(6);
    expect(res.body.products).toBeGreaterThanOrEqual(12);
  });

  it('filters products by search query, category, and rejects invalid price ranges', async () => {
    const { app } = setupTestApp();

    const coffee = await request(app).get('/api/public/all-products?q=cafe&category=Alimentos');
    expect(coffee.status).toBe(200);
    expect(coffee.body.items.length).toBeGreaterThanOrEqual(1);
    expect(coffee.body.items[0].category).toBe('Alimentos');

    const badPrice = await request(app).get('/api/public/all-products?minCup=9000&maxCup=1000');
    expect(badPrice.status).toBe(400);
  });

  it('loads store by slug and returns 404 for unknown slug', async () => {
    const { app, store } = setupTestApp();
    const found = await request(app).get('/api/store/finca-la-habana');
    expect(found.status).toBe(200);
    expect(found.body.store.name).toContain('Finca La Habana');
    expect(found.body.products.length).toBeGreaterThan(0);

    const missing = await request(app).get('/api/store/tienda-que-no-existe');
    expect(missing.status).toBe(404);

    // Open Graph tag injection escapes special characters safely
    const ogHtml = injectStoreOpenGraph(
      '<html><head><title>Default</title><meta property="og:title" content="x" /></head></html>',
      { ...store.data.stores[0], name: 'Café "El Sol" <test>' },
    );
    expect(ogHtml).toContain('&quot;El Sol&quot;');
    expect(ogHtml).not.toContain('<test>');
  });
});

describe('Vendor Auth, Ownership Isolation, and Product Security', () => {
  it('registers a vendor with a license, enforces CRUD ownership, and blocks unsafe image URLs', async () => {
    const { app, store } = setupTestApp();
    const provId = store.data.provinces[2].id; // La Habana

    // 1. Register Vendor A using active license MC-CUBA-2026
    const regA = await request(app).post('/api/register').send({
      whatsapp: '59990001',
      owner_name: 'Laura Pérez',
      password: 'PasswordSeguro2026!',
      store_name: 'Mercadito Vedado',
      province_id: provId,
      license_code: 'MC-CUBA-2026',
    });
    expect(regA.status).toBe(201);
    expect(regA.body.token).toBeTruthy();
    expect(regA.body.store.slug).toBe('mercadito-vedado');
    const tokenA = regA.body.token as string;

    // 2. Reusing the same license must fail with 400
    const reuse = await request(app).post('/api/register').send({
      whatsapp: '59990002',
      owner_name: 'Pedro Ruiz',
      password: 'PasswordSeguro2026!',
      store_name: 'Otra Tienda',
      province_id: provId,
      license_code: 'MC-CUBA-2026',
    });
    expect(reuse.status).toBe(400);

    // 3. Register Vendor B using second active license MC-TIENDA-VIP
    const regB = await request(app).post('/api/register').send({
      whatsapp: '59990002',
      owner_name: 'Pedro Ruiz',
      password: 'PasswordSeguro2026!',
      store_name: 'Tienda Playa',
      province_id: provId,
      license_code: 'MC-TIENDA-VIP',
    });
    expect(regB.status).toBe(201);
    const tokenB = regB.body.token as string;

    // 4. Vendor A rejects XSS javascript: or data: image URLs
    const badImg = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Producto Malicioso',
        price_cup: 1000,
        category: 'Otros',
        images: ['javascript:alert(1)'],
      });
    expect(badImg.status).toBe(400);

    // 5. Vendor A publishes a valid product
    const created = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Galletas Artesanales',
        description: 'Recién horneadas',
        price_cup: 1200,
        price_usd: 3,
        category: 'Alimentos',
        stock: 20,
        images: ['https://res.cloudinary.com/fzeuvndq/image/upload/v1/mercado-cuba/galletas.jpg'],
      });
    expect(created.status).toBe(201);
    const productId = created.body.id as string;

    // 6. Vendor B CANNOT edit or delete Vendor A's product (403 Forbidden)
    const hijackPut = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Hackeado' });
    expect(hijackPut.status).toBe(403);

    const hijackDel = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(hijackDel.status).toBe(403);

    // 7. Vendor A can update and delete their own product
    const updated = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ price_cup: 1350, stock: 15 });
    expect(updated.status).toBe(200);
    expect(updated.body.price_cup).toBe(1350);

    const deleted = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(deleted.status).toBe(200);
  });

  it('locks vendor login after 5 failed password attempts', async () => {
    const { app, store } = setupTestApp();
    const provId = store.data.provinces[2].id;

    await request(app).post('/api/register').send({
      whatsapp: '58881122',
      owner_name: 'Test Lockout',
      password: 'PasswordMuySeguro123!',
      store_name: 'Tienda Seguridad',
      province_id: provId,
      license_code: 'MC-CUBA-2026',
    });

    for (let i = 0; i < 5; i++) {
      const fail = await request(app)
        .post('/api/login')
        .send({ whatsapp: '58881122', password: 'WrongPassword!' });
      expect(fail.status).toBe(401);
    }

    const locked = await request(app)
      .post('/api/login')
      .send({ whatsapp: '58881122', password: 'PasswordMuySeguro123!' });
    expect(locked.status).toBe(429);
  });
});

describe('Admin First-Run Bootstrap, RBAC, Cache Invalidation, and User Suspension', () => {
  it('supports one-time admin bootstrap, blocks second claim, and enforces immediate vendor suspension', async () => {
    const { app, store } = setupTestApp();

    // 1. Check bootstrap status
    const statusBefore = await request(app).get('/api/admin/bootstrap-status');
    expect(statusBefore.status).toBe(200);
    expect(statusBefore.body.needsSetup).toBe(true);

    // 2. Claim admin once
    const claimed = await request(app).post('/api/admin/bootstrap').send({
      password: 'AdminMasterPassword2026!',
      support_whatsapp: '59150911',
    });
    expect(claimed.status).toBe(201);
    const adminToken = claimed.body.token as string;

    // 3. Second claim must fail with 409
    const secondClaim = await request(app).post('/api/admin/bootstrap').send({
      password: 'AnotherAdminPassword2026!',
    });
    expect(secondClaim.status).toBe(409);

    // 4. Generate a new license code and update exchange rates
    const codesRes = await request(app)
      .post('/api/admin/codes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ count: 1, duration_days: 60, notes: 'Prueba API' });
    expect(codesRes.status).toBe(201);
    const newCode = codesRes.body.codes[0].code as string;

    const ratesRes = await request(app)
      .put('/api/admin/rates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rates: [{ currency: 'USD', rate_cup: 405 }] });
    expect(ratesRes.status).toBe(200);

    // Cache should be invalidated immediately on rate update
    const publicRates = await request(app).get('/api/public/rates');
    const usd = publicRates.body.find((r: { currency: string }) => r.currency === 'USD');
    expect(usd.rate_cup).toBe(405);

    // 5. Register vendor with new code, then suspend them via admin -> vendor JWT immediately blocked
    const reg = await request(app).post('/api/register').send({
      whatsapp: '57774433',
      owner_name: 'Vendedor Suspendible',
      password: 'PasswordValido2026!',
      store_name: 'Tienda Temporal',
      province_id: store.data.provinces[2].id,
      license_code: newCode,
    });
    expect(reg.status).toBe(201);
    const vendorToken = reg.body.token as string;
    const vendorId = reg.body.user.id as string;

    // Vendor cannot access admin dashboard
    const forbiddenAdmin = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${vendorToken}`);
    expect(forbiddenAdmin.status).toBe(403);

    // Admin suspends vendor
    const suspendRes = await request(app)
      .put(`/api/admin/user/${vendorId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ is_suspended: true });
    expect(suspendRes.status).toBe(200);

    // Existing vendor JWT is now rejected on next request
    const blockedMe = await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${vendorToken}`);
    expect(blockedMe.status).toBe(403);
  });
});
