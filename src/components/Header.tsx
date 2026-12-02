import React, { memo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

interface HeaderProps {
  onOpenManual: () => void;
}

export const Header: React.FC<HeaderProps> = memo(({ onOpenManual }) => {
  const { pathname } = useLocation();
  const { totalCount, openCart } = useCart();
  const { role } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const panelPath = role === 'admin' ? '/admin/panel' : role === 'vendor' ? '/dashboard' : '/login';
  const panelLabel = role === 'admin' ? 'Panel Admin' : role === 'vendor' ? 'Mi Tienda' : 'Vender';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <Link
          to="/"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 rounded"
        >
          Mercado Cuba
        </Link>

        {/* Zone 2: 4 clean single-line nav links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <Link
            to="/explorar"
            className={`hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 ${
              pathname === '/explorar' ? 'text-sky-700 font-semibold' : ''
            }`}
          >
            Explorar
          </Link>
          <Link
            to="/explorar?provincia=all&vista=productos"
            className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            Productos
          </Link>
          <Link
            to={panelPath}
            className={`hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 ${
              pathname === panelPath ? 'text-sky-700 font-semibold' : ''
            }`}
          >
            {panelLabel}
          </Link>
          <button
            type="button"
            onClick={onOpenManual}
            className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cómo funciona
          </button>
        </nav>

        {/* Zone 3: Primary action + mobile menu button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openCart}
            aria-label={`Abrir pedido con ${totalCount} artículos`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
          >
            <ShoppingBag size={16} aria-hidden="true" />
            <span>Pedido</span>
            {totalCount > 0 && (
              <span className="font-mono tabular-nums text-xs bg-white/20 px-1.5 py-0.5 rounded">
                {totalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
            className="md:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1"
        >
          <Link
            to="/explorar"
            onClick={() => setMobileOpen(false)}
            className="py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Explorar provincias
          </Link>
          <Link
            to="/explorar?provincia=all&vista=productos"
            onClick={() => setMobileOpen(false)}
            className="py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Todos los productos
          </Link>
          <Link
            to={panelPath}
            onClick={() => setMobileOpen(false)}
            className="py-2.5 px-3 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {panelLabel}
          </Link>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenManual();
            }}
            className="py-2.5 px-3 rounded-lg text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cómo funciona
          </button>
        </nav>
      )}
    </header>
  );
});

Header.displayName = 'Header';
