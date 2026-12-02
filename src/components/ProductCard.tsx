import React, { memo } from 'react';
import { BadgeCheck, Heart, Plus } from 'lucide-react';
import type { Product } from '../types';
import { cleanName, isFeatured, parseProductImages, priceLabel } from '../utils/format';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  priorityImage?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = memo(
  ({ product, isFavorite, onToggleFavorite, onSelect, onAddToCart, priorityImage = false }) => {
    const isOut = product.stock !== null && product.stock === 0;
    const featured = isFeatured(product);
    const primaryImage = parseProductImages(product)[0] || null;

    return (
      <article className="group bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300">
        {/* Image Container (4:3 uniform aspect ratio) */}
        <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="block w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-sky-700"
            aria-label={`Ver detalles de ${cleanName(product.name)}`}
          >
            <SafeImage
              src={primaryImage}
              alt={cleanName(product.name)}
              fallbackLabel={product.category}
              priority={priorityImage}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(product.id);
            }}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
            aria-pressed={isFavorite}
            className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer bg-white/90 backdrop-blur-sm shadow-sm ${
              isFavorite ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'
            }`}
          >
            <Heart size={17} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>

        {/* Clean Unboxed Metadata + Pricing */}
        <div className="p-4 flex flex-col flex-1 gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="truncate">{product.category || 'General'}</span>
            {featured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700">Destacado</span>
              </>
            )}
            {isOut && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-rose-700">Agotado</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left cursor-pointer group-hover:text-sky-800 transition-colors"
          >
            <h3 className="font-display font-semibold text-base text-slate-900 leading-snug line-clamp-2">
              {cleanName(product.name)}
            </h3>
          </button>

          <p className="font-mono tabular-nums text-[15px] font-semibold text-slate-900">
            {priceLabel(product)}
          </p>

          <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="min-w-0 text-xs text-slate-500 flex items-center gap-1">
              <span className="truncate font-medium text-slate-700">
                {product.store_name || 'Tienda'}
              </span>
              {product.store_verified && (
                <BadgeCheck
                  size={14}
                  className="shrink-0 text-sky-700"
                  aria-label="Tienda verificada"
                />
              )}
              {product.province_name && (
                <span className="truncate text-slate-400">· {product.province_name}</span>
              )}
            </div>

            <button
              type="button"
              disabled={isOut}
              onClick={() => onAddToCart(product)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isOut
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-slate-900 text-white hover:bg-sky-700'
              }`}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{isOut ? 'Agotado' : 'Agregar'}</span>
            </button>
          </div>
        </div>
      </article>
    );
  },
);

ProductCard.displayName = 'ProductCard';
