import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, X } from 'lucide-react';
import { waLink } from '../utils/format';

interface ManualModalProps {
  open: boolean;
  onClose: () => void;
  supportWhatsapp?: string;
}

export const ManualModal: React.FC<ManualModalProps> = ({ open, onClose, supportWhatsapp }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 animate-mc-fade"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cómo funciona Mercado Cuba"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col animate-mc-scale"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display font-bold text-lg text-slate-950">
            Cómo funciona Mercado Cuba
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-600 leading-relaxed">
          <section className="space-y-2">
            <h3 className="font-display font-semibold text-base text-slate-900">
              01. Para compradores
            </h3>
            <p>
              Explora tiendas por provincia, municipio o categoría. Compara precios en CUP y USD, agrega uno o varios artículos a tu pedido y envíalo en un solo mensaje directo al WhatsApp del vendedor. No cobramos comisiones ni retenemos pagos: acuerdas entrega y pago directamente con la tienda.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display font-semibold text-base text-slate-900">
              02. Para vendedores y negocios
            </h3>
            <p>
              Crea tu catálogo digital en minutos con un código de licencia. Tendrás tu propio enlace corto (por ejemplo, <span className="font-mono text-slate-800">/mi-tienda</span>) listo para compartir en estados y grupos de WhatsApp, gestión de inventario, precios en CUP/USD y fotos optimizadas para redes móviles.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display font-semibold text-base text-slate-900">
              03. Tiendas verificadas y confianza
            </h3>
            <p>
              Las tiendas verificadas han validado su identidad comercial y datos de contacto con el equipo de Mercado Cuba. Revisa siempre la ubicación y condiciones de entrega antes de pagar.
            </p>
          </section>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Link
              to="/register"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-lg bg-sky-700 text-white text-center font-semibold hover:bg-sky-800 transition-colors"
            >
              Crear mi tienda
            </Link>
            {supportWhatsapp && (
              <a
                href={waLink(supportWhatsapp, 'Hola, quiero solicitar una licencia para Mercado Cuba')}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-center font-semibold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-2"
              >
                <MessageCircle size={16} aria-hidden="true" />
                <span>Solicitar licencia</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
