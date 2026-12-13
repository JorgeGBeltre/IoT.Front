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
