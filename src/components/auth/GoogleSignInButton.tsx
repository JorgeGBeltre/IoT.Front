import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with';
      shape?: 'rectangular' | 'pill';
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gisLoadPromise: Promise<boolean> | null = null;

function loadGoogleIdentityScript(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(true);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)), { once: true });
      existing.addEventListener('error', () => {
        gisLoadPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => {
      gisLoadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export { resolveEffectiveGoogleClientId } from '../../shared/utils/googleAuth';

export interface GoogleSignInButtonProps {
  clientId: string;
  dividerText: string;
  buttonText: string;
  locale: 'es' | 'en';
  context?: 'signin' | 'signup';
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  onCredential: (idToken: string) => void;
  onUnavailable: (reason: 'not_configured' | 'script_blocked') => void;
}

/**
 * Botón oficial delineado de Google Sign-In alineado con el diseño de `Wandroid`
 * (`ic_google.xml` 4 colores + borde 1.5px + radio 16px) e integrado con Google Identity Services.
 */
export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  clientId,
  dividerText,
  buttonText,
  locale,
  context = 'signin',
  disabled = false,
  loading = false,
  compact = false,
  onCredential,
  onUnavailable
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  const [gisReady, setGisReady] = useState<boolean>(false);
  const [gisFailed, setGisFailed] = useState<boolean>(false);

  const normalizedClientId = clientId.trim();

  useEffect(() => {
    let active = true;
    if (!normalizedClientId) {
      setGisReady(false);
      return () => {
        active = false;
      };
    }

    loadGoogleIdentityScript().then((ok) => {
      if (!active) return;
      setGisReady(ok);
      setGisFailed(!ok);
    });

    return () => {
      active = false;
    };
  }, [normalizedClientId]);

  useEffect(() => {
    if (!gisReady || !normalizedClientId || !overlayRef.current || !window.google?.accounts?.id) {
      return;
    }

    const renderOverlayButton = () => {
      const host = overlayRef.current;
      const gsi = window.google?.accounts?.id;
      if (!host || !gsi) return;

      const measuredWidth = Math.max(
        220,
        Math.min(400, Math.round(containerRef.current?.getBoundingClientRect().width || 358))
      );

      gsi.initialize({
        client_id: normalizedClientId,
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
        context,
        callback: (res) => {
          if (res?.credential) {
            callbackRef.current(res.credential);
          }
        }
      });

      host.innerHTML = '';
      gsi.renderButton(host, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: context === 'signup' ? 'signup_with' : 'signin_with',
        shape: 'rectangular',
        width: measuredWidth,
        locale
      });
    };

    renderOverlayButton();

    const observer =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(() => renderOverlayButton())
        : null;
    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer?.disconnect();
    };
  }, [gisReady, normalizedClientId, context, locale]);

  const handleFallbackClick = () => {
    if (disabled || loading) return;
    if (!normalizedClientId) {
      onUnavailable('not_configured');
      return;
    }
    if (gisFailed || !gisReady) {
      onUnavailable('script_blocked');
    }
  };

  const heightClass = compact ? 'h-11' : 'h-12';

  return (
    <div className="pt-1 space-y-3.5">
      {/* Divisor estilo Wandroid ("o continúa con" / "or continue with") */}
      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--iot-surface-border)]" />
        <span className="text-xs font-medium text-[var(--iot-ink-tertiary)] select-none">
          {dividerText}
        </span>
        <div className="h-px flex-1 bg-[var(--iot-surface-border)]" />
      </div>

      {/* Superficie visual fiel a Wandroid + overlay interactivo GIS para popup FedCM confiable */}
      <div ref={containerRef} className="relative w-full">
        <button
          type="button"
          data-testid="google-signin-button"
          disabled={disabled || loading}
          onClick={handleFallbackClick}
          className={`w-full ${heightClass} px-4 rounded-2xl border-[1.5px] border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/60 hover:bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)] font-semibold text-sm transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--iot-primary)]" />
          ) : (
            <svg
              aria-hidden="true"
              className="h-5 w-5 flex-shrink-0"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.83z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          <span>{buttonText}</span>
        </button>

        {gisReady && normalizedClientId && !disabled && !loading && (
          <div
            ref={overlayRef}
            aria-label={buttonText}
            className="absolute inset-0 overflow-hidden rounded-2xl opacity-[0.001] cursor-pointer flex items-center justify-center"
          />
        )}
      </div>
    </div>
  );
};
