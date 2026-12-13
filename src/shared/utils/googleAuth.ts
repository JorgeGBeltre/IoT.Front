/**
 * Resuelve el Google OAuth Web Client ID priorizando la variable de entorno del frontend
 * (`VITE_GOOGLE_CLIENT_ID`) y cayendo al valor público expuesto por `GET /api/v1/auth/config`.
 */
export function resolveEffectiveGoogleClientId(
  envClientId?: string | null,
  serverClientId?: string | null
): string {
  const fromEnv = (envClientId ?? '').trim();
  if (fromEnv.length > 0 && !fromEnv.startsWith('YOUR_')) {
    return fromEnv;
  }
  const fromServer = (serverClientId ?? '').trim();
  if (fromServer.length > 0 && !fromServer.startsWith('YOUR_')) {
    return fromServer;
  }
  return '';
}

/**
 * Valida y normaliza un destino interno post-login (p.ej. `/oauth/consent?client_id=...`),
 * bloqueando cualquier intento de open-redirect hacia esquemas externos (`https://`, `javascript:`)
 * o rutas protocol-relative (`//evil.example`, `/\evil.example`).
 */
export function sanitizeInternalReturnPath(
  candidate?: string | null,
  fallback = '/dashboard'
): string {
  const raw = (candidate ?? '').trim();
  if (!raw || raw.length > 2048) {
    return fallback;
  }
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return fallback;
  }
  if (/[\r\n\0]/.test(raw)) {
    return fallback;
  }
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login/')) {
    return fallback;
  }
  return raw;
}
