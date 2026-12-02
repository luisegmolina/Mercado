import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  ShoppingBag,
  Store as StoreIcon,
  X,
} from 'lucide-react';
import type { Product, Store } from '../types';
import {
  cleanName,
  isFeatured,
  orderMessage,
  parseProductImages,
  priceLabel,
  timeAgo,
  waLink,
} from '../utils/format';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product | null;
  store?: Store | null;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onAddToCart: (product: Product, qty: number) => void;
  onClose: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  store,
  isFavorite,
  onToggleFavorite,
  onAddToCart,
  onClose,
}) => {
  const [imageIndex, setImageIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const images = parseProductImages(product);

  useEffect(() => {
    setImageIndex(0);
    setQty(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && images.length > 1) {
        setImageIndex((i) => (i + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setImageIndex((i) => (i - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, images.length, onClose]);

  if (!product) return null;
  const storeName = store?.name || product.store_name || 'Tienda';
  const storeSlug = store?.slug || product.store_slug || '';
  const storeWhatsapp = store?.whatsapp || product.store_whatsapp || '';
  const storeVerified = Boolean(store?.is_verified || product.store_verified);
  const province = store?.province_name || product.province_name || '';
  const isOut = product.stock !== null && product.stock === 0;
  const maxStock = product.stock !== null && product.stock > 0 ? product.stock : 99;
  const prices = priceLabel(product);

  const directWaHref = waLink(
    storeWhatsapp,
    orderMessage({
      name: `${qty > 1 ? `${qty}× ` : ''}${product.name}`,
      prices,
      storeName,
      province,
      slug: storeSlug,
    }),
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-mc-fade"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={cleanName(product.name)}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl bg-white sm:rounded-2xl rounded-t-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-mc-scale"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div className="text-xs text-slate-500 flex items-center gap-1.5 min-w-0">
            <span className="font-medium text-slate-700 truncate">{product.category}</span>
            {isFeatured(product) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">Destacado</span>
              </>
            )}
            {product.updated_at && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">Actualizado {timeAgo(product.updated_at)}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de producto"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto grid grid-cols-1 md:grid-cols-2">
          {/* Gallery Column */}
          <div className="bg-slate-100 flex flex-col">
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <SafeImage
                src={images[imageIndex] || null}
                alt={cleanName(product.name)}
                fallbackLabel={product.category}
                width={960}
                priority
                className="w-full h-full object-cover"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Foto anterior"
                    onClick={() => setImageIndex((i) => (i - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-slate-800 flex items-center justify-center shadow hover:bg-white cursor-pointer"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Foto siguiente"
                    onClick={() => setImageIndex((i) => (i + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-slate-800 flex items-center justify-center shadow hover:bg-white cursor-pointer"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-2 p-3 overflow-x-auto bg-white border-t border-slate-200">
                {images.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => setImageIndex(idx)}
                    aria-label={`Ver foto ${idx + 1}`}
                    className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === imageIndex ? 'border-sky-700' : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage src={src} alt="" width={160} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-slate-950 leading-snug">
                {cleanName(product.name)}
              </h2>
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                aria-pressed={isFavorite}
                className={`p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                  isFavorite
                    ? 'border-rose-200 bg-rose-50 text-rose-600'
                    : 'border-slate-200 text-slate-500 hover:text-rose-600'
                }`}
              >
                <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="space-y-1">
              <p className="font-mono tabular-nums text-xl font-bold text-slate-950">{prices}</p>
              <p className="text-xs text-slate-600">
                {isOut
                  ? 'Sin stock disponible en este momento'
                  : product.stock !== null && product.stock <= 5
                    ? `Disponible · Quedan ${product.stock} unidades`
                    : 'Disponible para entrega o recogida'}
              </p>
            </div>

            {product.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
            )}

            <div className="py-3 border-y border-slate-100 text-xs text-slate-600 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <StoreIcon size={14} className="text-slate-400 shrink-0" />
                <span>{storeName}</span>
                {storeVerified && (
                  <BadgeCheck size={14} className="text-sky-700 shrink-0" aria-label="Verificada" />
                )}
              </div>
              {province && (
                <p className="text-slate-500">
                  {province}
                  {product.municipality_name ? ` · ${product.municipality_name}` : ''}
                </p>
              )}
            </div>

            {!isOut && (
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-700">Cantidad</span>
                <div className="inline-flex items-center border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Reducir cantidad"
                    className="w-9 h-9 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-mono tabular-nums text-sm font-semibold">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(maxStock, q + 1))}
                    aria-label="Aumentar cantidad"
                    className="w-9 h-9 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="mt-auto pt-2 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={isOut}
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isOut
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-sky-700 text-white hover:bg-sky-800'
                }`}
              >
                <ShoppingBag size={16} aria-hidden="true" />
                <span>{isOut ? 'Agotado' : 'Agregar al pedido'}</span>
              </button>

              {storeWhatsapp && !isOut && (
                <a
                  href={directWaHref}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  <span>Pedir directo por WhatsApp</span>
                </a>
              )}

              {storeSlug && pathname.replace(/\/$/, '') !== `/${storeSlug}` && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/${storeSlug}`);
                  }}
                  className="w-full py-2.5 px-4 rounded-lg border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Visitar tienda completa
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
