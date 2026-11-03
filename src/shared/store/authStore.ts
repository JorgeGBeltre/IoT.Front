import { create } from 'zustand';
import { Tenant, UserProfile } from '../../types';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  /**
   * Tenant actualmente visible para el usuario. Se deriva del claim JWT al login;
   * el usuario puede cambiar entre tenants autorizados sólo si el backend lo permite.
   */
  currentTenantId: string;
  /**
   * Tenants que el backend declara accesibles para el usuario autenticado.
   * NUNCA se hardcodean en el frontend — se cargan desde el API tras login.
   */
  tenants: Tenant[];
  isAuthenticated: boolean;

  setAuth: (token: string, user: UserProfile, tenantId?: string, refreshToken?: string | null) => void;
  setTokens: (token: string, refreshToken?: string | null) => void;
  setUser: (user: UserProfile) => void;
  setTenantId: (tenantId: string) => void;
  setTenants: (tenants: Tenant[]) => void;
  logout: () => void;
}

const safeParse = <T,>(raw: string | null): T | null => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/** Decodifica el claim `exp` (segundos UNIX) de un JWT sin verificar la firma. */
const getJwtExp = (token: string): number | null => {
  try {
    const payload = token.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: number }).exp;
    return typeof exp === 'number' ? exp : null;
  } catch {
    return null;
  }
};

/**
 * Lee el token persistido y lo DESCARTA si ya expiró (con 30s de margen), limpiando
 * localStorage. Así, al recargar con un token vencido, la sesión se cierra limpiamente
 * en vez de dejar isAuthenticated=true y caer en un bucle de 401.
 */
const readValidStoredToken = (): string | null => {
  const token = localStorage.getItem('iot_auth_token');
  if (!token) return null;
  const exp = getJwtExp(token);
  if (exp !== null && exp * 1000 <= Date.now() + 30_000) {
    // Si existe refresh token vigente, mantenemos la sesión recuperable para el interceptor HTTP
    const refresh = localStorage.getItem('iot_refresh_token');
    const refreshExp = refresh ? getJwtExp(refresh) : null;
    if (refresh && (refreshExp === null || refreshExp * 1000 > Date.now() + 30_000)) {
      return token;
    }
    localStorage.removeItem('iot_auth_token');
    localStorage.removeItem('iot_refresh_token');
    localStorage.removeItem('iot_auth_user');
    return null;
  }
  return token;
};

const initialToken = readValidStoredToken();
const initialRefreshToken = initialToken ? localStorage.getItem('iot_refresh_token') : null;

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initialToken,
  refreshToken: initialRefreshToken,
  user: initialToken ? safeParse<UserProfile>(localStorage.getItem('iot_auth_user')) : null,
  currentTenantId: localStorage.getItem('iot_tenant_id') ?? '',
  tenants: [],
  isAuthenticated: Boolean(initialToken),

  setAuth: (token, user, tenantId, refreshToken) => {
    localStorage.setItem('iot_auth_token', token);
    localStorage.setItem('iot_auth_user', JSON.stringify(user));
    if (refreshToken) {
      localStorage.setItem('iot_refresh_token', refreshToken);
    }
    const effectiveTenant = tenantId ?? get().currentTenantId;
    if (effectiveTenant) {
      localStorage.setItem('iot_tenant_id', effectiveTenant);
    }
    set({
      token,
      refreshToken: refreshToken ?? get().refreshToken,
      user,
      currentTenantId: effectiveTenant,
      isAuthenticated: true
    });
  },

  setTokens: (token, refreshToken) => {
    localStorage.setItem('iot_auth_token', token);
    if (refreshToken) {
      localStorage.setItem('iot_refresh_token', refreshToken);
    }
    set((state) => ({
      token,
      refreshToken: refreshToken ?? state.refreshToken,
      isAuthenticated: true
    }));
  },

  setUser: (user) => {
    localStorage.setItem('iot_auth_user', JSON.stringify(user));
    set({ user });
  },

  setTenantId: (tenantId) => {
    localStorage.setItem('iot_tenant_id', tenantId);
    set({ currentTenantId: tenantId });
  },

  setTenants: (tenants) => {
    set((state) => {
      // Si no hay tenant activo pero el backend devolvió al menos uno, usar el primero.
      if (!state.currentTenantId && tenants.length > 0) {
        localStorage.setItem('iot_tenant_id', tenants[0].id);
        return { tenants, currentTenantId: tenants[0].id };
      }
      return { tenants };
    });
  },

  logout: () => {
    localStorage.removeItem('iot_auth_token');
    localStorage.removeItem('iot_refresh_token');
    localStorage.removeItem('iot_auth_user');
    localStorage.removeItem('iot_tenant_id');
    set({
      token: null,
      refreshToken: null,
      user: null,
      currentTenantId: '',
      tenants: [],
      isAuthenticated: false
    });
  }
}));
