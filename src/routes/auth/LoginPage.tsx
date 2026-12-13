import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Layers,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
  Globe,
  ChevronDown
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/store/authStore';
import { ThemeToggle } from '../../components/ui/theme-toggle';
import {
  GoogleSignInButton,
  resolveEffectiveGoogleClientId
} from '../../components/auth/GoogleSignInButton';
import { sanitizeInternalReturnPath } from '../../shared/utils/googleAuth';
import type { UserProfile } from '../../types';

type ViewState = 'signin' | 'register' | 'force-change' | 'forgot' | 'otp' | 'reset' | 'reset-done';
type Language = 'es' | 'en';

interface LoginResponse {
  token: string;
  refreshToken?: string | null;
  tenantId: string;
  userId: string;
  username: string;
  email: string;
  fullName?: string | null;
  role?: string;
  roleName?: string;
  mustChangePassword: boolean;
  expiresAt: string;
}

const DICTIONARY = {
  es: {
    authorizedAccess: 'Acceso autorizado',
    signIn: 'Iniciar sesión',
    enterCredentials: 'Ingresa tus credenciales para acceder',
    usernamePlaceholder: 'Usuario / correo electrónico',
    passwordPlaceholder: 'Contraseña',
    forgotPassword: '¿Olvidaste tu contraseña?',
    enterApp: 'Ingresar a la plataforma',
    validating: 'Validando credenciales…',
    continueWithDivider: 'o continúa con',
    signInWithGoogle: 'Iniciar sesión con Google',
    googleNotConfigured:
      'El inicio de sesión con Google aún no está configurado en este servidor (Authentication:Google:ClientId).',
    googleScriptBlocked:
      'No fue posible conectar con los servicios de identidad de Google. Revisa tu conexión a internet o bloqueador de scripts.',
    createAccountLink: '¿No tienes cuenta? Crear cuenta',
    alreadyHaveAccount: '¿Ya tienes cuenta? Iniciar sesión',
    registerTitle: 'Crear cuenta',
    registerDesc: 'Configura tu espacio personal o empresarial en segundos.',
    fullNamePlaceholder: 'Nombre completo',
    orgPlaceholder: 'Nombre de tu hogar u organización (opcional)',
    registerButton: 'Crear cuenta y entrar',
    // Force change
    forceChangeTag: 'Cambio obligatorio',
    forceChangeTitle: 'Nueva contraseña',
    forceChangeDesc: 'Debes definir una nueva contraseña antes de continuar.',
    currentPwdPlaceholder: 'Contraseña temporal actual',
    newPwdPlaceholder: 'Nueva contraseña',
    confirmPwdPlaceholder: 'Confirmar nueva contraseña',
    saveAndContinue: 'Guardar y continuar',
    // Forgot
    forgotTag: 'Recuperar acceso',
    forgotTitle: 'Recuperar contraseña',
    forgotDesc: 'Enviaremos un código de verificación a tu correo.',
    emailPlaceholder: 'Correo electrónico registrado',
    sendCode: 'Enviar código',
    back: 'Volver',
    // OTP
    otpTag: 'Código de verificación',
    otpTitle: 'Introduce el código',
    otpDesc: 'Revisa tu correo e ingresa los 6 dígitos recibidos.',
    otpPlaceholder: '000000',
    verifyCode: 'Verificar código',
    // Reset
    resetTag: 'Restablecer clave',
    resetTitle: 'Definir contraseña',
    resetDesc: 'Elige una contraseña segura que cumpla con las políticas.',
    resetPassword: 'Restablecer contraseña',
    // Done
    resetDoneTitle: 'Contraseña actualizada',
    resetDoneDesc: 'Tu contraseña se restableció con éxito. Ya puedes iniciar sesión con tus nuevas credenciales.',
    backToLogin: 'Volver al inicio de sesión',
    // Footer & hints
    pwdHint: 'Mínimo 10 caracteres con mayúsculas, minúsculas, un dígito y un símbolo.',
    footerText: 'Tus datos viajan cifrados y cada organización permanece aislada.',
    tagline: 'Enterprise IoT & GPS'
  },
  en: {
    authorizedAccess: 'Authorized access',
    signIn: 'Sign in',
    enterCredentials: 'Enter your credentials',
    usernamePlaceholder: 'Username / email',
    passwordPlaceholder: 'Password',
    forgotPassword: 'Forgot your password?',
    enterApp: 'Enter application',
    validating: 'Validating credentials…',
    continueWithDivider: 'or continue with',
    signInWithGoogle: 'Sign in with Google',
    googleNotConfigured:
      'Google Sign-In is not configured on this server yet (Authentication:Google:ClientId).',
    googleScriptBlocked:
      'Unable to reach Google Identity Services. Check your internet connection or content blocker.',
    createAccountLink: "Don't have an account? Create account",
    alreadyHaveAccount: 'Already have an account? Sign in',
    registerTitle: 'Create account',
    registerDesc: 'Set up your personal or organization space in seconds.',
    fullNamePlaceholder: 'Full name',
    orgPlaceholder: 'Home or organization name (optional)',
    registerButton: 'Create account & sign in',
    // Force change
    forceChangeTag: 'Mandatory update',
    forceChangeTitle: 'Update password',
    forceChangeDesc: 'You must set a new password before continuing.',
    currentPwdPlaceholder: 'Current temporary password',
    newPwdPlaceholder: 'New password',
    confirmPwdPlaceholder: 'Confirm new password',
    saveAndContinue: 'Save and continue',
    // Forgot
    forgotTag: 'Account recovery',
    forgotTitle: 'Reset password',
    forgotDesc: 'We will send a verification code to your email address.',
    emailPlaceholder: 'Registered email address',
    sendCode: 'Send verification code',
    back: 'Back',
    // OTP
    otpTag: 'Security code',
    otpTitle: 'Enter verification code',
    otpDesc: 'Check your inbox and enter the 6-digit code received.',
    otpPlaceholder: '000000',
    verifyCode: 'Verify code',
    // Reset
    resetTag: 'New credentials',
    resetTitle: 'Set new password',
    resetDesc: 'Choose a strong password matching security policies.',
    resetPassword: 'Reset password',
    // Done
    resetDoneTitle: 'Password updated',
    resetDoneDesc: 'Your password was successfully updated. You can now sign in with your new credentials.',
    backToLogin: 'Back to sign in',
    // Footer & hints
    pwdHint: 'At least 10 characters with uppercase, lowercase, numbers and symbols.',
    footerText: 'End-to-end encrypted connection and multi-tenant isolation.',
    tagline: 'Enterprise IoT & GPS'
  }
};

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuthStore();

  const resolvePostLoginDestination = React.useCallback((): string => {
    const stateFrom = (location.state as { from?: string } | null)?.from;
    let queryReturnTo: string | null = null;
    try {
      queryReturnTo = new URLSearchParams(location.search).get('returnTo');
    } catch {
      queryReturnTo = null;
    }
    return sanitizeInternalReturnPath(stateFrom || queryReturnTo, '/dashboard');
  }, [location.search, location.state]);

  const [view, setView] = useState<ViewState>('signin');
  const [lang, setLang] = useState<Language>('es');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Form state compartido entre vistas
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [targetTenantId, setTargetTenantId] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [serverGoogleClientId, setServerGoogleClientId] = useState<string>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const envGoogleClientId =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GOOGLE_CLIENT_ID ?? '';
  const effectiveGoogleClientId = resolveEffectiveGoogleClientId(
    envGoogleClientId,
    serverGoogleClientId
  );

  const t = DICTIONARY[lang];

  React.useEffect(() => {
    if (envGoogleClientId.trim()) {
      return;
    }
    let active = true;
    apiClient
      .get<{ googleEnabled?: boolean; googleClientId?: string | null }>('/auth/config')
      .then((res) => {
        if (!active) return;
        const cid = res.data?.googleClientId?.trim() ?? '';
        if (cid) {
          setServerGoogleClientId(cid);
        }
      })
      .catch(() => {
        // Silencioso si el servidor aún no expone /auth/config o está fuera de línea
      });
    return () => {
      active = false;
    };
  }, [envGoogleClientId]);

  const resetForm = () => {
    setPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setResetToken('');
    setError('');
    setNotice('');
  };

  // Detección de enlace de invitación o reseteo en query string (?token=...&email=...) y limpieza inmediata de URL
  React.useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tokenParam = params.get('token') || params.get('resetToken') || params.get('invite');
      const emailParam = params.get('email');
      const tenantParam = params.get('tenantId') || params.get('tenant');
      const modeParam = params.get('mode');

      if (tenantParam) {
        setTargetTenantId(tenantParam.trim());
      }

      if (tokenParam && emailParam) {
        setIdentifier(emailParam);
        setResetToken(tokenParam);
        setView('reset');
        setNotice(
          lang === 'es'
            ? 'Invitación validada. Por favor define tu contraseña de acceso para comenzar.'
            : 'Invitation validated. Please set your access password to begin.'
        );
      } else if (modeParam === 'forgot') {
        setView('forgot');
      }

      if (tokenParam || emailParam || tenantParam) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // no-op en caso de SSR o parsing issues
    }
  }, [lang]);

  const extractErrorMessage = (e: unknown): string => {
    const err = e as {
      response?: { data?: { detail?: string; message?: string; error?: string } };
      message?: string;
    };
    return (
      err?.response?.data?.detail ??
      err?.response?.data?.message ??
      err?.response?.data?.error ??
      err?.message ??
      (lang === 'es'
        ? 'Operación fallida. Verifica los datos e inténtalo de nuevo.'
        : 'Operation failed. Please verify your credentials and try again.')
    );
  };

  // ---------------------------------------------------------------------------
  // Acción: Login / Registro con Google OIDC
  // ---------------------------------------------------------------------------
  const handleGoogleCredential = async (idToken: string) => {
    setGoogleLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await apiClient.post<LoginResponse>('/auth/google', {
        idToken,
        tenantId: targetTenantId || undefined,
        organizationName: view === 'register' ? organizationName.trim() || undefined : undefined
      });
      const data = res.data;
      const role = data.roleName || data.role || 'Admin';
      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? data.username,
        tenantId: data.tenantId,
        role
      } as UserProfile;

      setAuth(data.token, userProfile, data.tenantId, data.refreshToken);
      navigate(resolvePostLoginDestination(), { replace: true });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleUnavailable = (reason: 'not_configured' | 'script_blocked') => {
    setError(reason === 'not_configured' ? t.googleNotConfigured : t.googleScriptBlocked);
  };

  // ---------------------------------------------------------------------------
  // Acción: Login
  // ---------------------------------------------------------------------------
  const handleSignin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post<LoginResponse>('/auth/login', {
        username: identifier.trim(),
        password,
        tenantId: targetTenantId || undefined
      });
      const data = res.data;

      if (data.mustChangePassword) {
        if (data.tenantId) {
          setTargetTenantId(data.tenantId);
        }
        setNotice(t.forceChangeDesc);
        setView('force-change');
        setLoading(false);
        return;
      }

      const role = data.roleName || data.role || 'Viewer';
      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? data.username,
        tenantId: data.tenantId,
        role
      } as UserProfile;

      setAuth(data.token, userProfile, data.tenantId, data.refreshToken);
      navigate(resolvePostLoginDestination(), { replace: true });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Acción: Registro de nueva cuenta
  // ---------------------------------------------------------------------------
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError(
        lang === 'es'
          ? 'La contraseña y su confirmación no coinciden.'
          : 'Password and confirmation do not match.'
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post<LoginResponse>('/auth/register', {
        fullName: fullName.trim(),
        email: identifier.trim(),
        password,
        organizationName: organizationName.trim() || undefined
      });
      const data = res.data;
      const role = data.roleName || data.role || 'Admin';
      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? fullName.trim(),
        tenantId: data.tenantId,
        role
      } as UserProfile;

      setAuth(data.token, userProfile, data.tenantId, data.refreshToken);
      navigate(resolvePostLoginDestination(), { replace: true });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Acción: Cambiar contraseña temporal
  // ---------------------------------------------------------------------------
  const handleForceChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError(
        lang === 'es'
          ? 'La nueva contraseña y su confirmación no coinciden.'
          : 'New password and confirmation do not match.'
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/change-temporary-password', {
        username: identifier.trim(),
        currentPassword: password,
        newPassword,
        tenantId: targetTenantId || undefined
      });
      setNotice(lang === 'es' ? 'Contraseña actualizada. Iniciando sesión…' : 'Password updated. Signing in…');
      setPassword(newPassword);
      const res = await apiClient.post<LoginResponse>('/auth/login', {
        username: identifier.trim(),
        password: newPassword,
        tenantId: targetTenantId || undefined
      });
      const data = res.data;
      const role = data.roleName || data.role || 'Viewer';
      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? data.username,
        tenantId: data.tenantId,
        role
      } as UserProfile;
      setAuth(data.token, userProfile, data.tenantId, data.refreshToken);
      navigate(resolvePostLoginDestination(), { replace: true });
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Acción: Solicitar OTP
  // ---------------------------------------------------------------------------
  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      await apiClient.post('/auth/forgot-password', {
        email: identifier.trim(),
        tenantId: targetTenantId || undefined
      });
      setNotice(
        lang === 'es'
          ? 'Si el correo existe en el sistema, hemos enviado un código de verificación.'
          : 'If the email exists in our system, a verification code has been sent.'
      );
      setView('otp');
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Acción: Verificar OTP
  // ---------------------------------------------------------------------------
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post<{ resetToken: string }>('/auth/verify-otp', {
        email: identifier.trim(),
        otpCode: otpCode.trim(),
        tenantId: targetTenantId || undefined
      });
      setResetToken(res.data.resetToken);
      setNotice(
        lang === 'es'
          ? 'Código verificado. Ahora define tu nueva contraseña.'
          : 'Code verified. Please set your new password.'
      );
      setView('reset');
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Acción: Reset password
  // ---------------------------------------------------------------------------
  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError(
        lang === 'es'
          ? 'La nueva contraseña y su confirmación no coinciden.'
          : 'New password and confirmation do not match.'
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/reset-password', {
        email: identifier.trim(),
        resetToken,
        newPassword,
        tenantId: targetTenantId || undefined
      });
      setView('reset-done');
      setNotice(t.resetDoneDesc);
    } catch (e) {
      setError(extractErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const goTo = (next: ViewState) => {
    resetForm();
    setView(next);
  };

  return (
    <div className="min-h-screen w-screen flex flex-col lg:flex-row bg-[var(--iot-surface-0)] overflow-x-hidden selection:bg-[var(--iot-primary)] selection:text-white">
      {/* ==================================================================== */}
      {/* PANEL IZQUIERDO: MARCA & IDENTIDAD VISUAL (Fiel a la referencia)     */}
      {/* ==================================================================== */}
      <div className="relative hidden lg:flex lg:w-1/2 min-h-screen bg-[var(--iot-navy)] text-white p-12 xl:p-16 flex-col justify-between overflow-hidden select-none">
        {/* Marca superior (Logo + IoT Nexus + Subtítulo) */}
        <div className="relative z-10 flex items-center gap-4">
          {/* Emblema geométrico circular estilizado con gradiente de la paleta */}
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[var(--iot-navy-hover)] border border-white/15 shadow-lg shadow-black/40 overflow-hidden">
            {/* Anillos de color de la paleta institucional */}
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="url(#nexus-gradient-primary)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="210 70"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                stroke="url(#nexus-gradient-secondary)"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray="50 230"
                strokeDashoffset="180"
              />
              <defs>
                <linearGradient id="nexus-gradient-primary" x1="0" y1="0" x2="100" y2="100">
                  <stop offset="0%" stopColor="var(--iot-primary)" />
                  <stop offset="100%" stopColor="var(--iot-primary-accent)" />
                </linearGradient>
                <linearGradient id="nexus-gradient-secondary" x1="100" y1="100" x2="0" y2="0">
                  <stop offset="0%" stopColor="var(--iot-primary-hover)" />
                  <stop offset="100%" stopColor="var(--iot-primary)" />
                </linearGradient>
              </defs>
            </svg>
            {/* Emblema central de IoT Nexus */}
            <div className="relative z-10 flex items-center justify-center text-white">
              <Layers className="h-6 w-6 text-[var(--iot-accent-300)]" />
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-2xl xl:text-3xl font-black tracking-tight text-white font-sans">
              IoT Nexus
            </span>
            <span className="text-[10px] xl:text-[11px] font-semibold text-[var(--iot-accent-300)]">
              {t.tagline}
            </span>
          </div>
        </div>

        {/* Marca de agua geométrica inferior (arco circular grande de la referencia) */}
        <div className="pointer-events-none absolute -bottom-40 -left-40 h-[640px] w-[640px] rounded-full border-[36px] border-white/[0.04]" />
        <div className="pointer-events-none absolute -bottom-28 -left-28 h-[520px] w-[520px] rounded-full border-[18px] border-white/[0.02]" />

        {/* Barra de acento inferior izquierda (idéntica a la referencia, con la paleta de color del proyecto) */}
        <div className="relative z-10">
          <div className="h-1.5 w-16 rounded-full bg-[var(--iot-primary)] shadow-sm" />
        </div>
      </div>

      {/* ==================================================================== */}
      {/* PANEL DERECHO: FORMULARIO Y CONTROLES (Liquid Crystal + IotAppPalette)*/}
      {/* ==================================================================== */}
      <div className="iot-crystal-canvas relative flex-1 min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-y-auto">
        {/* Controles superiores derechos: Selector de idioma y ThemeToggle */}
        <div className="flex items-center justify-end gap-2.5 z-20">
          {/* Selector de idioma píldora */}
          <button
            type="button"
            onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
            title={lang === 'es' ? 'Switch to English' : 'Cambiar a Español'}
            className="iot-crystal-pill flex items-center gap-1.5 px-3 py-1.5 rounded-full hover:bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="uppercase">{lang}</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {/* Selector de tema */}
          <div className="flex items-center justify-center">
            <ThemeToggle />
          </div>
        </div>

        {/* Tarjeta de Login flotante centrada */}
        <div className="w-full max-w-[430px] mx-auto my-auto py-8">
          {/* Logo compacto para pantallas móviles (oculto en pantallas grandes donde está el panel izquierdo) */}
          <div className="lg:hidden mb-6 flex items-center justify-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--iot-navy)] text-white border border-white/10 shadow-sm">
              <Layers className="h-5 w-5 text-[var(--iot-accent-300)]" />
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-black tracking-tight text-[var(--iot-ink-primary)]">
                IoT Nexus
              </span>
              <span className="text-[9px] font-semibold text-[var(--iot-primary)]">
                {t.tagline}
              </span>
            </div>
          </div>

          <div className="iot-crystal-chrome rounded-[22px] border overflow-hidden transition-all">
            {/* Franja superior de acento con el gradiente de la paleta */}
            <div className="iot-brand-gradient h-1.5 w-full" />

            <div className="p-7 sm:p-9">
              {/* Encabezado dinámico según vista */}
              <div className="mb-6">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--iot-ink-primary)]">
                  {view === 'signin' && t.signIn}
                  {view === 'register' && t.registerTitle}
                  {view === 'force-change' && t.forceChangeTitle}
                  {view === 'forgot' && t.forgotTitle}
                  {view === 'otp' && t.otpTitle}
                  {view === 'reset' && t.resetTitle}
                  {view === 'reset-done' && t.resetDoneTitle}
                </h1>

                <p className="text-xs sm:text-sm text-[var(--iot-ink-secondary)] mt-1">
                  {view === 'signin' && t.enterCredentials}
                  {view === 'register' && t.registerDesc}
                  {view === 'force-change' && t.forceChangeDesc}
                  {view === 'forgot' && t.forgotDesc}
                  {view === 'otp' && t.otpDesc}
                  {view === 'reset' && t.resetDesc}
                  {view === 'reset-done' && t.resetDoneDesc}
                </p>
              </div>

              {/* Mensajes de aviso / error */}
              {notice && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-[var(--iot-primary)]/30 bg-[var(--iot-primary-soft)]/50 p-3 text-xs text-[var(--iot-primary)]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{notice}</span>
                </div>
              )}
              {error && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* -------------------- VISTA: SIGN IN -------------------- */}
              {view === 'signin' && (
                <form onSubmit={handleSignin} className="space-y-4">
                  {/* Campo de Usuario / Email */}
                  <div>
                    <input
                      id="identifier"
                      type="text"
                      autoFocus
                      autoComplete="username"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={t.usernamePlaceholder}
                      className="w-full h-12 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium text-sm transition-all focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                    />
                  </div>

                  {/* Campo de Contraseña con toggle de visibilidad */}
                  <div>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={t.passwordPlaceholder}
                        className="w-full h-12 pl-4 pr-11 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium text-sm transition-all focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] transition-colors p-1"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Enlace de recuperación a la derecha */}
                  <div className="flex justify-end pt-0.5">
                    <button
                      type="button"
                      onClick={() => goTo('forgot')}
                      className="text-xs font-semibold text-[var(--iot-primary)] hover:text-[var(--iot-primary-hover)] hover:underline transition-colors"
                    >
                      {t.forgotPassword}
                    </button>
                  </div>

                  {/* Botón principal de acceso */}
                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="iot-crystal-btn-primary w-full h-12 mt-2 rounded-[var(--radius-button)] font-semibold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t.validating}</span>
                      </>
                    ) : (
                      <span>{t.enterApp}</span>
                    )}
                  </button>

                  <GoogleSignInButton
                    clientId={effectiveGoogleClientId}
                    dividerText={t.continueWithDivider}
                    buttonText={t.signInWithGoogle}
                    locale={lang}
                    context="signin"
                    disabled={loading}
                    loading={googleLoading}
                    onCredential={handleGoogleCredential}
                    onUnavailable={handleGoogleUnavailable}
                  />

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => goTo('register')}
                      className="text-xs font-semibold text-[var(--iot-primary)] hover:text-[var(--iot-primary-hover)] hover:underline transition-colors cursor-pointer"
                    >
                      {t.createAccountLink}
                    </button>
                  </div>
                </form>
              )}

              {/* -------------------- VISTA: REGISTRO -------------------- */}
              {view === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <input
                    type="text"
                    required
                    autoFocus
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.fullNamePlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />
                  <input
                    type="text"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder={t.orgPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="w-full h-11 pl-4 pr-11 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] p-1"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.confirmPwdPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />
                  <p className="text-[11px] text-[var(--iot-ink-secondary)] leading-tight">{t.pwdHint}</p>
                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="iot-crystal-btn-primary w-full h-11 rounded-[var(--radius-button)] font-semibold text-sm transition-all cursor-pointer disabled:opacity-70"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : t.registerButton}
                  </button>

                  <GoogleSignInButton
                    clientId={effectiveGoogleClientId}
                    dividerText={t.continueWithDivider}
                    buttonText={t.signInWithGoogle}
                    locale={lang}
                    context="signup"
                    compact
                    disabled={loading}
                    loading={googleLoading}
                    onCredential={handleGoogleCredential}
                    onUnavailable={handleGoogleUnavailable}
                  />

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => goTo('signin')}
                      className="text-xs font-semibold text-[var(--iot-primary)] hover:underline cursor-pointer"
                    >
                      {t.alreadyHaveAccount}
                    </button>
                  </div>
                </form>
              )}
              {view === 'force-change' && (
                <form onSubmit={handleForceChange} className="space-y-3.5">
                  <input
                    type="text"
                    disabled
                    value={identifier}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 text-[var(--iot-ink-secondary)] text-sm opacity-80 cursor-not-allowed"
                  />

                  <div className="relative">
                    <input
                      id="current"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.currentPwdPlaceholder}
                      className="w-full h-11 pl-4 pr-11 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] p-1"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      id="newpwd"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={10}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t.newPwdPlaceholder}
                      className="w-full h-11 pl-4 pr-11 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] p-1"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  <input
                    id="confirmpwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.confirmPwdPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />

                  <p className="text-[11px] text-[var(--iot-ink-secondary)] leading-tight">{t.pwdHint}</p>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => goTo('signin')}
                      className="px-4 py-2.5 rounded-xl border border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)] text-xs font-semibold text-[var(--iot-ink-secondary)] transition-colors cursor-pointer"
                    >
                      {t.back}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 h-11 rounded-xl bg-[var(--iot-primary)] hover:bg-[var(--iot-primary-hover)] text-white text-xs font-semibold shadow-md shadow-[var(--iot-primary)]/20 transition-all cursor-pointer disabled:opacity-70"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : t.saveAndContinue}
                    </button>
                  </div>
                </form>
              )}

              {/* -------------------- VISTA: OLVIDÓ CONTRASEÑA -------------------- */}
              {view === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoFocus
                    autoComplete="email"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    className="w-full h-12 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => goTo('signin')}
                      className="px-4 py-3 rounded-xl border border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)] text-xs font-semibold text-[var(--iot-ink-secondary)] transition-colors cursor-pointer"
                    >
                      {t.back}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 h-12 rounded-xl bg-[var(--iot-primary)] hover:bg-[var(--iot-primary-hover)] text-white text-sm font-semibold shadow-md shadow-[var(--iot-primary)]/20 transition-all cursor-pointer disabled:opacity-70"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : t.sendCode}
                    </button>
                  </div>
                </form>
              )}

              {/* -------------------- VISTA: VERIFICAR OTP -------------------- */}
              {view === 'otp' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <input
                    type="text"
                    disabled
                    value={identifier}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 text-[var(--iot-ink-secondary)] text-sm opacity-80 cursor-not-allowed"
                  />

                  <input
                    id="otp"
                    type="text"
                    autoFocus
                    required
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.otpPlaceholder}
                    className="w-full h-12 px-4 text-center font-mono text-xl tracking-[0.5em] iot-tabnum rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => goTo('forgot')}
                      className="px-4 py-3 rounded-xl border border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)] text-xs font-semibold text-[var(--iot-ink-secondary)] transition-colors cursor-pointer"
                    >
                      {t.back}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 h-12 rounded-xl bg-[var(--iot-primary)] hover:bg-[var(--iot-primary-hover)] text-white text-sm font-semibold shadow-md shadow-[var(--iot-primary)]/20 transition-all cursor-pointer disabled:opacity-70"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : t.verifyCode}
                    </button>
                  </div>
                </form>
              )}

              {/* -------------------- VISTA: RESET PASSWORD -------------------- */}
              {view === 'reset' && (
                <form onSubmit={handleReset} className="space-y-3.5">
                  <input
                    type="text"
                    disabled
                    value={identifier}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 text-[var(--iot-ink-secondary)] text-sm opacity-80 cursor-not-allowed"
                  />

                  <div className="relative">
                    <input
                      id="rst-pwd"
                      type={showPassword ? 'text' : 'password'}
                      autoFocus
                      required
                      minLength={10}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t.newPwdPlaceholder}
                      className="w-full h-11 pl-4 pr-11 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] p-1"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  <input
                    id="rst-confirm"
                    type="password"
                    required
                    minLength={10}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t.confirmPwdPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)]/50 focus:bg-[var(--iot-surface-1)] text-sm text-[var(--iot-ink-primary)] placeholder:text-[var(--iot-ink-tertiary)] placeholder:text-[11px] placeholder:font-medium focus:outline-none focus:border-[var(--iot-primary)] focus:ring-2 focus:ring-[var(--iot-primary)]/20"
                  />

                  <p className="text-[11px] text-[var(--iot-ink-secondary)] leading-tight">{t.pwdHint}</p>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => goTo('signin')}
                      className="px-4 py-2.5 rounded-xl border border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)] text-xs font-semibold text-[var(--iot-ink-secondary)] transition-colors cursor-pointer"
                    >
                      {t.back}
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 h-11 rounded-xl bg-[var(--iot-primary)] hover:bg-[var(--iot-primary-hover)] text-white text-xs font-semibold shadow-md shadow-[var(--iot-primary)]/20 transition-all cursor-pointer disabled:opacity-70"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : t.resetPassword}
                    </button>
                  </div>
                </form>
              )}

              {/* -------------------- VISTA: RESET COMPLETADO -------------------- */}
              {view === 'reset-done' && (
                <div className="flex flex-col items-center gap-4 py-4 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <p className="max-w-xs text-xs text-[var(--iot-ink-secondary)]">
                    {t.resetDoneDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => goTo('signin')}
                    className="w-full h-11 rounded-xl bg-[var(--iot-primary)] hover:bg-[var(--iot-primary-hover)] text-white text-xs font-semibold shadow-md shadow-[var(--iot-primary)]/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>{t.backToLogin}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer institucional discreto */}
        <footer className="w-full text-center py-4 text-[11px] text-[var(--iot-ink-secondary)]">
          {t.footerText}
        </footer>
      </div>
    </div>
  );
};

export default LoginPage;
