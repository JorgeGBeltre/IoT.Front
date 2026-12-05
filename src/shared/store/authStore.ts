import { create } from 'zustand';
import type { Tenant, UserProfile } from '../../types';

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

const getBrowserStorage = (): Storage | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

const readStorageItem = (key: string): string | null => getBrowserStorage()?.getItem(key) ?? null;

const writeStorageItem = (key: string, value: string): void => {
  getBrowserStorage()?.setItem(key, value);
};

const removeStorageItem = (key: string): void => {
  getBrowserStorage()?.removeItem(key);
};

const decodeJwtPayload = (token: string | null | undefined): Record<string, unknown> | null => {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2 || !parts[1]) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = globalThis.atob(padded);
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Decodifica el claim `exp` (segundos UNIX) de un JWT sin verificar la firma. */
const getJwtExp = (token: string): number | null => {
  const payload = decodeJwtPayload(token);
  const exp = payload?.exp;
  return typeof exp === 'number' ? exp : null;
};

/** Extrae el claim `tenant_id` (o `tenantId`) del JWT activo para evitar desincronización con localStorage. */
export const extractJwtTenantId = (token: string | null | undefined): string => {
  const payload = decodeJwtPayload(token);
  if (!payload) return '';
  const raw = payload.tenant_id ?? payload.tenantId;
  return typeof raw === 'string' ? raw.trim() : '';
};

/**
 * Reconcilia el tenant activo garantizando que un UUID obsoleto en localStorage nunca suplante
 * al `tenant_id` firmado en el JWT ni sobreviva fuera de la lista autorizada por el backend.
 */
export const reconcileAuthorizedTenantId = (params: {
  storedTenantId?: string | null;
  jwtTenantId?: string | null;
  tenants?: Tenant[];
}): string => {
  const stored = (params.storedTenantId ?? '').trim();
  const jwtTenant = (params.jwtTenantId ?? '').trim();
  const tenants = params.tenants ?? [];

  if (jwtTenant) {
    const matchedJwtTenant = tenants.find((t) => t.id.toLowerCase() === jwtTenant.toLowerCase());
    return matchedJwtTenant ? matchedJwtTenant.id : jwtTenant;
  }

  if (tenants.length > 0) {
    const matchedStored = stored
      ? tenants.find((t) => t.id.toLowerCase() === stored.toLowerCase())
      : undefined;
    return matchedStored ? matchedStored.id : tenants[0].id;
  }

  return stored;
};

/**
 * Lee el token persistido y lo DESCARTA si ya expiró (con 30s de margen), limpiando
 * localStorage. Así, al recargar con un token vencido, la sesión se cierra limpiamente
 * en vez de dejar isAuthenticated=true y caer en un bucle de 401.
 */
const readValidStoredToken = (): string | null => {
  // Nunca persistir refresh tokens de larga vida en localStorage; el backend gestiona
  // la cookie HttpOnly `iot_refresh_token` (/api/v1/auth).
  removeStorageItem('iot_refresh_token');
  const token = readStorageItem('iot_auth_token');
  if (!token) return null;
  const exp = getJwtExp(token);
  if (exp !== null && exp * 1000 <= Date.now() + 30_000) {
    removeStorageItem('iot_auth_token');
    removeStorageItem('iot_auth_user');
    return null;
  }
  return token;
};

const initialToken = readValidStoredToken();
const initialTenantId = initialToken
  ? reconcileAuthorizedTenantId({
      storedTenantId: readStorageItem('iot_tenant_id'),
      jwtTenantId: extractJwtTenantId(initialToken),
      tenants: []
    })
  : (readStorageItem('iot_tenant_id') ?? '');

if (initialToken && initialTenantId && readStorageItem('iot_tenant_id') !== initialTenantId) {
  writeStorageItem('iot_tenant_id', initialTenantId);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: initialToken,
  refreshToken: null,
  user: initialToken ? safeParse<UserProfile>(readStorageItem('iot_auth_user')) : null,
  currentTenantId: initialTenantId,
  tenants: [],
  isAuthenticated: Boolean(initialToken),

  setAuth: (token, user, tenantId) => {
    writeStorageItem('iot_auth_token', token);
    writeStorageItem('iot_auth_user', JSON.stringify(user));
    removeStorageItem('iot_refresh_token');
    const jwtTenant = extractJwtTenantId(token);
    const effectiveTenant =
      tenantId ||
      user?.tenantId ||
      jwtTenant ||
      reconcileAuthorizedTenantId({
        storedTenantId: get().currentTenantId,
        jwtTenantId: jwtTenant,
        tenants: get().tenants
      });
    if (effectiveTenant) {
      writeStorageItem('iot_tenant_id', effectiveTenant);
    }
    set({
      token,
      refreshToken: null,
      user,
      currentTenantId: effectiveTenant,
      isAuthenticated: true
    });
  },

  setTokens: (token) => {
    writeStorageItem('iot_auth_token', token);
    removeStorageItem('iot_refresh_token');
    const nextTenant = reconcileAuthorizedTenantId({
      storedTenantId: get().currentTenantId,
      jwtTenantId: extractJwtTenantId(token),
      tenants: get().tenants
    });
    if (nextTenant) {
      writeStorageItem('iot_tenant_id', nextTenant);
    }
    set((state) => ({
      token,
      refreshToken: null,
      currentTenantId: nextTenant || state.currentTenantId,
      isAuthenticated: true
    }));
  },

  setUser: (user) => {
    writeStorageItem('iot_auth_user', JSON.stringify(user));
    set({ user });
  },

  setTenantId: (tenantId) => {
    writeStorageItem('iot_tenant_id', tenantId);
    set({ currentTenantId: tenantId });
  },

  setTenants: (tenants) => {
    set((state) => {
      const nextTenant = reconcileAuthorizedTenantId({
        storedTenantId: state.currentTenantId,
        jwtTenantId: extractJwtTenantId(state.token),
        tenants
      });
      if (nextTenant && nextTenant !== state.currentTenantId) {
        writeStorageItem('iot_tenant_id', nextTenant);
        return { tenants, currentTenantId: nextTenant };
      }
      return { tenants };
    });
  },

  logout: () => {
    removeStorageItem('iot_auth_token');
    removeStorageItem('iot_refresh_token');
    removeStorageItem('iot_auth_user');
    removeStorageItem('iot_tenant_id');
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
