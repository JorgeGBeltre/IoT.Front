import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';
import { generateUuid } from '../utils/uuid';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

/**
 * Cliente HTTP único de la plataforma.
 *
 *  - El tenant lo resuelve el backend desde la claim `tenant_id` firmada en el JWT.
 *  - Ante un 401 intenta renovar la sesión una vez mediante `/auth/refresh` (usando
 *    `refreshToken` o la cookie HttpOnly `iot_refresh_token`) antes de cerrar la sesión.
 */
export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

let refreshInFlight: Promise<string | null> | null = null;

export async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const storedRefresh = useAuthStore.getState().refreshToken;
    try {
      const response = await axios.post<{
        token: string;
        refreshToken?: string;
      }>(
        `${BASE_URL}/auth/refresh`,
        { refreshToken: storedRefresh ?? undefined },
        { withCredentials: true, timeout: 10000 }
      );
      if (response.data?.token) {
        useAuthStore.getState().setTokens(response.data.token, response.data.refreshToken);
        return response.data.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  const method = (config.method ?? 'get').toLowerCase();
  if (['post', 'put', 'patch'].includes(method) && !config.headers.get('Idempotency-Key')) {
    config.headers.set('Idempotency-Key', generateUuid());
  }
  return config;
});

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retriedAfterRefresh?: boolean;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalConfig = error.config as RetryableConfig | undefined;
    const requestUrl = originalConfig?.url ?? '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/google') ||
      requestUrl.includes('/auth/config') ||
      requestUrl.includes('/auth/refresh');

    if (error.response?.status === 401 && originalConfig && !originalConfig._retriedAfterRefresh && !isAuthEndpoint) {
      originalConfig._retriedAfterRefresh = true;
      const newToken = await tryRefreshAccessToken();
      if (newToken) {
        originalConfig.headers.set('Authorization', `Bearer ${newToken}`);
        return apiClient(originalConfig);
      }
    }

    if (error.response?.status === 401 && !isAuthEndpoint) {
      useAuthStore.getState().logout();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('iot:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);
