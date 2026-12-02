import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ManualModal } from './components/ManualModal';
import { RatesTicker } from './components/RatesTicker';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { apiFetch } from './utils/api';

// Route-level code splitting: visitors only download the chunks they visit
const LandingPage = lazy(() => import('./pages/LandingPage'));
const MarketplacePage = lazy(() => import('./pages/MarketplacePage'));
const StorePage = lazy(() => import('./pages/StorePage'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const VendorDashboardPage = lazy(() => import('./pages/VendorDashboardPage'));
const AdminPanelPage = lazy(() => import('./pages/AdminPanelPage'));

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const RouteFallback: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center text-sm text-slate-500">
    Cargando...
  </div>
);

const NotFoundPage: React.FC = () => (
  <main className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
    <h1 className="font-display text-2xl font-bold text-slate-950">Página no encontrada</h1>
    <p className="text-sm text-slate-600">
      El enlace que buscas no existe o fue movido.
    </p>
    <Link
      to="/"
      className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800"
    >
      Ir al inicio
    </Link>
  </main>
);

const AppShell: React.FC = () => {
  const { pathname } = useLocation();
  const [manualOpen, setManualOpen] = useState(false);
  const [supportWhatsapp, setSupportWhatsapp] = useState<string>('');

  useEffect(() => {
    apiFetch<{ support_whatsapp?: string }>('/public/config', { cacheTtlMs: 300_000 })
      .then((cfg) => {
        if (cfg.support_whatsapp) setSupportWhatsapp(cfg.support_whatsapp);
      })
      .catch(() => {});
  }, []);

  const knownFirstSegments = new Set([
    'explorar',
    'login',
    'register',
    'vendedor',
    'dashboard',
    'admin',
    'privacidad',
  ]);
  const segments = pathname.split('/').filter(Boolean);
  const isStoreRoute = segments.length === 1 && !knownFirstSegments.has(segments[0]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <ScrollToTop />
      {!isStoreRoute && <RatesTicker />}
      <Header onOpenManual={() => setManualOpen(true)} />

      <div className="flex-1">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/explorar" element={<MarketplacePage />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/vendedor" element={<Navigate to="/login" replace />} />
            <Route path="/admin/login" element={<AuthPage mode="admin" />} />
            <Route path="/dashboard" element={<VendorDashboardPage />} />
            <Route path="/admin/panel" element={<AdminPanelPage />} />
            <Route path="/:slug" element={<StorePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </div>

      <Footer supportWhatsapp={supportWhatsapp} />
      <CartDrawer />
      <ManualModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        supportWhatsapp={supportWhatsapp}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <AppShell />
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
