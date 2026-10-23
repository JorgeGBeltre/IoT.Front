import axios, { AxiosError } from 'axios';
import { useAuthStore } from '../store/authStore';

/**
 * Cliente HTTP único de la plataforma.
 *
 * Reglas de autenticación (ADR-004):
 *  - El tenant lo resuelve el backend exclusivamente desde la claim `tenant_id`
 *    firmada en el JWT. El cliente NUNCA envía `X-Tenant-Id`: enviarlo sería
 *    exactamente el vector de spoofing que la arquitectura cierra.
 *  - El JWT se añade automáticamente en todas las requests autenticadas.
 *  - Un 401 cierra la sesión local y emite un evento `iot:unauthorized` para
 *    que el router redirija al login.
 */
export const apiClient = axios.create({
  // Por defecto RELATIVO (same-origin tras nginx). Se puede sobre-escribir con
  // VITE_API_URL en build para despliegues cross-origin.
  baseURL: (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  // Idempotency-Key: sólo en POST/PUT/PATCH y si el caller no lo definió.
  const method = (config.method ?? 'get').toLowerCase();
  if (['post', 'put', 'patch'].includes(method) && !config.headers.get('Idempotency-Key')) {
    config.headers.set('Idempotency-Key', crypto.randomUUID());
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('iot:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);
