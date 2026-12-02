import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import {
  cartOrderMessage,
  cleanName,
  formatPrice,
  parseProductImages,
  priceLabel,
  waLink,
} from '../utils/format';
import { SafeImage } from './SafeImage';

export const CartDrawer: React.FC = () => {
  const { isOpen, closeCart, groupedByStore, totalCount, updateQty, removeItem, clearStore } =
    useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex justify-end animate-mc-fade"
      onClick={closeCart}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Resumen de pedido por tienda"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-950">Tu pedido</h2>
            <p className="text-xs text-slate-500">
              {totalCount === 0
                ? 'Agrega productos para enviar tu pedido por WhatsApp'
                : `${totalCount} ${totalCount === 1 ? 'artículo' : 'artículos'} · Pago directo con cada tienda`}
            </p>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Cerrar pedido"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {groupedByStore.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShoppingBag size={24} />
              </div>
              <p className="font-display font-semibold text-slate-900">Tu pedido está vacío</p>
              <p className="text-sm text-slate-500 max-w-xs mx-auto">
                Explora el catálogo y agrega uno o varios productos de cada tienda para armar un solo mensaje de WhatsApp.
              </p>
              <Link
                to="/explorar"
                onClick={closeCart}
                className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors"
              >
                Explorar catálogo
              </Link>
            </div>
          ) : (
            groupedByStore.map((group) => {
              const subtotalParts: string[] = [];
              if (group.totalCup > 0) subtotalParts.push(formatPrice(group.totalCup, 'CUP'));
              if (group.totalUsd > 0) subtotalParts.push(formatPrice(group.totalUsd, 'USD'));
              const whatsappHref = waLink(
                group.storeWhatsapp,
                cartOrderMessage(group.storeName, group.items),
              );

              return (
                <section
                  key={group.storeId}
                  className="border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <Link
                      to={group.storeSlug ? `/${group.storeSlug}` : '/explorar'}
                      onClick={closeCart}
                      className="font-display font-semibold text-sm text-slate-900 hover:text-sky-700 truncate"
                    >
                      {group.storeName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => clearStore(group.storeId)}
                      className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                    >
                      Vaciar
                    </button>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {group.items.map(({ product, quantity }) => (
                      <li key={product.id} className="p-4 flex gap-3">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <SafeImage
                            src={parseProductImages(product)[0] || null}
                            alt={cleanName(product.name)}
                            width={160}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-slate-900 line-clamp-2 leading-snug">
                              {cleanName(product.name)}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeItem(product.id)}
                              aria-label={`Eliminar ${cleanName(product.name)}`}
                              className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer shrink-0"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <p className="font-mono tabular-nums text-xs text-slate-600">
                            {priceLabel(product)}
                          </p>
                          <div className="inline-flex items-center border border-slate-200 rounded-md">
                            <button
                              type="button"
                              onClick={() => updateQty(product.id, quantity - 1)}
                              aria-label="Restar uno"
                              className="w-7 h-7 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              −
                            </button>
                            <span className="w-8 text-center font-mono tabular-nums text-xs font-semibold">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(product.id, quantity + 1)}
                              aria-label="Sumar uno"
                              className="w-7 h-7 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Total estimado</span>
                      <span className="font-mono tabular-nums font-bold text-slate-950">
                        {subtotalParts.join(' · ') || 'Consultar'}
                      </span>
                    </div>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      <span>Enviar pedido por WhatsApp</span>
                    </a>
                  </div>
                </section>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
