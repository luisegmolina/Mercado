import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  MapPin,
  MessageCircle,
  Search,
  Share2,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { SafeImage } from '../components/SafeImage';
import { ProductGridSkeleton } from '../components/Skeletons';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useFavorites } from '../hooks/useFavorites';
import type { Product, Store } from '../types';
import { apiFetch } from '../utils/api';
import { cleanName, formatPhone, normalizeProduct, plural, waLink } from '../utils/format';

interface StoreResponse {
  store?: Store;
  products?: Partial<Product>[];
}

const StorePage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();
  const { notify } = useToast();
  const { isFavorite, toggleFavorite } = useFavorites();

  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  useEffect(() => {
    if (!slug) return;
    let mounted = true;
    setLoading(true);
    setNotFound(false);

    apiFetch<StoreResponse & Partial<Store>>(`/store/${encodeURIComponent(slug)}`, {
      cacheTtlMs: 20_000,
    })
      .then((res) => {
        if (!mounted) return;
        const resolvedStore = (res.store ?? (res.id ? res : null)) as Store | null;
        if (!resolvedStore) {
          setNotFound(true);
          return;
        }
        const resolvedProducts = Array.isArray(res.products)
          ? res.products.map((p) => normalizeProduct(p))
          : [];
        setStore(resolvedStore);
        setProducts(resolvedProducts);
        document.title = `${resolvedStore.name} | Mercado Cuba`;
      })
      .catch(() => {
        if (mounted) setNotFound(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      document.title = 'Mercado Cuba | Compra y vende en toda Cuba';
    };
  }, [slug]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, activeCategory, search]);

  const handleShare = useCallback(async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      notify('Enlace de la tienda copiado', 'success');
    } catch {
      notify('No se pudo copiar automáticamente el enlace', 'info');
    }
  }, [notify]);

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

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="h-52 rounded-2xl bg-slate-200 animate-pulse" />
        <ProductGridSkeleton count={6} />
      </main>
    );
  }

  if (notFound || !store) {
    return (
      <main className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-950">Tienda no encontrada</h1>
        <p className="text-sm text-slate-600">
          Esta tienda no existe o se encuentra temporalmente inactiva.
        </p>
        <Link
          to="/explorar"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800"
        >
          <ArrowLeft size={16} />
          <span>Volver al catálogo</span>
        </Link>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/explorar?vista=tiendas"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-950"
        >
          <ArrowLeft size={16} />
          <span>Todas las tiendas</span>
        </Link>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Share2 size={14} />
          <span>Compartir enlace</span>
        </button>
      </div>

      {/* Storefront Header Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="relative h-48 sm:h-60 bg-slate-900">
          <SafeImage
            src={store.cover_url || store.logo_url || '/hero-habana.jpg'}
            alt={cleanName(store.name)}
            priority
            width={1200}
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent"
          />
          <div className="absolute bottom-5 left-6 right-6 text-white space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                {cleanName(store.name)}
              </h1>
              {store.is_verified && (
                <BadgeCheck size={22} className="text-sky-300 shrink-0" aria-label="Tienda verificada" />
              )}
            </div>
            <p className="text-sm text-slate-200">
              {store.province_name}
              {store.municipality_name ? ` · ${store.municipality_name}` : ''}
              {' · '}
              {plural(products.length, 'producto', 'productos')}
            </p>
          </div>
        </div>

        <div className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            {store.description && (
              <p className="text-sm text-slate-700 leading-relaxed">{store.description}</p>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-500">
              {store.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} className="text-slate-400 shrink-0" />
                  {store.address}
                </span>
              )}
              {store.schedule && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={14} className="text-slate-400 shrink-0" />
                  {store.schedule}
                </span>
              )}
            </div>
          </div>

          <a
            href={waLink(
              store.whatsapp,
              `Hola ${store.name}, encontré su tienda en Mercado Cuba y quiero consultar un pedido.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle size={17} aria-hidden="true" />
            <span>WhatsApp {formatPhone(store.whatsapp)}</span>
          </a>
        </div>
      </section>

      {/* Store Catalog Filters */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCategory('')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                !activeCategory
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-950'
              }`}
            >
              Todos ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(activeCategory === cat ? '' : cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-950'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              size={15}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en esta tienda..."
              aria-label="Buscar producto en esta tienda"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-sky-700"
            />
          </div>
        </div>

        {filteredProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => (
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
        ) : (
          <div className="py-12 text-center bg-white border border-slate-200 rounded-xl text-sm text-slate-500">
            No se encontraron productos en esta tienda con tu búsqueda actual.
          </div>
        )}
      </section>

      <ProductDetailModal
        product={selectedProduct}
        store={store}
        isFavorite={selectedProduct ? isFavorite(selectedProduct.id) : false}
        onToggleFavorite={handleToggleFav}
        onAddToCart={handleAddToCart}
        onClose={() => setSelectedProduct(null)}
      />
    </main>
  );
};

export default StorePage;
