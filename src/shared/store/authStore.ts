import { create } from 'zustand';
import { Tenant, UserProfile } from '../../types';

interface AuthState {
  token: string | null;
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

  setAuth: (token: string, user: UserProfile, tenantId?: string) => void;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  token: localStorage.getItem('iot_auth_token'),
  user: safeParse<UserProfile>(localStorage.getItem('iot_auth_user')),
  currentTenantId: localStorage.getItem('iot_tenant_id') ?? '',
  tenants: [],
  isAuthenticated: Boolean(localStorage.getItem('iot_auth_token')),

  setAuth: (token, user, tenantId) => {
    localStorage.setItem('iot_auth_token', token);
    localStorage.setItem('iot_auth_user', JSON.stringify(user));
    const effectiveTenant = tenantId ?? get().currentTenantId;
    if (effectiveTenant) {
      localStorage.setItem('iot_tenant_id', effectiveTenant);
    }
    set({
      token,
      user,
      currentTenantId: effectiveTenant,
      isAuthenticated: true
    });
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
    localStorage.removeItem('iot_auth_user');
    localStorage.removeItem('iot_tenant_id');
    set({
      token: null,
      user: null,
      currentTenantId: '',
      tenants: [],
      isAuthenticated: false
    });
  }
}));
