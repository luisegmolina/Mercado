import React from 'react';

export const ProductGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    aria-busy="true"
    aria-label="Cargando productos"
    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-xl border border-slate-200 overflow-hidden animate-pulse"
      >
        <div className="aspect-[4/3] bg-slate-200" />
        <div className="p-4 space-y-3">
          <div className="h-3 w-24 bg-slate-200 rounded" />
          <div className="h-4 w-4/5 bg-slate-200 rounded" />
          <div className="h-4 w-32 bg-slate-200 rounded" />
          <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
            <div className="h-3 w-28 bg-slate-200 rounded" />
            <div className="h-7 w-20 bg-slate-200 rounded-lg" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const StoreGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    aria-busy="true"
    aria-label="Cargando tiendas"
    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-xl border border-slate-200 overflow-hidden animate-pulse"
      >
        <div className="aspect-[16/9] bg-slate-200" />
        <div className="p-4 space-y-2.5">
          <div className="h-3.5 w-full bg-slate-200 rounded" />
          <div className="h-3.5 w-2/3 bg-slate-200 rounded" />
          <div className="h-3 w-24 bg-slate-200 rounded mt-2" />
        </div>
      </div>
    ))}
  </div>
);
