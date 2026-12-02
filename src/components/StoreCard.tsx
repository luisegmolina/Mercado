import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BadgeCheck } from 'lucide-react';
import type { Store } from '../types';
import { cleanName, plural } from '../utils/format';
import { SafeImage } from './SafeImage';

interface StoreCardProps {
  store: Store;
  coverUrl?: string;
}

export const StoreCard: React.FC<StoreCardProps> = memo(({ store, coverUrl }) => {
  const imageSrc = store.cover_url || coverUrl || store.logo_url || '/hero-habana.jpg';

  return (
    <Link
      to={`/${store.slug}`}
      className="group bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
    >
      <div className="relative aspect-[16/9] bg-slate-100 overflow-hidden">
        <SafeImage
          src={imageSrc}
          alt={cleanName(store.name)}
          fallbackLabel={store.province_name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent"
        />
        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display font-bold text-base truncate">{cleanName(store.name)}</h3>
              {store.is_verified && (
                <BadgeCheck size={16} className="shrink-0 text-sky-300" aria-label="Verificada" />
              )}
            </div>
            <p className="text-xs text-slate-200 truncate mt-0.5">
              {store.province_name}
              {store.municipality_name ? ` · ${store.municipality_name}` : ''}
            </p>
          </div>
          <ArrowUpRight
            size={18}
            className="shrink-0 text-white/80 group-hover:text-white transition-colors"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
          {store.description || 'Catálogo disponible con pedidos directos por WhatsApp.'}
        </p>
        <div className="text-xs text-slate-500 flex items-center gap-2 pt-2 border-t border-slate-100">
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {plural(store.product_count ?? 0, 'producto', 'productos')}
          </span>
          {store.is_verified && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-sky-700 font-medium">Tienda verificada</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
});

StoreCard.displayName = 'StoreCard';
