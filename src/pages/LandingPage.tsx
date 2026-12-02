import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { SafeImage } from '../components/SafeImage';
import { ProductGridSkeleton, StoreGridSkeleton } from '../components/Skeletons';
import { StoreCard } from '../components/StoreCard';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useFavorites } from '../hooks/useFavorites';
import type { Product, Store } from '../types';
import { apiFetch } from '../utils/api';
import { HERO_IMAGES, normalizeProduct, plural } from '../utils/format';

interface LandingResponse {
  featured: Product[];
  stores: Store[];
  products: number;
  covers: Record<string, string>;
}

interface RawLandingPayload {
  featured?: unknown;
  stores?: unknown;
  products?: unknown;
  covers?: Record<string, string>;
}

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { addItem, openCart } = useCart();
  const { notify } = useToast();
  const { isFavorite, toggleFavorite } = useFavorites();

  const [data, setData] = useState<LandingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [storeFilter, setStoreFilter] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const hero = useMemo(() => {
    const dayIdx = new Date().getDate() % HERO_IMAGES.length;
    return HERO_IMAGES[dayIdx];
  }, []);

  const loadLanding = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [landingRaw, storesRaw] = await Promise.all([
        apiFetch<RawLandingPayload>('/public/landing', { cacheTtlMs: 30_000 }),
        apiFetch<Store[]>('/public/stores', { cacheTtlMs: 30_000 }).catch(() => null),
      ]);

      const rawFeatured = Array.isArray(landingRaw?.featured) ? landingRaw.featured : [];
      const featured = rawFeatured.map((p) => normalizeProduct(p as Partial<Product>));
      const stores = Array.isArray(landingRaw?.stores)
        ? (landingRaw.stores as Store[])
        : Array.isArray(storesRaw)
          ? storesRaw
          : [];
      const productsCount =
        landingRaw?.products !== undefined && landingRaw?.products !== null
          ? Number(landingRaw.products) || 0
          : featured.length;

      setData({
        featured,
        stores,
        products: productsCount,
        covers: landingRaw?.covers && typeof landingRaw.covers === 'object' ? landingRaw.covers : {},
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLanding();
  }, [loadLanding]);

  const handleHeroSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const q = searchTerm.trim();
      if (!q) {
        navigate('/explorar');
        return;
      }
      const storesList = Array.isArray(data?.stores) ? data.stores : [];
      const slugMatch = storesList.find(
        (s) =>
          (s.slug || '').toLowerCase() === q.toLowerCase() ||
          (s.name || '').toLowerCase() === q.toLowerCase(),
      );
      if (slugMatch) {
        navigate(`/${slugMatch.slug}`);
        return;
      }
      navigate(`/explorar?provincia=all&vista=productos&q=${encodeURIComponent(q)}`);
    },
    [searchTerm, data, navigate],
  );

  const handleAddToCart = useCallback(
    (product: Product, qty = 1) => {
      addItem(product, qty);
      notify(`Agregado: ${product.name}`, 'success');
    },
    [addItem, notify],
  );

  const handleToggleFav = useCallback(
    (id: string) => {
      const added = toggleFavorite(id);
      notify(added ? 'Guardado en favoritos' : 'Eliminado de favoritos', 'info');
    },
    [toggleFavorite, notify],
  );

  const filteredStores = useMemo(() => {
    const list = Array.isArray(data?.stores) ? data.stores : [];
    const q = storeFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.province_name || '').toLowerCase().includes(q) ||
        (s.municipality_name ?? '').toLowerCase().includes(q),
    );
  }, [data?.stores, storeFilter]);

  return (
    <main className="min-h-screen">
      {/* Section 1: Storefront Split Hero */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="text-sm font-medium text-sky-700">
                  Catálogo nacional · 16 provincias de Cuba
                </p>
                <h1 className="font-display font-extrabold text-slate-950 tracking-tight leading-[1.08] text-[clamp(2.25rem,4vw,3.5rem)]">
                  Compra y vende directo en toda Cuba
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Encuentra alimentos, electrodomésticos, motos eléctricas y moda de tiendas reales con precios en CUP y USD. Arma tu pedido y cierra directo por WhatsApp, sin intermediarios.
                </p>
              </div>

              <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
                <label htmlFor="hero-search" className="sr-only">
                  Buscar productos o tiendas
                </label>
                <div className="relative flex-1">
                  <Search
                    size={18}
                    aria-hidden="true"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="hero-search"
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar café, inversor, moto eléctrica o tienda..."
                    className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-700 focus:ring-2 focus:ring-sky-700/15"
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Buscar
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-5 pt-1 text-sm">
                <Link
                  to="/explorar"
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-sky-700 transition-colors"
                >
                  <span>Explorar por provincia</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <Link
                  to="/register"
                  className="font-medium text-slate-600 hover:text-slate-950 transition-colors"
                >
                  Abrir mi tienda
                </Link>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={openCart}
                  className="font-medium text-slate-600 hover:text-slate-950 transition-colors cursor-pointer"
                >
                  Ver mi pedido
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden bg-slate-200 aspect-[16/10] lg:aspect-auto lg:h-full min-h-[260px]">
                <SafeImage
                  src={hero.src}
                  alt={`Mercado Cuba — ${hero.label}`}
                  priority
                  width={1200}
                  className="w-full h-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent"
                />
                <p className="absolute bottom-4 left-5 text-xs font-medium text-white/90">
                  {hero.label}
                </p>
              </div>
            </div>
          </div>

          {/* Clean Full-Width Marketplace Summary Row */}
          <div className="mt-10 pt-6 border-t border-slate-100 grid grid-cols-2 md:grid-cols-4 gap-6">
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-950">
                {data ? data.stores.length : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Tiendas activas con licencia</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-950">
                {data ? data.products : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Productos publicados hoy</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-950">16</p>
              <p className="text-xs text-slate-500 mt-0.5">Provincias cubiertas</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-bold text-slate-950">0%</p>
              <p className="text-xs text-slate-500 mt-0.5">Comisión por venta en WhatsApp</p>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-16">
        {error && (
          <div
            role="alert"
            className="p-5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <p className="text-sm font-medium text-rose-900">{error}</p>
            <button
              type="button"
              onClick={loadLanding}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Section 2: Featured Products */}
        <section aria-labelledby="featured-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 id="featured-heading" className="font-display text-2xl font-bold text-slate-950">
                Productos destacados
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Artículos disponibles ahora en tiendas activas con precios actualizados en CUP y USD.
              </p>
            </div>
            <Link
              to="/explorar?provincia=all&vista=productos"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap"
            >
              <span>Ver todo el catálogo</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <ProductGridSkeleton count={6} />
          ) : data && data.featured.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {data.featured.slice(0, 6).map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isFavorite={isFavorite(product.id)}
                  onToggleFavorite={handleToggleFav}
                  onSelect={setSelectedProduct}
                  onAddToCart={handleAddToCart}
                  priorityImage={index < 3}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              No hay productos destacados en este momento.
            </p>
          )}
        </section>

        {/* Section 3: Active Cuban Stores */}
        <section id="tiendas-en-el-mercado" aria-labelledby="stores-heading" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 id="stores-heading" className="font-display text-2xl font-bold text-slate-950">
                Tiendas en el mercado
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {data
                  ? `${plural(filteredStores.length, 'tienda disponible', 'tiendas disponibles')} · Contacto directo con cada negocio`
                  : 'Cargando directorio de tiendas...'}
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search
                size={16}
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                placeholder="Filtrar por nombre o provincia..."
                aria-label="Filtrar tiendas por nombre o provincia"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-700"
              />
            </div>
          </div>

          {loading ? (
            <StoreGridSkeleton count={6} />
          ) : filteredStores.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStores.map((store) => (
                <StoreCard key={store.id} store={store} coverUrl={data?.covers[store.id]} />
              ))}
            </div>
          ) : (
            <div className="py-12 text-center bg-white border border-slate-200 rounded-xl space-y-2">
              <p className="text-sm font-semibold text-slate-900">
                No encontramos tiendas para "{storeFilter}"
              </p>
              <button
                type="button"
                onClick={() => setStoreFilter('')}
                className="text-sm font-medium text-sky-700 hover:underline cursor-pointer"
              >
                Mostrar todas las tiendas
              </button>
            </div>
          )}
        </section>
      </div>

      <ProductDetailModal
        product={selectedProduct}
        isFavorite={selectedProduct ? isFavorite(selectedProduct.id) : false}
        onToggleFavorite={handleToggleFav}
        onAddToCart={handleAddToCart}
        onClose={() => setSelectedProduct(null)}
      />
    </main>
  );
};

export default LandingPage;
