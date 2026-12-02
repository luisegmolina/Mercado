import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { License, Product, SafeUser, Store } from '../types';
import { apiFetch, clearApiCache, setAuthToken } from '../utils/api';

interface AuthState {
  role: 'vendor' | 'admin' | null;
  user: SafeUser | null;
  store: Store | null;
  products: Product[];
  license: License | null;
}

interface AuthContextValue extends AuthState {
  isAuthenticated: boolean;
  loginVendor: (whatsapp: string, password: string) => Promise<void>;
  registerVendor: (payload: {
    whatsapp: string;
    owner_name: string;
    password: string;
    store_name: string;
    province_id: string;
    municipality_id?: string;
    license_code: string;
    description?: string;
    address?: string;
    schedule?: string;
  }) => Promise<void>;
  loginAdmin: (password: string) => Promise<void>;
  bootstrapAdmin: (password: string, supportWhatsapp?: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMPTY_STATE: AuthState = {
  role: null,
  user: null,
  store: null,
  products: [],
  license: null,
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(EMPTY_STATE);

  const refreshSession = useCallback(async () => {
    const data = await apiFetch<{
      role: 'vendor' | 'admin';
      user?: SafeUser;
      store?: Store | null;
      products?: Product[];
      license?: License | null;
    }>('/me');

    if (data.role === 'admin') {
      setState({
        role: 'admin',
        user: null,
        store: null,
        products: [],
        license: null,
      });
    } else {
      setState({
        role: 'vendor',
        user: data.user ?? null,
        store: data.store ?? null,
        products: data.products ?? [],
        license: data.license ?? null,
      });
    }
  }, []);

  const loginVendor = useCallback(
    async (whatsapp: string, password: string) => {
      const data = await apiFetch<{ token: string }>('/login', {
        method: 'POST',
        body: { whatsapp, password },
        skipAuth: true,
      });
      setAuthToken(data.token);
      await refreshSession();
    },
    [refreshSession],
  );

  const registerVendor = useCallback(
    async (payload: Parameters<AuthContextValue['registerVendor']>[0]) => {
      const data = await apiFetch<{ token: string }>('/register', {
        method: 'POST',
        body: payload,
        skipAuth: true,
      });
      setAuthToken(data.token);
      await refreshSession();
    },
    [refreshSession],
  );

  const loginAdmin = useCallback(
    async (password: string) => {
      const data = await apiFetch<{ token: string }>('/admin/login', {
        method: 'POST',
        body: { password },
        skipAuth: true,
      });
      setAuthToken(data.token);
      setState({
        role: 'admin',
        user: null,
        store: null,
        products: [],
        license: null,
      });
    },
    [],
  );

  const bootstrapAdmin = useCallback(
    async (password: string, supportWhatsapp?: string) => {
      const data = await apiFetch<{ token: string }>('/admin/bootstrap', {
        method: 'POST',
        body: { password, support_whatsapp: supportWhatsapp },
        skipAuth: true,
      });
      setAuthToken(data.token);
      setState({
        role: 'admin',
        user: null,
        store: null,
        products: [],
        license: null,
      });
    },
    [],
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    clearApiCache();
    setState(EMPTY_STATE);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      isAuthenticated: state.role !== null,
      loginVendor,
      registerVendor,
      loginAdmin,
      bootstrapAdmin,
      refreshSession,
      logout,
    }),
    [state, loginVendor, registerVendor, loginAdmin, bootstrapAdmin, refreshSession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
