import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { ProductGridSkeleton, StoreGridSkeleton } from '../components/Skeletons';
import { StoreCard } from '../components/StoreCard';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useFavorites } from '../hooks/useFavorites';
import type { Municipality, Product, Province, Store } from '../types';
import { apiFetch } from '../utils/api';
import { PRODUCT_CATEGORIES, normalizeProduct, plural } from '../utils/format';

const PAGE_LIMIT = 18;

const MarketplacePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { addItem } = useCart();
  const { notify } = useToast();
  const { favoriteIds, isFavorite, toggleFavorite } = useFavorites();

  const provinceId = searchParams.get('provincia') || 'all';
  const municipalityId = searchParams.get('municipio') || '';
  const viewParam = searchParams.get('vista');
  const view: 'products' | 'stores' | 'favorites' =
    viewParam === 'tiendas'
      ? 'stores'
      : viewParam === 'favoritos'
        ? 'favorites'
        : 'products';
  const category = searchParams.get('categoria') || '';
  const currency: 'cup' | 'usd' = searchParams.get('moneda') === 'usd' ? 'usd' : 'cup';
  const minPrice = searchParams.get('min') || '';
  const maxPrice = searchParams.get('max') || '';
  const urlQuery = searchParams.get('q') || '';

  const [queryInput, setQueryInput] = useState(urlQuery);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const updateParams = useCallback(
    (patch: Record<string, string | null>, replace = true) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace });
    },
    [searchParams, setSearchParams],
  );

  // Sync URL query -> input when navigating via links
  useEffect(() => {
    setQueryInput(urlQuery);
  }, [urlQuery]);

  // Debounce search input -> URL param (260ms)
  useEffect(() => {
    const trimmed = queryInput.trim();
    if (trimmed === urlQuery) return;
    const timer = window.setTimeout(() => {
      updateParams({ q: trimmed || null }, true);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [queryInput, urlQuery, updateParams]);

  // Load provinces + stores once (client cached)
  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<Province[]>('/public/provinces', { cacheTtlMs: 120_000 }),
      apiFetch<Store[]>('/public/stores', { cacheTtlMs: 30_000 }),
    ])
      .then(([provData, storeData]) => {
        if (!active) return;
        setProvinces(provData);
        setStores(storeData);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error cargando provincias.');
      });
    return () => {
      active = false;
    };
  }, []);

  // Load municipalities when province changes
  useEffect(() => {
    if (provinceId === 'all') {
      setMunicipalities([]);
      return;
    }
    let active = true;
    apiFetch<Municipality[]>(
      `/public/municipalities?province_id=${encodeURIComponent(provinceId)}`,
      { cacheTtlMs: 120_000 },
    )
      .then((list) => {
        if (active) setMunicipalities(list);
      })
      .catch(() => {
        if (active) setMunicipalities([]);
      });
    return () => {
      active = false;
    };
  }, [provinceId]);

  // Load products (with AbortController race-condition protection)
  const fetchProducts = useCallback(
    async (startOffset: number, append: boolean) => {
      if (view === 'stores') {
        setLoading(false);
        return;
      }
      if (view === 'favorites' && favoriteIds.length === 0) {
        setProducts([]);
        setTotalProducts(0);
        setLoading(false);
        return;
      }

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set('limit', String(PAGE_LIMIT));
        params.set('offset', String(startOffset));
        if (urlQuery) params.set('q', urlQuery);
        if (category) params.set('category', category);
        if (municipalityId && provinceId !== 'all') params.set('municipality', municipalityId);
        if (view === 'favorites') {
          params.set('ids', favoriteIds.join(','));
        }
        if (minPrice) params.set(currency === 'usd' ? 'minUsd' : 'minCup', minPrice);
        if (maxPrice) params.set(currency === 'usd' ? 'maxUsd' : 'maxCup', maxPrice);

        const endpoint =
          provinceId === 'all' || view === 'favorites'
            ? `/public/all-products?${params.toString()}`
            : `/public/products/province/${encodeURIComponent(provinceId)}?${params.toString()}`;

        const data = await apiFetch<
          Product[] | { items?: Partial<Product>[]; total?: number }
        >(endpoint, {
          signal: ctrl.signal,
        });

        const rawItems = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : [];
        const items = rawItems.map((p) => normalizeProduct(p));
        const total = Array.isArray(data)
          ? items.length
          : typeof data?.total === 'number'
            ? data.total
            : items.length;

        setProducts((prev) => (append ? [...prev, ...items] : items));
        setTotalProducts(total);
        setOffset(startOffset + items.length);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'No se pudieron cargar los productos.');
        if (!append) setProducts([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [view, favoriteIds, urlQuery, category, municipalityId, provinceId, minPrice, maxPrice, currency],
  );

  useEffect(() => {
    fetchProducts(0, false);
    return () => abortRef.current?.abort();
  }, [fetchProducts]);

  const filteredStores = useMemo(() => {
    const q = urlQuery.trim().toLowerCase();
    return stores.filter((s) => {
      if (provinceId !== 'all' && s.province_id !== provinceId) return false;
      if (municipalityId && s.municipality_id !== municipalityId) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.province_name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    });
  }, [stores, provinceId, municipalityId, urlQuery]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (provinceId !== 'all') n++;
    if (municipalityId) n++;
    if (category) n++;
    if (minPrice || maxPrice) n++;
    if (urlQuery) n++;
    return n;
  }, [provinceId, municipalityId, category, minPrice, maxPrice, urlQuery]);

  const resetFilters = useCallback(() => {
    setQueryInput('');
    setSearchParams({ vista: view === 'stores' ? 'tiendas' : 'productos' }, { replace: true });
  }, [setSearchParams, view]);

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

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Page Title & Segmented View Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            Explorar Mercado Cuba
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Filtra por provincia, municipio, categoría o rango de precios en CUP y USD.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Tipo de catálogo"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start md:self-auto"
        >
          {(
            [
              { id: 'products', param: 'productos', label: 'Productos' },
              { id: 'stores', param: 'tiendas', label: 'Tiendas' },
              {
                id: 'favorites',
                param: 'favoritos',
                label: `Favoritos (${favoriteIds.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => updateParams({ vista: tab.param }, false)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Primary Location Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search
              size={16}
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Buscar producto, categoría o tienda..."
              aria-label="Buscar producto o tienda"
              className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-700"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="province-select" className="sr-only">
              Provincia
            </label>
            <select
              id="province-select"
              value={provinceId}
              onChange={(e) =>
                updateParams({ provincia: e.target.value, municipio: null }, true)
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-sky-700"
            >
              <option value="all">Todas las provincias</option>
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {typeof p.store_count === 'number' && p.store_count > 0
                    ? ` (${p.store_count})`
                    : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="municipality-select" className="sr-only">
              Municipio
            </label>
            <select
              id="municipality-select"
              disabled={provinceId === 'all' || municipalities.length === 0}
              value={municipalityId}
              onChange={(e) => updateParams({ municipio: e.target.value || null }, true)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:border-sky-700"
            >
              <option value="">Todos los municipios</option>
              {municipalities.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`flex-1 h-10 px-3 rounded-lg border text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                showFilters
                  ? 'border-sky-700 bg-sky-50 text-sky-800'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>Precio</span>
            </button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                title="Limpiar filtros"
                aria-label="Limpiar todos los filtros"
                className="h-10 px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Interactive Category Tabs */}
        {view !== 'stores' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => updateParams({ categoria: null }, true)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                !category
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-950'
              }`}
            >
              Todas
            </button>
            {PRODUCT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  updateParams({ categoria: category === cat ? null : cat }, true)
                }
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-950'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Expandable Price Range Panel */}
        {showFilters && view !== 'stores' && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="currency-select" className="block text-xs font-medium text-slate-600 mb-1">
                Moneda
              </label>
              <select
                id="currency-select"
                value={currency}
                onChange={(e) => updateParams({ moneda: e.target.value }, true)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm bg-white"
              >
                <option value="cup">Pesos Cubanos (CUP)</option>
                <option value="usd">Dólares (USD)</option>
              </select>
            </div>
            <div>
              <label htmlFor="min-price" className="block text-xs font-medium text-slate-600 mb-1">
                Precio mínimo ({currency.toUpperCase()})
              </label>
              <input
                id="min-price"
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => updateParams({ min: e.target.value || null }, true)}
                placeholder="0"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="max-price" className="block text-xs font-medium text-slate-600 mb-1">
                Precio máximo ({currency.toUpperCase()})
              </label>
              <input
                id="max-price"
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => updateParams({ max: e.target.value || null }, true)}
                placeholder="Sin límite"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
        )}
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-mono tabular-nums">
          {view === 'stores'
            ? plural(filteredStores.length, 'tienda encontrada', 'tiendas encontradas')
            : plural(totalProducts, 'producto encontrado', 'productos encontrados')}
        </span>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-4"
        >
          <p className="text-sm text-rose-900">{error}</p>
          <button
            type="button"
            onClick={() => fetchProducts(0, false)}
            className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Results Grid */}
      {view === 'stores' ? (
        loading && stores.length === 0 ? (
          <StoreGridSkeleton count={6} />
        ) : filteredStores.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStores.map((s) => (
              <StoreCard key={s.id} store={s} />
            ))}
          </div>
        ) : (
          <div className="py-14 text-center bg-white border border-slate-200 rounded-xl space-y-2">
            <p className="font-display font-semibold text-slate-900">
              No hay tiendas con estos filtros
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm font-medium text-sky-700 hover:underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        )
      ) : loading ? (
        <ProductGridSkeleton count={6} />
      ) : products.length > 0 ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isFavorite={isFavorite(product.id)}
                onToggleFavorite={handleToggleFav}
                onSelect={setSelectedProduct}
                onAddToCart={handleAddToCart}
              />
            ))}
          </div>

          {offset < totalProducts && (
            <div className="pt-4 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => fetchProducts(offset, true)}
                className="px-6 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {loadingMore ? 'Cargando más...' : 'Cargar más productos'}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-14 text-center bg-white border border-slate-200 rounded-xl space-y-2">
          <p className="font-display font-semibold text-slate-900">
            {view === 'favorites'
              ? 'Todavía no tienes productos guardados en favoritos'
              : 'No se encontraron productos con estos filtros'}
          </p>
          <p className="text-sm text-slate-500">
            {view === 'favorites'
              ? 'Toca el corazón en cualquier producto para guardarlo aquí.'
              : 'Prueba ampliando la provincia o quitando el rango de precio.'}
          </p>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          )}
        </div>
      )}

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

export default MarketplacePage;
