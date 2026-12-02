import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Municipality, Product, Province } from '../types';
import { apiFetch } from '../utils/api';
import {
  PRODUCT_CATEGORIES,
  formatDateShort,
  priceLabel,
  uploadToCloudinary,
} from '../utils/format';

interface ProductFormState {
  id: string | null;
  name: string;
  description: string;
  price_cup: string;
  price_usd: string;
  category: string;
  stock: string;
  images: string[];
  imageUrlInput: string;
}

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: '',
  description: '',
  price_cup: '',
  price_usd: '',
  category: 'Alimentos',
  stock: '',
  images: [],
  imageUrlInput: '',
};

const VendorDashboardPage: React.FC = () => {
  const { role, store, products, license, refreshSession, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'products' | 'settings'>('products');
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  // Store settings state
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [storeName, setStoreName] = useState('');
  const [storeWa, setStoreWa] = useState('');
  const [storeDesc, setStoreDesc] = useState('');
  const [storeAddr, setStoreAddr] = useState('');
  const [storeSched, setStoreSched] = useState('');
  const [storeProv, setStoreProv] = useState('');
  const [storeMun, setStoreMun] = useState('');
  const [storeCover, setStoreCover] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (!store) return;
    setStoreName(store.name);
    setStoreWa(store.whatsapp);
    setStoreDesc(store.description || '');
    setStoreAddr(store.address || '');
    setStoreSched(store.schedule || '');
    setStoreProv(store.province_id);
    setStoreMun(store.municipality_id || '');
    setStoreCover(store.cover_url || '');
  }, [store]);

  useEffect(() => {
    apiFetch<Province[]>('/public/provinces', { cacheTtlMs: 120_000 })
      .then(setProvinces)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!storeProv) return;
    apiFetch<Municipality[]>(`/public/municipalities?province_id=${encodeURIComponent(storeProv)}`, {
      cacheTtlMs: 120_000,
    })
      .then(setMunicipalities)
      .catch(() => setMunicipalities([]));
  }, [storeProv]);

  const handleEditProduct = useCallback((p: Product) => {
    setForm({
      id: p.id,
      name: p.name,
      description: p.description || '',
      price_cup: p.price_cup ? String(p.price_cup) : '',
      price_usd: p.price_usd ? String(p.price_usd) : '',
      category: p.category || 'Otros',
      stock: p.stock !== null ? String(p.stock) : '',
      images: [...p.images],
      imageUrlInput: '',
    });
    setShowForm(true);
  }, []);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadToCloudinary(file);
      setForm((prev) => ({ ...prev, images: [...prev.images, url].slice(0, 6) }));
      notify('Foto subida correctamente', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error subiendo foto', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        price_cup: form.price_cup ? Number(form.price_cup) : null,
        price_usd: form.price_usd ? Number(form.price_usd) : null,
        category: form.category,
        stock: form.stock === '' ? null : Number(form.stock),
        images: form.images,
      };
      if (form.id) {
        await apiFetch(`/products/${encodeURIComponent(form.id)}`, {
          method: 'PUT',
          body: payload,
        });
        notify('Producto actualizado', 'success');
      } else {
        await apiFetch('/products', { method: 'POST', body: payload });
        notify('Producto publicado en tu catálogo', 'success');
      }
      await refreshSession();
      setForm(EMPTY_FORM);
      setShowForm(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo guardar el producto', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/products/${encodeURIComponent(deleteTarget.id)}`, { method: 'DELETE' });
      notify('Producto eliminado', 'info');
      await refreshSession();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error eliminando producto', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/store/settings', {
        method: 'PUT',
        body: {
          name: storeName,
          whatsapp: storeWa,
          description: storeDesc,
          address: storeAddr,
          schedule: storeSched,
          province_id: storeProv,
          municipality_id: storeMun || null,
          cover_url: storeCover || null,
        },
      });
      await refreshSession();
      notify('Configuración de tienda actualizada', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo actualizar', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/account/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Contraseña actualizada correctamente', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await apiFetch('/account', { method: 'DELETE' });
      logout();
      notify('Tu cuenta y tienda han sido eliminadas', 'info');
      navigate('/');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo eliminar la cuenta', 'error');
    } finally {
      setConfirmDeleteAccount(false);
    }
  };

  if (role !== 'vendor' || !store) {
    return <Navigate to="/login" replace />;
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-950">{store.name}</h1>
          <p className="text-xs text-slate-500">
            {store.province_name}
            {store.municipality_name ? ` · ${store.municipality_name}` : ''}
            {license?.expires_at ? ` · Licencia vigente hasta ${formatDateShort(license.expires_at)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/${store.slug}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink size={14} />
            <span>Ver tienda</span>
          </Link>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`${window.location.origin}/${store.slug}`);
                notify('Enlace de tienda copiado', 'success');
              } catch {
                notify(`Enlace: /${store.slug}`, 'info');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Share2 size={14} />
            <span>Copiar enlace</span>
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-4">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'products' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            Productos ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'settings' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            Configuración
          </button>
        </div>

        {tab === 'products' && (
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 cursor-pointer"
          >
            <Plus size={15} />
            <span>{showForm ? 'Cerrar formulario' : 'Nuevo producto'}</span>
          </button>
        )}
      </div>

      {tab === 'products' ? (
        <div className="space-y-6">
          {showForm && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display font-bold text-lg text-slate-950">
                {form.id ? 'Editar producto' : 'Publicar producto'}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del producto
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Categoría
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Precio en CUP
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.price_cup}
                    onChange={(e) => setForm({ ...form, price_cup: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Precio en USD
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={form.price_usd}
                    onChange={(e) => setForm({ ...form, price_usd: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Stock disponible (vacío = sin límite)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full p-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              {/* Image Upload / URL Manager */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Fotos (máximo 6 · HTTPS o subida directa)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={form.imageUrlInput}
                    onChange={(e) => setForm({ ...form, imageUrlInput: e.target.value })}
                    placeholder="https://... enlace seguro de imagen"
                    className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const url = form.imageUrlInput.trim();
                      if (!url) return;
                      setForm((prev) => ({
                        ...prev,
                        images: [...prev.images, url].slice(0, 6),
                        imageUrlInput: '',
                      }));
                    }}
                    className="px-3.5 h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Añadir enlace
                  </button>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer">
                    <Upload size={14} />
                    <span>{uploading ? 'Subiendo...' : 'Subir foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={handleUploadFile}
                      className="sr-only"
                    />
                  </label>
                </div>
                {form.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {form.images.map((src, i) => (
                      <div key={`${src}-${i}`} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200">
                        <SafeImage src={src} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              images: prev.images.filter((_, idx) => idx !== i),
                            }))
                          }
                          aria-label="Eliminar foto"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded bg-slate-950/80 text-white text-xs flex items-center justify-center cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Guardando...' : form.id ? 'Guardar cambios' : 'Publicar producto'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setForm(EMPTY_FORM);
                  }}
                  className="px-5 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {products.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl py-12 text-center text-sm text-slate-500">
              Aún no has publicado productos. Usa el botón "Nuevo producto" para comenzar.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              {products.map((p) => (
                <div key={p.id} className="p-4 flex items-center gap-4">
                  <div className="w-16 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <SafeImage src={p.images[0] || null} alt={p.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {priceLabel(p)} · {p.category}
                      {p.stock !== null ? ` · Stock: ${p.stock}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditProduct(p)}
                      aria-label={`Editar ${p.name}`}
                      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`Eliminar ${p.name}`}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display font-bold text-lg text-slate-950">Datos de la tienda</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre</label>
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp</label>
                <input
                  type="tel"
                  required
                  value={storeWa}
                  onChange={(e) => setStoreWa(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Provincia</label>
                <select
                  value={storeProv}
                  onChange={(e) => {
                    setStoreProv(e.target.value);
                    setStoreMun('');
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  {provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Municipio</label>
                <select
                  value={storeMun}
                  onChange={(e) => setStoreMun(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm"
                >
                  <option value="">Opcional</option>
                  {municipalities.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección</label>
                <input
                  type="text"
                  value={storeAddr}
                  onChange={(e) => setStoreAddr(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Horario</label>
                <input
                  type="text"
                  value={storeSched}
                  onChange={(e) => setStoreSched(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción</label>
              <textarea
                rows={3}
                value={storeDesc}
                onChange={(e) => setStoreDesc(e.target.value)}
                className="w-full p-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL de imagen de portada (HTTPS)
              </label>
              <input
                type="url"
                value={storeCover}
                onChange={(e) => setStoreCover(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
            >
              Guardar configuración
            </button>
          </form>

          <div className="space-y-6">
            <form
              onSubmit={handleChangePassword}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display font-bold text-base text-slate-950">Cambiar contraseña</h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña actual
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nueva contraseña (mín. 10 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Actualizar contraseña
              </button>
            </form>

            <div className="bg-white border border-rose-200 rounded-2xl p-6 space-y-3">
              <h2 className="font-display font-bold text-base text-rose-900">Eliminar mi cuenta</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Elimina permanentemente tu tienda, productos y credenciales de Mercado Cuba.
              </p>
              <button
                type="button"
                onClick={() => setConfirmDeleteAccount(true)}
                className="w-full py-2 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
              >
                Eliminar cuenta permanentemente
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Eliminar producto"
        message={deleteTarget ? `¿Seguro que deseas eliminar "${deleteTarget.name}"?` : undefined}
        confirmLabel="Eliminar"
        danger
        onConfirm={handleDeleteProduct}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmDeleteAccount}
        title="Eliminar cuenta permanentemente"
        message="Esta acción borrará tu tienda y todos tus productos sin posibilidad de recuperación."
        confirmLabel="Sí, eliminar"
        danger
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteAccount(false)}
      />
    </main>
  );
};

export default VendorDashboardPage;
