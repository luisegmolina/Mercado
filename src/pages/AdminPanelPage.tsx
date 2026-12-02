import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Copy,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AuditLog,
  ExchangeRate,
  FeaturedPrice,
  License,
  SafeUser,
  Store,
} from '../types';
import { apiFetch } from '../utils/api';
import { formatDateShort, formatPhone } from '../utils/format';

interface AdminDashboardData {
  stores: Store[];
  users: SafeUser[];
  licenses: License[];
  rates: ExchangeRate[];
  featured_prices: FeaturedPrice[];
  audit: AuditLog[];
  support_whatsapp: string;
  stats: {
    totalStores: number;
    activeStores: number;
    verifiedStores: number;
    totalProducts: number;
    activeLicenses: number;
  };
}

type AdminTab = 'stores' | 'licenses' | 'rates' | 'users' | 'audit' | 'security';

const AdminPanelPage: React.FC = () => {
  const { role, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AdminTab>('stores');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteStoreTarget, setDeleteStoreTarget] = useState<Store | null>(null);

  // License form
  const [licCount, setLicCount] = useState('1');
  const [licDays, setLicDays] = useState('90');
  const [licNotes, setLicNotes] = useState('');

  // Editable rates map
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});

  // Security forms
  const [newAdminPass, setNewAdminPass] = useState('');
  const [supportWa, setSupportWa] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AdminDashboardData>('/admin/dashboard');
      setData(res);
      setSupportWa(res.support_whatsapp || '');
      const drafts: Record<string, string> = {};
      for (const r of res.rates) drafts[r.currency] = String(r.rate_cup);
      setRateDrafts(drafts);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error cargando panel admin', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (role === 'admin') loadDashboard();
  }, [role, loadDashboard]);

  if (role !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  const toggleStoreVerified = async (s: Store) => {
    try {
      await apiFetch(`/admin/store/${encodeURIComponent(s.id)}/verified`, {
        method: 'PUT',
        body: { is_verified: !s.is_verified },
      });
      notify(`${s.name}: ${!s.is_verified ? 'verificada' : 'sin verificación'}`, 'success');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error actualizando tienda', 'error');
    }
  };

  const toggleStoreStatus = async (s: Store) => {
    try {
      await apiFetch(`/admin/store/${encodeURIComponent(s.id)}/status`, {
        method: 'PUT',
        body: { is_active: !s.is_active },
      });
      notify(`${s.name}: ${!s.is_active ? 'activada' : 'pausada'}`, 'info');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error actualizando estado', 'error');
    }
  };

  const confirmDeleteStore = async () => {
    if (!deleteStoreTarget) return;
    try {
      await apiFetch(`/admin/store/${encodeURIComponent(deleteStoreTarget.id)}`, {
        method: 'DELETE',
      });
      notify('Tienda eliminada', 'info');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error eliminando tienda', 'error');
    } finally {
      setDeleteStoreTarget(null);
    }
  };

  const handleGenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ codes: License[] }>('/admin/codes', {
        method: 'POST',
        body: { count: Number(licCount), duration_days: Number(licDays), notes: licNotes },
      });
      notify(`${res.codes.length} código(s) generados`, 'success');
      setLicNotes('');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudieron generar códigos', 'error');
    }
  };

  const handleRevokeCode = async (id: string) => {
    try {
      await apiFetch(`/admin/codes/${encodeURIComponent(id)}/revoke`, { method: 'PUT' });
      notify('Licencia revocada', 'info');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error revocando licencia', 'error');
    }
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    const rates = Object.entries(rateDrafts).map(([currency, val]) => ({
      currency,
      rate_cup: Number(val),
    }));
    try {
      await apiFetch('/admin/rates', { method: 'PUT', body: { rates } });
      notify('Tasas de cambio actualizadas', 'success');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error guardando tasas', 'error');
    }
  };

  const handleRefreshElToque = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; message?: string }>('/admin/rates/refresh', {
        method: 'POST',
      });
      notify(
        res.ok ? 'Tasas actualizadas desde elTOQUE' : res.message || 'Sin cambios',
        res.ok ? 'success' : 'info',
      );
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error sincronizando elTOQUE', 'error');
    }
  };

  const handleToggleSuspend = async (u: SafeUser) => {
    try {
      await apiFetch(`/admin/user/${encodeURIComponent(u.id)}/suspend`, {
        method: 'PUT',
        body: { is_suspended: !u.is_suspended },
      });
      notify(u.is_suspended ? 'Usuario reactivado' : 'Usuario suspendido', 'info');
      await loadDashboard();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error cambiando estado', 'error');
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-950">
            Panel de Administración
          </h1>
          <p className="text-sm text-slate-500">
            Gestión central de tiendas, licencias, tasas de cambio y auditoría.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/');
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50 self-start sm:self-auto cursor-pointer"
        >
          <LogOut size={14} />
          <span>Cerrar sesión admin</span>
        </button>
      </div>

      {/* Summary KPIs */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {[
            { label: 'Tiendas totales', val: data.stats.totalStores },
            { label: 'Tiendas activas', val: data.stats.activeStores },
            { label: 'Verificadas', val: data.stats.verifiedStores },
            { label: 'Productos', val: data.stats.totalProducts },
            { label: 'Licencias libres', val: data.stats.activeLicenses },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-950">{k.val}</p>
              <p className="text-xs text-slate-500 mt-0.5">{k.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {(
          [
            { id: 'stores', label: 'Tiendas' },
            { id: 'licenses', label: 'Licencias' },
            { id: 'rates', label: 'Tasas CUP' },
            { id: 'users', label: 'Usuarios' },
            { id: 'audit', label: 'Auditoría' },
            { id: 'security', label: 'Seguridad' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading || !data ? (
        <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">
          Cargando panel...
        </div>
      ) : tab === 'stores' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
              <tr>
                <th className="py-3 px-4 font-semibold">Tienda</th>
                <th className="py-3 px-4 font-semibold">Provincia</th>
                <th className="py-3 px-4 font-semibold">Productos</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.stores.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <span>{s.name}</span>
                      {s.is_verified && <BadgeCheck size={14} className="text-sky-700" />}
                    </div>
                    <p className="text-xs text-slate-500 font-mono">/{s.slug}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{s.province_name}</td>
                  <td className="py-3 px-4 font-mono tabular-nums">{s.product_count ?? 0}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {s.is_active ? 'Activa' : 'Pausada'}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleStoreVerified(s)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {s.is_verified ? 'Quitar verif.' : 'Verificar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStoreStatus(s)}
                      className="px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {s.is_active ? 'Pausar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteStoreTarget(s)}
                      aria-label={`Eliminar ${s.name}`}
                      className="p-1.5 rounded text-rose-600 hover:bg-rose-50 align-middle cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'licenses' ? (
        <div className="space-y-6">
          <form
            onSubmit={handleGenerateCodes}
            className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cantidad</label>
              <input
                type="number"
                min={1}
                max={20}
                value={licCount}
                onChange={(e) => setLicCount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Días de vigencia</label>
              <input
                type="number"
                min={1}
                max={3650}
                value={licDays}
                onChange={(e) => setLicDays(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nota</label>
              <input
                type="text"
                value={licNotes}
                onChange={(e) => setLicNotes(e.target.value)}
                placeholder="Ej. Promo Diciembre"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} />
              <span>Generar códigos</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                <tr>
                  <th className="py-3 px-4 font-semibold">Código</th>
                  <th className="py-3 px-4 font-semibold">Duración</th>
                  <th className="py-3 px-4 font-semibold">Estado</th>
                  <th className="py-3 px-4 font-semibold">Tienda</th>
                  <th className="py-3 px-4 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.licenses.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{l.code}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">{l.duration_days} d</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{l.status}</td>
                    <td className="py-3 px-4 text-slate-600">{l.store_name || 'Disponible'}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(l.code);
                            notify(`Copiado: ${l.code}`, 'success');
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Copy size={12} />
                        <span>Copiar</span>
                      </button>
                      {l.status !== 'revoked' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeCode(l.id)}
                          className="px-2.5 py-1 rounded border border-rose-200 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Revocar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'rates' ? (
        <form
          onSubmit={handleSaveRates}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-950">
                Tasas de cambio (CUP)
              </h2>
              <p className="text-xs text-slate-500">
                Actualizadas automáticamente desde elTOQUE o manualmente aquí.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshElToque}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>Sincronizar elTOQUE</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {data.rates.map((r) => (
              <div key={r.currency} className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  {r.currency} <span className="text-slate-400 font-normal">({r.source})</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min={0.01}
                  value={rateDrafts[r.currency] ?? ''}
                  onChange={(e) =>
                    setRateDrafts((prev) => ({ ...prev, [r.currency]: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 cursor-pointer"
          >
            Guardar tasas
          </button>
        </form>
      ) : tab === 'users' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
              <tr>
                <th className="py-3 px-4 font-semibold">Vendedor</th>
                <th className="py-3 px-4 font-semibold">WhatsApp</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{u.owner_name}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">
                    {formatPhone(u.whatsapp)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {u.is_suspended ? 'Suspendido' : 'Activo'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(u)}
                      className="px-3 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {u.is_suspended ? 'Reactivar' : 'Suspender'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'audit' ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.audit.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div>
                <span className="font-semibold text-slate-900">{a.action}</span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="text-xs text-slate-500">{a.actor_type}</span>
              </div>
              <span className="text-xs font-mono text-slate-400">{formatDateShort(a.created_at)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch('/admin/password', {
                  method: 'PUT',
                  body: { password: newAdminPass },
                });
                setNewAdminPass('');
                notify('Clave maestra actualizada', 'success');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Error cambiando clave', 'error');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-slate-950">
              Cambiar Clave Maestra
            </h2>
            <input
              type="password"
              required
              minLength={10}
              value={newAdminPass}
              onChange={(e) => setNewAdminPass(e.target.value)}
              placeholder="Nueva clave (mín. 10 caracteres)"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Actualizar clave
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch('/admin/config/contact', {
                  method: 'PUT',
                  body: { whatsapp: supportWa },
                });
                notify('WhatsApp de soporte guardado', 'success');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Número inválido', 'error');
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display font-bold text-base text-slate-950">
              WhatsApp de Soporte
            </h2>
            <input
              type="tel"
              required
              value={supportWa}
              onChange={(e) => setSupportWa(e.target.value)}
              placeholder="Ej. 18063168743"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 cursor-pointer"
            >
              Guardar contacto
            </button>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteStoreTarget)}
        title="Eliminar tienda"
        message={
          deleteStoreTarget
            ? `¿Eliminar "${deleteStoreTarget.name}" y todos sus productos?`
            : undefined
        }
        confirmLabel="Eliminar"
        danger
        onConfirm={confirmDeleteStore}
        onCancel={() => setDeleteStoreTarget(null)}
      />
    </main>
  );
};

export default AdminPanelPage;
