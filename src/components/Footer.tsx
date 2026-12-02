import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { formatPhone, waLink } from '../utils/format';

interface FooterProps {
  supportWhatsapp?: string;
}

export const Footer: React.FC<FooterProps> = memo(({ supportWhatsapp }) => {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="font-display font-bold text-slate-900">Mercado Cuba</p>
          <p className="text-sm text-slate-500 max-w-md">
            Catálogo nacional de tiendas en las 16 provincias de Cuba. Pedidos directos con cada vendedor por WhatsApp, sin intermediarios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
          <Link to="/explorar" className="hover:text-slate-950 transition-colors">
            Explorar
          </Link>
          <Link to="/register" className="hover:text-slate-950 transition-colors">
            Abrir tienda
          </Link>
          <Link to="/login" className="hover:text-slate-950 transition-colors">
            Acceso vendedores
          </Link>
          <Link to="/admin/login" className="hover:text-slate-950 transition-colors">
            Administración
          </Link>
          <a href="/privacidad.html" className="hover:text-slate-950 transition-colors">
            Privacidad
          </a>
          {supportWhatsapp && (
            <a
              href={waLink(supportWhatsapp, 'Hola, necesito soporte en Mercado Cuba')}
              target="_blank"
              rel="noreferrer"
              className="text-sky-700 font-medium hover:text-sky-900 transition-colors"
            >
              Soporte {formatPhone(supportWhatsapp)}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
});

Footer.displayName = 'Footer';
