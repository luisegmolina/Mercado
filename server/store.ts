import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type {
  AdminRecord,
  AuditLogRecord,
  ExchangeRateRecord,
  FeaturedPriceRecord,
  LicenseRecord,
  Municipality,
  ProductRecord,
  Province,
  SafeUser,
  StoreRecord,
  UserRecord,
} from './types';
import { createSlug, normalizePhone, type ProductFilters } from './utils';

const CUBAN_PROVINCES = [
  'Pinar del Río',
  'Artemisa',
  'La Habana',
  'Mayabeque',
  'Matanzas',
  'Cienfuegos',
  'Villa Clara',
  'Sancti Spíritus',
  'Ciego de Ávila',
  'Camagüey',
  'Las Tunas',
  'Holguín',
  'Granma',
  'Santiago de Cuba',
  'Guantánamo',
  'Isla de la Juventud',
] as const;

const CUBAN_MUNICIPALITIES: Record<string, string[]> = {
  'La Habana': [
    'Plaza de la Revolución',
    'Playa',
    'Centro Habana',
    'La Habana Vieja',
    'Cerro',
    'Diez de Octubre',
    'Boyeros',
    'Marianao',
    'Guanabacoa',
    'La Habana del Este',
  ],
  Matanzas: ['Matanzas', 'Cárdenas', 'Varadero', 'Colón', 'Jovellanos'],
  'Villa Clara': ['Santa Clara', 'Remedios', 'Caibarién', 'Placetas', 'Sagua la Grande'],
  'Santiago de Cuba': ['Santiago de Cuba', 'Palma Soriano', 'Contramaestre', 'Songo-La Maya'],
  Camagüey: ['Camagüey', 'Florida', 'Nuevitas', 'Guáimaro'],
  Holguín: ['Holguín', 'Banes', 'Gibara', 'Moa', 'Mayarí'],
  'Pinar del Río': ['Pinar del Río', 'Viñales', 'Consolación del Sur', 'San Luis'],
  'Sancti Spíritus': ['Sancti Spíritus', 'Trinidad', 'Cabaiguán', 'Yaguajay'],
  Cienfuegos: ['Cienfuegos', 'Cumanayagua', 'Cruces', 'Palmira'],
  'Las Tunas': ['Las Tunas', 'Puerto Padre', 'Jobabo'],
  'Ciego de Ávila': ['Ciego de Ávila', 'Morón', 'Chambas'],
  Granma: ['Bayamo', 'Manzanillo', 'Niquero'],
  Artemisa: ['Artemisa', 'San Antonio de los Baños', 'Mariel', 'Bauta'],
  Mayabeque: ['San José de las Lajas', 'Güines', 'Santa Cruz del Norte'],
  Guantánamo: ['Guantánamo', 'Baracoa', 'Maisí'],
  'Isla de la Juventud': ['Nueva Gerona'],
};

const IMG = {
  coffee: '/src/assets/images/product_cuban_coffee_1796175699105.jpg',
  solar: '/src/assets/images/product_solar_inverter_1796175699885.jpg',
  moped: '/src/assets/images/product_electric_moped_1796175701206.jpg',
  pantry: '/src/assets/images/product_tropical_pantry_1796175702724.jpg',
  airFryer: '/src/assets/images/product_air_fryer_1796175703189.jpg',
  guayabera: '/src/assets/images/product_artisan_guayabera_1796175703660.jpg',
};

export interface DataStore {
  provinces: Province[];
  municipalities: Municipality[];
  users: UserRecord[];
  stores: StoreRecord[];
  products: ProductRecord[];
  licenses: LicenseRecord[];
  exchangeRates: ExchangeRateRecord[];
  featuredPrices: FeaturedPriceRecord[];
  auditLogs: AuditLogRecord[];
  admin: AdminRecord | null;
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export class MarketplaceStore {
  public data: DataStore;

  constructor(initialAdminPass?: string) {
    this.data = this.createSeedData(initialAdminPass);
  }

  private createSeedData(initialAdminPass?: string): DataStore {
    const provinces: Province[] = CUBAN_PROVINCES.map((name, idx) => ({
      id: `prov-${String(idx + 1).padStart(2, '0')}`,
      name,
    }));

    const provByName = new Map(provinces.map((p) => [p.name, p]));
    const municipalities: Municipality[] = [];
    let munCounter = 1;
    for (const [provName, names] of Object.entries(CUBAN_MUNICIPALITIES)) {
      const prov = provByName.get(provName);
      if (!prov) continue;
      for (const name of names) {
        municipalities.push({
          id: `mun-${String(munCounter++).padStart(3, '0')}`,
          province_id: prov.id,
          province_name: prov.name,
          name,
        });
      }
    }

    const findMun = (name: string) => municipalities.find((m) => m.name === name) ?? null;

    const nowIso = new Date().toISOString();
    const supportWhatsapp = normalizePhone(process.env.ADMIN_SUPPORT_WHATSAPP || '18063168743');

    // Only create pre-seeded admin if SUPER_ADMIN_PASS is provided via env var;
    // otherwise the first-run admin claim endpoint allows secure one-time setup.
    const admin: AdminRecord | null =
      initialAdminPass && initialAdminPass.trim().length >= 10
        ? {
            id: 'admin-root',
            password_hash: bcrypt.hashSync(initialAdminPass.trim(), 10),
            support_whatsapp: supportWhatsapp,
            password_changed_at: nowIso,
            created_at: nowIso,
          }
        : null;

    // Seeded showcase vendors (accounts without plaintext demo passwords in code;
    // new vendors register freely via active license codes like MC-CUBA-2026)
    const dummyHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 8);

    const users: UserRecord[] = [
      {
        id: 'usr-habana-cafe',
        whatsapp: '5352481920',
        owner_name: 'Carlos Manuel Díaz',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(3),
        created_at: hoursAgo(420),
      },
      {
        id: 'usr-energia-habana',
        whatsapp: '5353810422',
        owner_name: 'Yanet Morales Pérez',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(5),
        created_at: hoursAgo(360),
      },
      {
        id: 'usr-motos-matanzas',
        whatsapp: '5354128831',
        owner_name: 'Alejandro Valdés',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(12),
        created_at: hoursAgo(300),
      },
      {
        id: 'usr-despensa-santa-clara',
        whatsapp: '5358901244',
        owner_name: 'Dayana Rodríguez',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(8),
        created_at: hoursAgo(260),
      },
      {
        id: 'usr-hogar-santiago',
        whatsapp: '5356742091',
        owner_name: 'Ernesto Castellanos',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(18),
        created_at: hoursAgo(210),
      },
      {
        id: 'usr-lino-trinidad',
        whatsapp: '5355317740',
        owner_name: 'Sofía Hernández',
        password_hash: dummyHash,
        is_active: true,
        is_suspended: false,
        must_reset_password: false,
        last_login_at: hoursAgo(6),
        created_at: hoursAgo(190),
      },
    ];

    const provHabana = provByName.get('La Habana')!;
    const provMatanzas = provByName.get('Matanzas')!;
    const provVillaClara = provByName.get('Villa Clara')!;
    const provSantiago = provByName.get('Santiago de Cuba')!;
    const provSancti = provByName.get('Sancti Spíritus')!;

    const munPlaza = findMun('Plaza de la Revolución');
    const munPlaya = findMun('Playa');
    const munVaradero = findMun('Varadero');
    const munSantaClara = findMun('Santa Clara');
    const munSantiago = findMun('Santiago de Cuba');
    const munTrinidad = findMun('Trinidad');

    const stores: StoreRecord[] = [
      {
        id: 'store-finca-habana',
        owner_id: 'usr-habana-cafe',
        name: 'Tostadero Finca La Habana',
        slug: 'finca-la-habana',
        whatsapp: '5352481920',
        description:
          'Café cubano de altura tostado cada semana en Vedado, cafeteras italianas y repuestos originales. Entregas en toda La Habana en menos de 24 horas.',
        address: 'Calle 23 e/ L y M, Vedado, Plaza de la Revolución',
        schedule: 'Lun–Sáb 8:30 AM – 6:30 PM',
        logo_url: IMG.coffee,
        cover_url: '/hero-habana.jpg',
        province_id: provHabana.id,
        province_name: provHabana.name,
        municipality_id: munPlaza?.id ?? null,
        municipality_name: munPlaza?.name ?? null,
        is_active: true,
        is_verified: true,
        created_at: hoursAgo(400),
        updated_at: hoursAgo(2),
      },
      {
        id: 'store-volt-cuba',
        owner_id: 'usr-energia-habana',
        name: 'VoltCuba Energía Solar',
        slug: 'voltcuba-energia',
        whatsapp: '5353810422',
        description:
          'Estaciones portátiles de litio LiFePO4, inversores de onda pura, paneles solares y protección eléctrica con garantía escrita de 6 meses.',
        address: '5ta Avenida y 42, Miramar, Playa',
        schedule: 'Lun–Sáb 9:00 AM – 6:00 PM',
        logo_url: IMG.solar,
        cover_url: '/hero-malecon.jpg',
        province_id: provHabana.id,
        province_name: provHabana.name,
        municipality_id: munPlaya?.id ?? null,
        municipality_name: munPlaya?.name ?? null,
        is_active: true,
        is_verified: true,
        created_at: hoursAgo(350),
        updated_at: hoursAgo(4),
      },
      {
        id: 'store-movilidad-matanzas',
        owner_id: 'usr-motos-matanzas',
        name: 'Movilidad Eléctrica Matanzas',
        slug: 'movilidad-matanzas',
        whatsapp: '5354128831',
        description:
          'Motos eléctricas de litio, baterías de respaldo, cargadores inteligentes y piezas originales con servicio técnico en Matanzas y Varadero.',
        address: 'Calzada General Betancourt #142, Matanzas',
        schedule: 'Lun–Vie 9:00 AM – 5:30 PM · Sáb 9:00 AM – 2:00 PM',
        logo_url: IMG.moped,
        cover_url: '/hero-varadero.jpg',
        province_id: provMatanzas.id,
        province_name: provMatanzas.name,
        municipality_id: munVaradero?.id ?? null,
        municipality_name: munVaradero?.name ?? null,
        is_active: true,
        is_verified: true,
        created_at: hoursAgo(290),
        updated_at: hoursAgo(6),
      },
      {
        id: 'store-despensa-central',
        owner_id: 'usr-despensa-santa-clara',
        name: 'Despensa Santa Clara',
        slug: 'despensa-santa-clara',
        whatsapp: '5358901244',
        description:
          'Alimentos seleccionados, aceite de oliva extra virgen, miel pura de abeja, especias frescas y combos familiares con mensajería a domicilio.',
        address: 'Calle Independencia #88, Santa Clara',
        schedule: 'Todos los días 8:00 AM – 7:00 PM',
        logo_url: IMG.pantry,
        cover_url: '/hero-vinales.jpg',
        province_id: provVillaClara.id,
        province_name: provVillaClara.name,
        municipality_id: munSantaClara?.id ?? null,
        municipality_name: munSantaClara?.name ?? null,
        is_active: true,
        is_verified: true,
        created_at: hoursAgo(250),
        updated_at: hoursAgo(3),
      },
      {
        id: 'store-electro-oriente',
        owner_id: 'usr-hogar-santiago',
        name: 'ElectroHogar Oriente',
        slug: 'electrohogar-oriente',
        whatsapp: '5356742091',
        description:
          'Electrodomésticos modernos de bajo consumo para la cocina y el hogar: freidoras de aire, ollas multipropósito, ventiladores recargables y split.',
        address: 'Calle Enramadas #315, Santiago de Cuba',
        schedule: 'Lun–Sáb 9:00 AM – 5:00 PM',
        logo_url: IMG.airFryer,
        cover_url: '/hero-capitolio.jpg',
        province_id: provSantiago.id,
        province_name: provSantiago.name,
        municipality_id: munSantiago?.id ?? null,
        municipality_name: munSantiago?.name ?? null,
        is_active: true,
        is_verified: false,
        created_at: hoursAgo(200),
        updated_at: hoursAgo(9),
      },
      {
        id: 'store-atelier-trinidad',
        owner_id: 'usr-lino-trinidad',
        name: 'Atelier Lino Trinidad',
        slug: 'atelier-lino-trinidad',
        whatsapp: '5355317740',
        description:
          'Guayaberas 100% lino confeccionadas a mano, calzado de piel artesanal y ropa fresca para el clima tropical. Envíos a todo el país.',
        address: 'Calle Simón Bolívar #54, Centro Histórico, Trinidad',
        schedule: 'Mar–Dom 9:30 AM – 6:30 PM',
        logo_url: IMG.guayabera,
        cover_url: '/hero-trinidad.jpg',
        province_id: provSancti.id,
        province_name: provSancti.name,
        municipality_id: munTrinidad?.id ?? null,
        municipality_name: munTrinidad?.name ?? null,
        is_active: true,
        is_verified: true,
        created_at: hoursAgo(180),
        updated_at: hoursAgo(5),
      },
    ];

    const products: ProductRecord[] = [
      {
        id: 'prod-001',
        store_id: 'store-finca-habana',
        name: 'Café Cubano Tueste Oscuro 500g + Cafetera 6 Tazas',
        description:
          'Grano arábica 100% seleccionado de la Sierra Maestra, molido fino para cafetera italiana, acompañado de cafetera de aluminio pulido de 6 tazas.',
        price_cup: 14500,
        price_usd: 36,
        category: 'Alimentos',
        stock: 18,
        images: [IMG.coffee],
        featured_until: daysFromNow(14),
        created_at: hoursAgo(36),
        updated_at: hoursAgo(2),
      },
      {
        id: 'prod-002',
        store_id: 'store-volt-cuba',
        name: 'Estación de Energía Portátil VoltX 1000W LiFePO4',
        description:
          'Batería de fosfato de hierro y litio de 1024Wh con salida pura 110V, puertos USB-C PD 100W y carga solar rápida. Ideal para refrigerador, router y ventiladores.',
        price_cup: 255000,
        price_usd: 640,
        category: 'Electrodomésticos',
        stock: 6,
        images: [IMG.solar],
        featured_until: daysFromNow(21),
        created_at: hoursAgo(48),
        updated_at: hoursAgo(4),
      },
      {
        id: 'prod-003',
        store_id: 'store-movilidad-matanzas',
        name: 'Moto Eléctrica Urbana Azul Mate 1500W Litio',
        description:
          'Autonomía real de 75 km por carga, batería de litio extraíble 72V 28Ah, freno de disco delantero hidráulico, alarma inteligente y tablero digital LED.',
        price_cup: 520000,
        price_usd: 1320,
        category: 'Motos',
        stock: 3,
        images: [IMG.moped],
        featured_until: daysFromNow(10),
        created_at: hoursAgo(60),
        updated_at: hoursAgo(6),
      },
      {
        id: 'prod-004',
        store_id: 'store-despensa-central',
        name: 'Caja Despensa Cubana: Aceite de Oliva + Miel Pura + Especias',
        description:
          'Incluye botella de 500ml de aceite de oliva extra virgen prensado en frío, tarro de miel floral artesanal de 350g, comino molido y orégano seco.',
        price_cup: 11200,
        price_usd: 28,
        category: 'Alimentos',
        stock: 24,
        images: [IMG.pantry],
        featured_until: daysFromNow(7),
        created_at: hoursAgo(24),
        updated_at: hoursAgo(3),
      },
      {
        id: 'prod-005',
        store_id: 'store-electro-oriente',
        name: 'Freidora de Aire Digital Acero Inoxidable 6.5L',
        description:
          'Panel táctil con 8 programas automáticos, cesta antiadherente desmontable apta para lavavajillas y circulación rápida de aire caliente 110V.',
        price_cup: 39500,
        price_usd: 98,
        category: 'Electrodomésticos',
        stock: 9,
        images: [IMG.airFryer],
        featured_until: daysFromNow(12),
        created_at: hoursAgo(40),
        updated_at: hoursAgo(5),
      },
      {
        id: 'prod-006',
        store_id: 'store-atelier-trinidad',
        name: 'Guayabera Presidencial de Lino Blanco + Sandalias de Piel',
        description:
          'Confección tradicional de cuatro bolsillos y alforzas finas en lino transpirable talla S a XXL, combinada con sandalias cosidas a mano en piel vacuna.',
        price_cup: 26000,
        price_usd: 65,
        category: 'Ropa y calzado',
        stock: 11,
        images: [IMG.guayabera],
        featured_until: daysFromNow(9),
        created_at: hoursAgo(30),
        updated_at: hoursAgo(5),
      },
      {
        id: 'prod-007',
        store_id: 'store-finca-habana',
        name: 'Bolsa Café Molido Finca La Habana 1kg (Tueste Medio)',
        description:
          'Bolsa con válvula desgasificadora para conservar el aroma recién tostado. Notas suaves de cacao y caramelo, ideal para espresso y colador de tela.',
        price_cup: 8400,
        price_usd: 21,
        category: 'Bebidas',
        stock: 35,
        images: [IMG.coffee],
        featured_until: null,
        created_at: hoursAgo(72),
        updated_at: hoursAgo(10),
      },
      {
        id: 'prod-008',
        store_id: 'store-volt-cuba',
        name: 'Mini UPS Respaldo para Router Wi-Fi y Nauta Hogar 12h',
        description:
          'Mantiene tu módem, router y teléfono inalámbrico encendidos sin cortes durante apagones. Conmutación automática en 0ms y salida USB para celulares.',
        price_cup: 18500,
        price_usd: 46,
        category: 'Celulares',
        stock: 15,
        images: [IMG.solar],
        featured_until: null,
        created_at: hoursAgo(90),
        updated_at: hoursAgo(14),
      },
      {
        id: 'prod-009',
        store_id: 'store-despensa-central',
        name: 'Miel Floral Pura de Abeja Oro de Cuba (750g)',
        description:
          'Cosecha artesanal sin azúcar añadida ni conservantes, envasada en frasco de vidrio sellado al vacío.',
        price_cup: 3200,
        price_usd: 8,
        category: 'Alimentos',
        stock: 42,
        images: [IMG.pantry],
        featured_until: null,
        created_at: hoursAgo(110),
        updated_at: hoursAgo(18),
      },
      {
        id: 'prod-010',
        store_id: 'store-electro-oriente',
        name: 'Olla Reina Eléctrica Multifunción 6L Acero Cepillado',
        description:
          'Cocción rápida a presión de bajo consumo, 12 programas preestablecidos para frijoles, arroz, carnes y sopas. Incluye taza medidora y sello extra.',
        price_cup: 34000,
        price_usd: 85,
        category: 'Hogar',
        stock: 4,
        images: [IMG.airFryer],
        featured_until: null,
        created_at: hoursAgo(120),
        updated_at: hoursAgo(20),
      },
      {
        id: 'prod-011',
        store_id: 'store-movilidad-matanzas',
        name: 'Cargador Inteligente 72V 5A para Batería de Litio',
        description:
          'Corte automático al llegar al 100%, ventilador silencioso de aluminio y protección contra picos de voltaje.',
        price_cup: 21500,
        price_usd: 54,
        category: 'Motos',
        stock: 12,
        images: [IMG.moped],
        featured_until: null,
        created_at: hoursAgo(140),
        updated_at: hoursAgo(22),
      },
      {
        id: 'prod-012',
        store_id: 'store-atelier-trinidad',
        name: 'Camisa de Lino Manga Corta Cuello Mao',
        description:
          'Corte relajado en lino natural prelavado que no encoge. Disponible en blanco hueso, azul cielo y arena.',
        price_cup: 13600,
        price_usd: 34,
        category: 'Ropa y calzado',
        stock: 16,
        images: [IMG.guayabera],
        featured_until: null,
        created_at: hoursAgo(150),
        updated_at: hoursAgo(25),
      },
    ];

    const licenses: LicenseRecord[] = [
      ...stores.map((s, idx) => ({
        id: `lic-used-${idx + 1}`,
        code: `MC-ACTIVA-00${idx + 1}`,
        duration_days: 365,
        status: 'used' as const,
        store_id: s.id,
        store_name: s.name,
        activated_at: s.created_at,
        expires_at: daysFromNow(300),
        notes: 'Licencia anual activa',
        created_at: s.created_at,
      })),
      {
        id: 'lic-open-1',
        code: 'MC-CUBA-2026',
        duration_days: 90,
        status: 'active',
        store_id: null,
        store_name: null,
        activated_at: null,
        expires_at: null,
        notes: 'Licencia promocional disponible para registro de nueva tienda',
        created_at: hoursAgo(10),
      },
      {
        id: 'lic-open-2',
        code: 'MC-TIENDA-VIP',
        duration_days: 180,
        status: 'active',
        store_id: null,
        store_name: null,
        activated_at: null,
        expires_at: null,
        notes: 'Licencia semestral disponible',
        created_at: hoursAgo(8),
      },
    ];

    const exchangeRates: ExchangeRateRecord[] = [
      { currency: 'USD', rate_cup: 398, source: 'elTOQUE', updated_at: hoursAgo(1) },
      { currency: 'EUR', rate_cup: 418, source: 'elTOQUE', updated_at: hoursAgo(1) },
      { currency: 'MLC', rate_cup: 305, source: 'elTOQUE', updated_at: hoursAgo(1) },
      { currency: 'ZELLE', rate_cup: 394, source: 'manual', updated_at: hoursAgo(2) },
      { currency: 'CAD', rate_cup: 272, source: 'manual', updated_at: hoursAgo(4) },
      { currency: 'MXN', rate_cup: 20.5, source: 'manual', updated_at: hoursAgo(4) },
      { currency: 'CLA', rate_cup: 382, source: 'manual', updated_at: hoursAgo(3) },
    ];

    const featuredPrices: FeaturedPriceRecord[] = [
      { duration_days: 3, price_cup: 1500, price_usd: 4, updated_at: hoursAgo(48) },
      { duration_days: 7, price_cup: 3000, price_usd: 8, updated_at: hoursAgo(48) },
      { duration_days: 30, price_cup: 9500, price_usd: 25, updated_at: hoursAgo(48) },
    ];

    const auditLogs: AuditLogRecord[] = [
      {
        id: 'audit-1',
        actor_type: 'admin',
        actor_id: 'admin-root',
        action: 'verify_store',
        target_type: 'store',
        target_id: 'store-finca-habana',
        details: { store: 'Tostadero Finca La Habana', verified: true },
        created_at: hoursAgo(24),
      },
      {
        id: 'audit-2',
        actor_type: 'admin',
        actor_id: 'admin-root',
        action: 'update_rates',
        target_type: 'exchange_rates',
        target_id: null,
        details: { source: 'elTOQUE', currencies: ['USD', 'EUR', 'MLC'] },
        created_at: hoursAgo(1),
      },
    ];

    return {
      provinces,
      municipalities,
      users,
      stores,
      products,
      licenses,
      exchangeRates,
      featuredPrices,
      auditLogs,
      admin,
    };
  }

  public getSafeUser(u: UserRecord): SafeUser {
    const { password_hash: _ignored, ...safe } = u;
    return safe;
  }

  public isStoreLicensedAndActive(store: StoreRecord): boolean {
    if (!store.is_active) return false;
    const owner = this.data.users.find((u) => u.id === store.owner_id);
    if (owner && (owner.is_suspended || !owner.is_active)) return false;
    const now = Date.now();
    return this.data.licenses.some(
      (l) =>
        l.store_id === store.id &&
        l.status === 'used' &&
        (!l.expires_at || new Date(l.expires_at).getTime() > now),
    );
  }

  public getPublicStores(): (StoreRecord & { product_count: number })[] {
    return this.data.stores
      .filter((s) => this.isStoreLicensedAndActive(s))
      .map((s) => ({
        ...s,
        product_count: this.data.products.filter((p) => p.store_id === s.id).length,
      }))
      .sort((a, b) => Number(b.is_verified) - Number(a.is_verified) || a.name.localeCompare(b.name, 'es'));
  }

  public enrichProduct(p: ProductRecord): ProductRecord {
    const store = this.data.stores.find((s) => s.id === p.store_id);
    return {
      ...p,
      store_name: store?.name,
      store_slug: store?.slug,
      store_whatsapp: store?.whatsapp,
      store_verified: store?.is_verified ?? false,
      province_id: store?.province_id,
      province_name: store?.province_name,
      municipality_id: store?.municipality_id ?? null,
      municipality_name: store?.municipality_name ?? null,
    };
  }

  public queryPublicProducts(opts: {
    provinceId?: string;
    filters: ProductFilters;
    limit: number;
    offset: number;
  }): { items: ProductRecord[]; total: number } {
    const activeStores = new Map(
      this.data.stores.filter((s) => this.isStoreLicensedAndActive(s)).map((s) => [s.id, s]),
    );

    const { provinceId, filters, limit, offset } = opts;
    const now = Date.now();
    const qNorm = filters.q
      ? filters.q
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
      : '';

    const matched = this.data.products
      .filter((p) => {
        const store = activeStores.get(p.store_id);
        if (!store) return false;
        if (provinceId && store.province_id !== provinceId) return false;
        if (filters.municipalityId && store.municipality_id !== filters.municipalityId) return false;
        if (filters.category && p.category.toLowerCase() !== filters.category.toLowerCase()) {
          return false;
        }
        if (filters.ids && filters.ids.length > 0 && !filters.ids.includes(p.id)) {
          return false;
        }
        if (filters.onlyFeatured) {
          if (!p.featured_until || new Date(p.featured_until).getTime() <= now) return false;
        }
        if (filters.minCup !== undefined && (p.price_cup === null || p.price_cup < filters.minCup)) {
          return false;
        }
        if (filters.maxCup !== undefined && (p.price_cup === null || p.price_cup > filters.maxCup)) {
          return false;
        }
        if (filters.minUsd !== undefined && (p.price_usd === null || p.price_usd < filters.minUsd)) {
          return false;
        }
        if (filters.maxUsd !== undefined && (p.price_usd === null || p.price_usd > filters.maxUsd)) {
          return false;
        }
        if (qNorm) {
          const haystack = `${p.name} ${p.description} ${p.category} ${store.name} ${store.province_name} ${store.municipality_name ?? ''}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          if (!haystack.includes(qNorm)) return false;
        }
        return true;
      })
      .map((p) => this.enrichProduct(p))
      .sort((a, b) => {
        const aFeat = a.featured_until && new Date(a.featured_until).getTime() > now ? 1 : 0;
        const bFeat = b.featured_until && new Date(b.featured_until).getTime() > now ? 1 : 0;
        if (bFeat !== aFeat) return bFeat - aFeat;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    return {
      items: matched.slice(offset, offset + limit),
      total: matched.length,
    };
  }

  public addAudit(entry: Omit<AuditLogRecord, 'id' | 'created_at'>): void {
    this.data.auditLogs.unshift({
      ...entry,
      id: `audit-${crypto.randomUUID()}`,
      created_at: new Date().toISOString(),
    });
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs.length = 500;
    }
  }

  public generateUniqueSlug(name: string): string {
    const base = createSlug(name) || `tienda-${Date.now()}`;
    if (!this.data.stores.some((s) => s.slug === base)) return base;
    let i = 2;
    while (this.data.stores.some((s) => s.slug === `${base}-${i}`)) {
      i += 1;
    }
    return `${base}-${i}`;
  }
}
