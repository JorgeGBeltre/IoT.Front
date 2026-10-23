import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  Lock,
  Mail,
  User as UserIcon,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/store/authStore';
import { ThemeToggle } from '../../components/ui/theme-toggle';
import { Button, Panel, TextInput, cn } from '../../shared/ui';
import type { UserProfile } from '../../types';

type ViewState = 'signin' | 'force-change' | 'forgot' | 'otp' | 'reset' | 'reset-done';

interface LoginResponse {
  token: string;
  tenantId: string;
  userId: string;
  username: string;
  email: string;
  fullName?: string | null;
  roleName: string;
  mustChangePassword: boolean;
  expiresAt: string;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  const [view, setView] = useState<ViewState>('signin');

  // Form state compartido entre vistas
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const resetForm = () => {
    setPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOtpCode('');
    setResetToken('');
    setError('');
    setNotice('');
  };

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
      'Operación fallida. Verifica los datos e inténtalo de nuevo.'
    );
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
        password
      });
      const data = res.data;

      if (data.mustChangePassword) {
        setNotice('Debes definir una nueva contraseña antes de continuar.');
        setView('force-change');
        setLoading(false);
        return;
      }

      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? data.username,
        tenantId: data.tenantId,
        role: data.roleName
      } as UserProfile;

      setAuth(data.token, userProfile, data.tenantId);
      navigate('/dashboard');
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
      setError('La nueva contraseña y su confirmación no coinciden.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/change-temporary-password', {
        username: identifier.trim(),
        currentPassword: password,
        newPassword
      });
      // Tras cambiar la contraseña, hacer login limpio con la nueva
      setNotice('Contraseña actualizada. Iniciando sesión…');
      setPassword(newPassword);
      const res = await apiClient.post<LoginResponse>('/auth/login', {
        username: identifier.trim(),
        password: newPassword
      });
      const data = res.data;
      const userProfile: UserProfile = {
        id: data.userId,
        email: data.email,
        username: data.username,
        fullName: data.fullName ?? data.username,
        tenantId: data.tenantId,
        role: data.roleName
      } as UserProfile;
      setAuth(data.token, userProfile, data.tenantId);
      navigate('/dashboard');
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
      await apiClient.post('/auth/forgot-password', { email: identifier.trim() });
      setNotice('Si el correo existe en el tenant, hemos enviado un código de verificación. Revisa tu bandeja.');
      setView('otp');
    } catch (e) {
      // Por diseño el backend puede responder OK aunque el email no exista, pero
      // reportamos cualquier fallo real (p.ej. 500).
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
        otpCode: otpCode.trim()
      });
      setResetToken(res.data.resetToken);
      setNotice('Código verificado. Ahora define tu nueva contraseña.');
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
      setError('La nueva contraseña y su confirmación no coinciden.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/reset-password', {
        email: identifier.trim(),
        resetToken,
        newPassword
      });
      setView('reset-done');
      setNotice('Contraseña restablecida. Ya puedes iniciar sesión con tus nuevas credenciales.');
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

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="flex min-h-screen w-screen items-center justify-center bg-[var(--iot-surface-0)] px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md">
        <header className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-accent-500)]">
            <Layers className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--iot-ink-primary)]">
            IoT Platform
          </h1>
          <p className="text-xs text-[var(--iot-ink-secondary)]">
            Gestión de dispositivos, telemetría y comandos
          </p>
        </header>

        <Panel padded>
          {/* Encabezado dinámico según vista */}
          <div className="mb-5 flex items-start justify-between gap-3 border-b border-[var(--iot-surface-border)] pb-4">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                {view === 'signin' && 'Iniciar sesión'}
                {view === 'force-change' && 'Cambio de contraseña obligatorio'}
                {view === 'forgot' && 'Recuperar acceso'}
                {view === 'otp' && 'Verificar código'}
                {view === 'reset' && 'Nueva contraseña'}
                {view === 'reset-done' && 'Contraseña restablecida'}
              </h2>
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                {view === 'signin' && 'El tenant se resuelve automáticamente del token de la sesión.'}
                {view === 'force-change' && 'Esta cuenta tiene asignada una contraseña temporal.'}
                {view === 'forgot' && 'Enviaremos un código de verificación al correo registrado.'}
                {view === 'otp' && 'Introduce el código de 6 dígitos recibido por correo.'}
                {view === 'reset' && 'Elige una contraseña fuerte que cumpla con la política de seguridad.'}
                {view === 'reset-done' && 'Vuelve a la pantalla principal para iniciar sesión.'}
              </p>
            </div>
          </div>

          {/* Mensajes */}
          {notice && (
            <div className="mb-3 flex items-start gap-2 rounded-md border border-[color:var(--iot-accent-500)]/30 bg-[color:var(--iot-accent-500)]/10 p-3 text-xs text-[var(--iot-accent-300)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="mb-3 flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* -------------------- VIEWS -------------------- */}

          {view === 'signin' && (
            <form onSubmit={handleSignin} className="space-y-3">
              <FieldLabel label="Usuario o correo electrónico" htmlFor="identifier">
                <TextInput
                  id="identifier"
                  icon={UserIcon}
                  autoFocus
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="usuario@dominio.com"
                />
              </FieldLabel>
              <FieldLabel label="Contraseña" htmlFor="password">
                <TextInput
                  id="password"
                  type="password"
                  icon={Lock}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </FieldLabel>

              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[var(--iot-ink-tertiary)]">
                  Se exige MFA cuando el administrador lo activa.
                </span>
                <button
                  type="button"
                  onClick={() => goTo('forgot')}
                  className="text-[var(--iot-accent-500)] hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              <Button type="submit" variant="primary" className="w-full" loading={loading}>
                {!loading && (
                  <>
                    Iniciar sesión
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
                {loading && (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Validando credenciales…
                  </>
                )}
              </Button>
            </form>
          )}

          {view === 'force-change' && (
            <form onSubmit={handleForceChange} className="space-y-3">
              <FieldLabel label="Usuario o correo">
                <TextInput value={identifier} disabled icon={UserIcon} />
              </FieldLabel>
              <FieldLabel label="Contraseña temporal actual" htmlFor="current">
                <TextInput
                  id="current"
                  type="password"
                  icon={Lock}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </FieldLabel>
              <FieldLabel label="Nueva contraseña" htmlFor="newpwd">
                <TextInput
                  id="newpwd"
                  type="password"
                  icon={KeyRound}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={10}
                />
              </FieldLabel>
              <FieldLabel label="Confirmar nueva contraseña" htmlFor="confirmpwd">
                <TextInput
                  id="confirmpwd"
                  type="password"
                  icon={KeyRound}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={10}
                />
              </FieldLabel>

              <PasswordHint />

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => goTo('signin')}>
                  Volver
                </Button>
                <Button type="submit" variant="primary" loading={loading}>
                  Guardar y continuar
                </Button>
              </div>
            </form>
          )}

          {view === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-3">
              <FieldLabel label="Correo electrónico" htmlFor="forgot-email">
                <TextInput
                  id="forgot-email"
                  type="email"
                  icon={Mail}
                  autoComplete="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  required
                  placeholder="usuario@dominio.com"
                  autoFocus
                />
              </FieldLabel>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => goTo('signin')}>
                  Volver
                </Button>
                <Button type="submit" variant="primary" loading={loading}>
                  Enviar código
                </Button>
              </div>
            </form>
          )}

          {view === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <FieldLabel label="Correo electrónico">
                <TextInput value={identifier} disabled icon={Mail} />
              </FieldLabel>
              <FieldLabel label="Código de verificación (6 dígitos)" htmlFor="otp">
                <TextInput
                  id="otp"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  inputMode="numeric"
                  pattern="\d{6}"
                  autoFocus
                  autoComplete="one-time-code"
                  className="iot-mono tracking-[0.4em]"
                  placeholder="000000"
                />
              </FieldLabel>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => goTo('forgot')}>
                  Volver
                </Button>
                <Button type="submit" variant="primary" loading={loading}>
                  Verificar código
                </Button>
              </div>
            </form>
          )}

          {view === 'reset' && (
            <form onSubmit={handleReset} className="space-y-3">
              <FieldLabel label="Correo electrónico">
                <TextInput value={identifier} disabled icon={Mail} />
              </FieldLabel>
              <FieldLabel label="Nueva contraseña" htmlFor="rst-pwd">
                <TextInput
                  id="rst-pwd"
                  type="password"
                  icon={KeyRound}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={10}
                  autoFocus
                />
              </FieldLabel>
              <FieldLabel label="Confirmar nueva contraseña" htmlFor="rst-confirm">
                <TextInput
                  id="rst-confirm"
                  type="password"
                  icon={KeyRound}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={10}
                />
              </FieldLabel>

              <PasswordHint />

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => goTo('signin')}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" loading={loading}>
                  Restablecer contraseña
                </Button>
              </div>
            </form>
          )}

          {view === 'reset-done' && (
            <div className="flex flex-col items-center gap-4 py-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="max-w-xs text-xs text-[var(--iot-ink-secondary)]">
                Tu contraseña se restableció correctamente. Puedes iniciar sesión con las nuevas
                credenciales.
              </p>
              <Button variant="primary" icon={ArrowRight} onClick={() => goTo('signin')}>
                Volver al inicio de sesión
              </Button>
            </div>
          )}
        </Panel>

        <footer className="mt-6 text-center text-[11px] text-[var(--iot-ink-tertiary)]">
          Esta plataforma utiliza tokens firmados con validación de issuer/audience y aislamiento
          multi-tenant por claim JWT.
        </footer>
      </div>
    </div>
  );
};

/* ========================================================================== */
/* Helpers locales                                                            */
/* ========================================================================== */

const FieldLabel: React.FC<{ label: string; htmlFor?: string; children: React.ReactNode }> = ({
  label,
  htmlFor,
  children
}) => (
  <label htmlFor={htmlFor} className="flex flex-col gap-1.5">
    <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">{label}</span>
    {children}
  </label>
);

const PasswordHint: React.FC = () => (
  <p className={cn('text-[11px] text-[var(--iot-ink-tertiary)]')}>
    La política exige mínimo 10 caracteres con mayúsculas, minúsculas, un dígito y un símbolo.
  </p>
);

export default LoginPage;
