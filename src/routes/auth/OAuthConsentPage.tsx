import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  Link2,
  Loader2,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/store/authStore';
import { ThemeToggle } from '../../components/ui/theme-toggle';

interface ConsentEndpointPreview {
  endpointId: string;
  displayName: string;
  roomHint?: string | null;
  applianceKind: string;
}

interface OAuthConsentContextResponse {
  clientId: string;
  provider: string;
  providerDisplayName: string;
  redirectUri: string;
  tenantId: string;
  eligibleEndpointCount: number;
  endpoints: ConsentEndpointPreview[];
}

const COPY = {
  es: {
    badge: 'Vinculación OAuth 2.0 Domótica',
    titlePrefix: 'Conectar con',
    subtitle:
      'Autoriza el control por voz y rutinas domóticas sobre los interruptores, luces y sensores compatibles de tu espacio.',
    signedInAs: 'Cuenta activa',
    eligibleHeader: 'Equipos compatibles que se sincronizarán',
    noEligible:
      'Aún no tienes interruptores o sensores domóticos registrados. Puedes vincular tu cuenta ahora y tus futuros relés aparecerán automáticamente.',
    permissionsTitle: 'Permisos concedidos al asistente',
    perm1: 'Descubrir nombres, habitaciones y canales de tus interruptores y sensores de hogar.',
    perm2: 'Consultar estado en tiempo real (encendido/apagado, temperatura, nivel) y recibir reportes instantáneos al pulsar botones físicos.',
    perm3: 'Ejecutar comandos de encendido y apagado en línea (sin encolar órdenes diferidas cuando un equipo esté sin conexión).',
    safetyNote:
      'Protección física activa: los rastreadores GPS vehiculares, relés de corte de motor y validadores de transporte quedan excluidos automáticamente.',
    approveBtn: 'Autorizar y vincular cuenta',
    approving: 'Generando código seguro…',
    cancelBtn: 'Cancelar',
    invalidTitle: 'Solicitud de vinculación no válida',
    backDashboard: 'Ir al panel principal'
  },
  en: {
    badge: 'Smart Home OAuth 2.0 Linking',
    titlePrefix: 'Connect with',
    subtitle:
      'Authorize voice control and smart home routines for compatible switches, lights, and sensors in your space.',
    signedInAs: 'Signed in as',
    eligibleHeader: 'Compatible devices to synchronize',
    noEligible:
      'You have no smart-home switches or sensors registered yet. You can link now and future Wi-Fi relays will sync automatically.',
    permissionsTitle: 'Permissions granted to the assistant',
    perm1: 'Discover names, rooms, and channels of your household switches and sensors.',
    perm2: 'Query real-time status (on/off, temperature, level) and receive instant updates when physical buttons are pressed.',
    perm3: 'Execute live on/off commands (offline queueing is disabled for safety when a device is disconnected).',
    safetyNote:
      'Physical safety lock: vehicle GPS trackers, immobilization relays, and transit validators are automatically excluded.',
    approveBtn: 'Authorize & link account',
    approving: 'Issuing authorization code…',
    cancelBtn: 'Cancel',
    invalidTitle: 'Invalid account-linking request',
    backDashboard: 'Go to dashboard'
  }
};

function isSafeExternalOAuthRedirect(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') return true;
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const OAuthConsentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [lang, setLang] = useState<'es' | 'en'>('es');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contextData, setContextData] = useState<OAuthConsentContextResponse | null>(null);

  const t = COPY[lang];

  const clientId = searchParams.get('client_id') ?? '';
  const redirectUri = searchParams.get('redirect_uri') ?? '';
  const responseType = searchParams.get('response_type') ?? 'code';
  const state = searchParams.get('state') ?? '';
  const scope = searchParams.get('scope') ?? undefined;
  const codeChallenge = searchParams.get('code_challenge') ?? undefined;
  const codeChallengeMethod = searchParams.get('code_challenge_method') ?? undefined;

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.get<OAuthConsentContextResponse>(
          '/integrations/smart-home/oauth-context',
          {
            params: {
              client_id: clientId,
              redirect_uri: redirectUri,
              response_type: responseType,
              state,
              code_challenge: codeChallenge,
              code_challenge_method: codeChallengeMethod
            }
          }
        );
        if (active) {
          setContextData(res.data);
        }
      } catch (e: unknown) {
        if (!active) return;
        const err = e as { response?: { data?: { detail?: string; error_description?: string } }; message?: string };
        setError(
          err?.response?.data?.detail ??
            err?.response?.data?.error_description ??
            err?.message ??
            'No se pudo validar el cliente OAuth 2.0.'
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clientId, redirectUri, responseType, state, codeChallenge, codeChallengeMethod]);

  const submitDecision = async (approved: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.post<{ redirectUrl: string }>(
        '/integrations/smart-home/oauth-approve',
        {
          clientId,
          redirectUri,
          state,
          approved,
          scope,
          codeChallenge,
          codeChallengeMethod
        }
      );
      const target = res.data?.redirectUrl ?? '';
      if (!isSafeExternalOAuthRedirect(target)) {
        throw new Error('URL de retorno OAuth no permitida por política HTTPS.');
      }
      window.location.assign(target);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } }; message?: string };
      setError(err?.response?.data?.detail ?? err?.message ?? 'No se pudo completar la autorización.');
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[var(--iot-surface-0)] px-4 py-10 text-[var(--iot-ink-primary)]">
      <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'es' ? 'en' : 'es'))}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 text-xs font-semibold text-[var(--iot-ink-secondary)] transition hover:text-[var(--iot-ink-primary)]"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{lang.toUpperCase()}</span>
        </button>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-lg rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-xl sm:p-8">
        <div className="mb-5 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--iot-primary-soft)] px-3 py-1 text-xs font-semibold text-[var(--iot-primary)]">
            <Link2 className="h-3.5 w-3.5" />
            <span>{t.badge}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--iot-ink-secondary)]">
            <Layers className="h-4 w-4 text-[var(--iot-primary)]" />
            <span>IoT Nexus</span>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 text-sm text-[var(--iot-ink-secondary)]">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-[var(--iot-primary)]" />
            <span>Validando parámetros de seguridad OAuth 2.0…</span>
          </div>
        ) : !contextData ? (
          <div className="space-y-4 py-4">
            <div className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600 dark:text-red-400">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">{t.invalidTitle}</p>
                <p className="mt-1 text-xs opacity-90">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="w-full rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] py-2.5 text-xs font-semibold text-[var(--iot-ink-primary)] transition hover:bg-[var(--iot-surface-3)]"
            >
              {t.backDashboard}
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[var(--iot-ink-primary)]">
                {t.titlePrefix} {contextData.providerDisplayName}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--iot-ink-secondary)]">
                {t.subtitle}
              </p>
            </div>

            {user && (
              <div className="flex items-center justify-between rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--iot-ink-secondary)]">{t.signedInAs}</span>
                <span className="font-semibold text-[var(--iot-ink-primary)]">
                  {user.email || user.username}
                </span>
              </div>
            )}

            <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                <span>{t.eligibleHeader}</span>
                <span className="rounded-full bg-[var(--iot-primary-soft)] px-2 py-0.5 text-[11px] text-[var(--iot-primary)]">
                  {contextData.eligibleEndpointCount}
                </span>
              </div>
              {contextData.endpoints.length === 0 ? (
                <p className="text-xs text-[var(--iot-ink-secondary)]">{t.noEligible}</p>
              ) : (
                <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1 text-xs">
                  {contextData.endpoints.map((ep) => (
                    <li
                      key={ep.endpointId}
                      className="flex items-center justify-between rounded-lg bg-[var(--iot-surface-1)] px-2.5 py-1.5"
                    >
                      <span className="flex items-center gap-2 font-medium text-[var(--iot-ink-primary)]">
                        <Cpu className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                        <span>{ep.displayName}</span>
                      </span>
                      <span className="text-[11px] text-[var(--iot-ink-secondary)]">
                        {ep.roomHint ? `${ep.roomHint} · ${ep.applianceKind}` : ep.applianceKind}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)]">
              <p className="font-semibold text-[var(--iot-ink-primary)]">{t.permissionsTitle}</p>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iot-success)]" />
                <span>{t.perm1}</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iot-success)]" />
                <span>{t.perm2}</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--iot-success)]" />
                <span>{t.perm3}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-[11px] text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t.safetyNote}</span>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitDecision(false)}
                className="flex-1 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] py-2.5 text-xs font-semibold text-[var(--iot-ink-secondary)] transition hover:text-[var(--iot-ink-primary)] disabled:opacity-50"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitDecision(true)}
                className="flex flex-[1.6] items-center justify-center gap-2 rounded-xl bg-[var(--iot-primary)] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{submitting ? t.approving : t.approveBtn}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OAuthConsentPage;
