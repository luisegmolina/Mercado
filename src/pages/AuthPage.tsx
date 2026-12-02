import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck, Store as StoreIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Municipality, Province } from '../types';
import { apiFetch } from '../utils/api';

interface AuthPageProps {
  mode: 'login' | 'register' | 'admin';
}

const AuthPage: React.FC<AuthPageProps> = ({ mode }) => {
  const navigate = useNavigate();
  const { loginVendor, registerVendor, loginAdmin, bootstrapAdmin } = useAuth();
  const { notify } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Vendor Login / Register fields
  const [whatsapp, setWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [licenseCode, setLicenseCode] = useState('');
  const [provinceId, setProvinceId] = useState('');
  const [municipalityId, setMunicipalityId] = useState('');
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);

  // Admin bootstrap state
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [supportWhatsapp, setSupportWhatsapp] = useState('');

  useEffect(() => {
    setError(null);
    if (mode === 'register') {
      apiFetch<Province[]>('/public/provinces', { cacheTtlMs: 120_000 })
        .then((list) => {
          setProvinces(list);
          if (list.length > 0 && !provinceId) setProvinceId(list[2]?.id || list[0].id);
        })
        .catch(() => {});
    }
    if (mode === 'admin') {
      apiFetch<{ needsSetup: boolean }>('/admin/bootstrap-status')
        .then((res) => setAdminNeedsSetup(res.needsSetup))
        .catch(() => setAdminNeedsSetup(false));
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== 'register' || !provinceId) {
      setMunicipalities([]);
      return;
    }
    apiFetch<Municipality[]>(
      `/public/municipalities?province_id=${encodeURIComponent(provinceId)}`,
      { cacheTtlMs: 120_000 },
    )
      .then((list) => {
        setMunicipalities(list);
        setMunicipalityId(list[0]?.id || '');
      })
      .catch(() => setMunicipalities([]));
  }, [mode, provinceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await loginVendor(whatsapp, password);
        notify('Sesión iniciada correctamente', 'success');
        navigate('/dashboard');
      } else if (mode === 'register') {
        await registerVendor({
          whatsapp,
          owner_name: ownerName,
          password,
          store_name: storeName,
          province_id: provinceId,
          municipality_id: municipalityId || undefined,
          license_code: licenseCode,
        });
        notify('Tu tienda ya está activa en Mercado Cuba', 'success');
        navigate('/dashboard');
      } else if (mode === 'admin') {
        if (adminNeedsSetup) {
          if (password !== confirmPassword) {
            setError('Las contraseñas no coinciden.');
            setSubmitting(false);
            return;
          }
          await bootstrapAdmin(password, supportWhatsapp || undefined);
          notify('Clave maestra configurada y sesión iniciada', 'success');
          navigate('/admin/panel');
        } else {
          await loginAdmin(password);
          notify('Bienvenido al Panel de Administración', 'success');
          navigate('/admin/panel');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la operación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            {mode === 'admin' ? (
              <ShieldCheck size={20} />
            ) : mode === 'register' ? (
              <StoreIcon size={20} />
            ) : (
              <KeyRound size={20} />
            )}
          </div>

          <h1 className="font-display text-2xl font-bold text-slate-950">
            {mode === 'login'
              ? 'Acceso para vendedores'
              : mode === 'register'
                ? 'Crear mi tienda en Mercado Cuba'
                : adminNeedsSetup
                  ? 'Configuración inicial de Administrador'
                  : 'Panel de Administración'}
          </h1>

          <p className="text-sm text-slate-500">
            {mode === 'login'
              ? 'Administra tu catálogo, stock, precios en CUP/USD y datos de contacto.'
              : mode === 'register'
                ? 'Activa tu tienda con tu código de licencia y publica tus productos al instante.'
                : adminNeedsSetup
                  ? 'Define por única vez la clave maestra del administrador (mínimo 10 caracteres).'
                  : 'Ingresa tu clave maestra para gestionar tiendas, licencias y tasas de cambio.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode !== 'admin' && (
            <div>
              <label htmlFor="auth-wa" className="block text-xs font-semibold text-slate-700 mb-1">
                WhatsApp (8 dígitos Cuba o 10 EE.UU.)
              </label>
              <input
                id="auth-wa"
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ej. 59150911"
                className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:border-sky-700"
              />
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="reg-owner" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre del responsable
                </label>
                <input
                  id="reg-owner"
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Ej. María González"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-sky-700"
                />
              </div>

              <div>
                <label htmlFor="reg-store" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre de la tienda
                </label>
                <input
                  id="reg-store"
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Ej. Bodegón del Vedado"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-sky-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-prov" className="block text-xs font-semibold text-slate-700 mb-1">
                    Provincia
                  </label>
                  <select
                    id="reg-prov"
                    required
                    value={provinceId}
                    onChange={(e) => setProvinceId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-sky-700"
                  >
                    {provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-mun" className="block text-xs font-semibold text-slate-700 mb-1">
                    Municipio
                  </label>
                  <select
                    id="reg-mun"
                    value={municipalityId}
                    onChange={(e) => setMunicipalityId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-sky-700"
                  >
                    <option value="">Opcional</option>
                    {municipalities.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="reg-license" className="block text-xs font-semibold text-slate-700 mb-1">
                  Código de licencia
                </label>
                <input
                  id="reg-license"
                  type="text"
                  required
                  value={licenseCode}
                  onChange={(e) => setLicenseCode(e.target.value.toUpperCase())}
                  placeholder="Ej. MC-CUBA-2026"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:border-sky-700"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-pass" className="block text-xs font-semibold text-slate-700 mb-1">
              {mode === 'admin' ? 'Clave maestra (mín. 10 caracteres)' : 'Contraseña (mín. 10 caracteres)'}
            </label>
            <input
              id="auth-pass"
              type="password"
              required
              minLength={mode === 'login' ? 1 : 10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'register' || adminNeedsSetup ? 'new-password' : 'current-password'}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-sky-700"
            />
          </div>

          {mode === 'admin' && adminNeedsSetup && (
            <>
              <div>
                <label htmlFor="admin-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmar clave maestra
                </label>
                <input
                  id="admin-confirm"
                  type="password"
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-sky-700"
                />
              </div>
              <div>
                <label htmlFor="admin-wa" className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp de soporte (opcional)
                </label>
                <input
                  id="admin-wa"
                  type="tel"
                  value={supportWhatsapp}
                  onChange={(e) => setSupportWhatsapp(e.target.value)}
                  placeholder="Ej. 59150911"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:border-sky-700"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Procesando...'
              : mode === 'login'
                ? 'Entrar a mi tienda'
                : mode === 'register'
                  ? 'Activar y crear tienda'
                  : adminNeedsSetup
                    ? 'Guardar clave y entrar'
                    : 'Ingresar al panel'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          {mode === 'login' ? (
            <>
              <Link to="/register" className="font-semibold text-sky-700 hover:underline">
                ¿Aún no tienes tienda? Crear cuenta
              </Link>
              <Link to="/admin/login" className="hover:text-slate-800">
                Acceso admin
              </Link>
            </>
          ) : mode === 'register' ? (
            <Link to="/login" className="font-semibold text-sky-700 hover:underline">
              ¿Ya tienes tienda? Iniciar sesión
            </Link>
          ) : (
            <Link to="/login" className="font-semibold text-sky-700 hover:underline">
              Volver al acceso de vendedores
            </Link>
          )}
        </div>
      </div>
    </main>
  );
};

export default AuthPage;
