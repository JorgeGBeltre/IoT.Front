import React, { useState } from 'react';
import { Shield, Lock, Mail, KeyRound, CheckCircle2, AlertTriangle, ArrowRight, RefreshCw, UserCheck, Eye, EyeOff, Layers, Building } from 'lucide-react';
import { api } from '../services/api';
import { Tenant } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenants: Tenant[];
  currentTenantId: string;
  onTenantChange: (tenantId: string) => void;
  currentUser: { username: string; email: string; fullName?: string; role?: string } | null;
  onUserLoggedIn: (user: any) => void;
  onUserLoggedOut: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  tenants,
  currentTenantId,
  onTenantChange,
  currentUser,
  onUserLoggedIn,
  onUserLoggedOut
}) => {
  const [tab, setTab] = useState<'login' | 'otp' | 'temporary' | 'tenancy'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Login form state
  const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true';
  const [username, setUsername] = useState(isDemoMode ? 'admin@iot.caribe' : '');
  const [password, setPassword] = useState(isDemoMode ? 'Admin123$!' : '');
  const [selectedTenant, setSelectedTenant] = useState(currentTenantId);

  // OTP Recovery state
  const [otpEmail, setOtpEmail] = useState(isDemoMode ? 'admin@iot.caribe' : '');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newOtpPassword, setNewOtpPassword] = useState('');
  const [otpStep, setOtpStep] = useState<'request' | 'verify' | 'completed'>('request');

  // Temporary password change state
  const [tempUsername, setTempUsername] = useState('');
  const [currentTempPassword, setCurrentTempPassword] = useState('');
  const [newTempPassword, setNewTempPassword] = useState('');

  if (!isOpen) return null;

  const handleQuickLogin = (userEmail: string, pass: string, tenantId: string) => {
    setUsername(userEmail);
    setPassword(pass);
    setSelectedTenant(tenantId);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const data = await api.login(username, password, selectedTenant);
      onTenantChange(selectedTenant);

      if (data.requiresPasswordChange) {
        setTempUsername(username);
        setCurrentTempPassword(password);
        setTab('temporary');
        setSuccessMessage('Tu cuenta tiene una contraseña temporal. Por política de seguridad debes actualizarla.');
      } else {
        onUserLoggedIn(data.user);
        setSuccessMessage(`Bienvenido, ${data.user?.fullName || data.user?.username || username}`);
        setTimeout(() => onClose(), 1200);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await api.forgotPassword(otpEmail, selectedTenant);
      setOtpStep('verify');
      setSuccessMessage('Código OTP generado y despachado con MailKit. Revisa la bandeja de entrada de tu correo.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al solicitar OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const data = await api.verifyOtp(otpEmail, otpCode);
      setResetToken(data.resetToken);
      setSuccessMessage('Código OTP verificado correctamente. Ingresa tu nueva contraseña segura.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Código OTP inválido o expirado');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      await api.resetPassword(otpEmail, resetToken, newOtpPassword);
      setOtpStep('completed');
      setSuccessMessage('Contraseña restablecida exitosamente. Se ha enviado una notificación de seguridad vía MailKit.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al actualizar contraseña');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeTempPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);

    try {
      await api.changeTemporaryPassword(tempUsername, currentTempPassword, newTempPassword);
      setSuccessMessage('Contraseña temporal actualizada correctamente. Ahora puedes iniciar sesión con tu nueva contraseña.');
      setTimeout(() => {
        setTab('login');
        setPassword(newTempPassword);
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al cambiar contraseña');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal-backdrop" onClick={onClose}>
      <div className="auth-modal-card" onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="auth-header">
          <div className="auth-badge-title">
            <div className="auth-icon-circle">
              <Shield size={20} className="shield-icon" />
            </div>
            <div>
              <h2 className="auth-title">Seguridad & Multi-Tenancy</h2>
              <p className="auth-subtitle">Aislamiento de Datos por Tenant + Autenticación OTP MailKit</p>
            </div>
          </div>
          <button className="auth-close-btn" onClick={onClose}>✕</button>
        </div>

        {/* Tab Navigation */}
        <div className="auth-tabs">
          <button
            className={`auth-tab ${tab === 'login' ? 'active' : ''}`}
            onClick={() => { setTab('login'); setErrorMessage(null); setSuccessMessage(null); }}
          >
            <Lock size={14} />
            <span>Iniciar Sesión</span>
          </button>
          <button
            className={`auth-tab ${tab === 'otp' ? 'active' : ''}`}
            onClick={() => { setTab('otp'); setErrorMessage(null); setSuccessMessage(null); }}
          >
            <Mail size={14} />
            <span>MailKit OTP</span>
          </button>
          <button
            className={`auth-tab ${tab === 'temporary' ? 'active' : ''}`}
            onClick={() => { setTab('temporary'); setErrorMessage(null); setSuccessMessage(null); }}
          >
            <KeyRound size={14} />
            <span>Clave Temporal</span>
          </button>
          <button
            className={`auth-tab ${tab === 'tenancy' ? 'active' : ''}`}
            onClick={() => { setTab('tenancy'); setErrorMessage(null); setSuccessMessage(null); }}
          >
            <Layers size={14} />
            <span>Aislamiento EF Core</span>
          </button>
        </div>

        {/* Notification Banners */}
        {errorMessage && (
          <div className="auth-alert error">
            <AlertTriangle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="auth-alert success">
            <CheckCircle2 size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* TAB 1: LOGIN */}
        {tab === 'login' && (
          <div className="auth-tab-body">
            {currentUser ? (
              <div className="auth-logged-card">
                <UserCheck size={36} style={{ color: 'var(--cyan-primary)' }} />
                <h3 style={{ margin: '8px 0 4px', color: '#FFF' }}>Sesión Activa</h3>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>{currentUser.email} ({currentUser.role || 'Operador'})</p>
                <div style={{ marginTop: '16px', display: 'flex', gap: '10px' }}>
                  <button
                    className="auth-btn-secondary"
                    onClick={() => {
                      api.logout();
                      onUserLoggedOut();
                      setSuccessMessage('Sesión cerrada correctamente');
                    }}
                  >
                    Cerrar Sesión
                  </button>
                  <button className="auth-btn-primary" onClick={onClose}>
                    Continuar al Dashboard
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="auth-form">
                <div className="form-group">
                  <label>Organización / Tenant Data Plane</label>
                  <div className="input-with-icon">
                    <Building size={16} />
                    <select
                      value={selectedTenant}
                      onChange={e => setSelectedTenant(e.target.value)}
                      className="auth-input select"
                    >
                      {tenants.map(t => (
                        <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Correo Electrónico o Usuario</label>
                  <div className="input-with-icon">
                    <Mail size={16} />
                    <input
                      type="text"
                      className="auth-input"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="usuario@dominio.com"
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Contraseña</label>
                  <div className="input-with-icon">
                    <Lock size={16} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      className="auth-input"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                    />
                    <button
                      type="button"
                      className="pwd-toggle-btn"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <button type="submit" className="auth-btn-submit" disabled={loading}>
                  {loading ? <RefreshCw size={16} className="spin-icon" /> : <ArrowRight size={16} />}
                  <span>{loading ? 'Autenticando en Tenant...' : 'Ingresar a la Plataforma'}</span>
                </button>

                {/* Quick Fill Demo Credentials (only in Demo Mode) */}
                {isDemoMode && (
                  <div className="demo-credentials-box">
                    <div className="demo-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>Credenciales Demo Preconfiguradas:</span>
                      <span style={{ fontSize: '0.7rem', padding: '2px 6px', background: 'rgba(255, 170, 0, 0.2)', color: '#FFAA00', borderRadius: '4px', border: '1px solid rgba(255, 170, 0, 0.4)' }}>Modo Demo Activo</span>
                    </div>
                    <div className="demo-chips">
                      <button
                        type="button"
                        className="demo-chip"
                        onClick={() => handleQuickLogin('admin@iot.caribe', 'Admin123$!', '11111111-1111-1111-1111-111111111111')}
                      >
                        🚛 Admin Logística Caribe
                      </button>
                      <button
                        type="button"
                        className="demo-chip"
                        onClick={() => handleQuickLogin('operador@iot.gas', 'Gas2026$#', '22222222-2222-2222-2222-222222222222')}
                      >
                        ⛽ Operador Tanques GLP
                      </button>
                      <button
                        type="button"
                        className="demo-chip"
                        onClick={() => handleQuickLogin('supervisor@iot.actuators', 'Smart99$!', '33333333-3333-3333-3333-333333333333')}
                      >
                        ⚡ Supervisor Actuadores
                      </button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>
        )}

        {/* TAB 2: MAILKIT OTP */}
        {tab === 'otp' && (
          <div className="auth-tab-body">
            <div className="otp-guide-box">
              <Mail size={18} style={{ color: '#00F2FE' }} />
              <div>
                <strong>Despacho Transaccional con MailKit:</strong>
                <p>Genera un token OTP criptográfico de 6 dígitos con hash SHA-256 almacenado en base de datos y plantilla HTML de alta estética.</p>
              </div>
            </div>

            {otpStep === 'request' && (
              <form onSubmit={handleRequestOtp} className="auth-form">
                <div className="form-group">
                  <label>Correo Electrónico Registrado</label>
                  <div className="input-with-icon">
                    <Mail size={16} />
                    <input
                      type="email"
                      className="auth-input"
                      value={otpEmail}
                      onChange={e => setOtpEmail(e.target.value)}
                      placeholder="admin@iot.caribe"
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="auth-btn-submit" disabled={loading}>
                  {loading ? <RefreshCw size={16} className="spin-icon" /> : <Mail size={16} />}
                  <span>{loading ? 'Despachando correo MailKit...' : 'Enviar Código OTP por Correo'}</span>
                </button>
              </form>
            )}

            {otpStep === 'verify' && !resetToken && (
              <form onSubmit={handleVerifyOtp} className="auth-form">
                <div className="form-group">
                  <label>Código OTP de 6 Dígitos</label>
                  <div className="input-with-icon">
                    <KeyRound size={16} />
                    <input
                      type="text"
                      maxLength={6}
                      className="auth-input otp-digits"
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.trim())}
                      placeholder="123456"
                      required
                    />
                  </div>
                  <span className="input-hint">El código expira en 15 minutos y cuenta con un máximo de 3 intentos fallidos.</span>
                </div>
                <button type="submit" className="auth-btn-submit" disabled={loading || otpCode.length < 6}>
                  {loading ? <RefreshCw size={16} className="spin-icon" /> : <CheckCircle2 size={16} />}
                  <span>Validar Código OTP</span>
                </button>
              </form>
            )}

            {otpStep === 'verify' && resetToken && (
              <form onSubmit={handleResetPassword} className="auth-form">
                <div className="form-group">
                  <label>Nueva Contraseña Segura</label>
                  <div className="input-with-icon">
                    <Lock size={16} />
                    <input
                      type="password"
                      className="auth-input"
                      value={newOtpPassword}
                      onChange={e => setNewOtpPassword(e.target.value)}
                      placeholder="Mínimo 8 car., 1 mayúscula, 1 número, 1 símbolo"
                      required
                    />
                  </div>
                </div>
                <button type="submit" className="auth-btn-submit" disabled={loading || newOtpPassword.length < 8}>
                  {loading ? <RefreshCw size={16} className="spin-icon" /> : <Shield size={16} />}
                  <span>Confirmar y Actualizar Contraseña</span>
                </button>
              </form>
            )}

            {otpStep === 'completed' && (
              <div className="auth-logged-card">
                <CheckCircle2 size={40} style={{ color: '#10B981' }} />
                <h3 style={{ margin: '8px 0 4px', color: '#FFF' }}>¡Contraseña Actualizada!</h3>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem' }}>
                  El proceso de recuperación vía MailKit concluyó con éxito. Tu cuenta ya está protegida.
                </p>
                <button
                  className="auth-btn-primary"
                  style={{ marginTop: '16px' }}
                  onClick={() => {
                    setTab('login');
                    setOtpStep('request');
                  }}
                >
                  Ir al Login
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: CLAVE TEMPORAL */}
        {tab === 'temporary' && (
          <div className="auth-tab-body">
            <div className="otp-guide-box">
              <KeyRound size={18} style={{ color: '#F59E0B' }} />
              <div>
                <strong>Rotación Obligatoria de Contraseña Temporal:</strong>
                <p>Las contraseñas generadas por soporte técnico obligan al usuario a definir una clave personalizada en su primer inicio de sesión.</p>
              </div>
            </div>

            <form onSubmit={handleChangeTempPassword} className="auth-form">
              <div className="form-group">
                <label>Usuario o Correo</label>
                <input
                  type="text"
                  className="auth-input"
                  value={tempUsername}
                  onChange={e => setTempUsername(e.target.value)}
                  placeholder="usuario@dominio.com"
                  required
                />
              </div>

              <div className="form-group">
                <label>Contraseña Temporal Actual</label>
                <input
                  type="password"
                  className="auth-input"
                  value={currentTempPassword}
                  onChange={e => setCurrentTempPassword(e.target.value)}
                  placeholder="Clave provisional"
                  required
                />
              </div>

              <div className="form-group">
                <label>Nueva Contraseña Definitiva</label>
                <input
                  type="password"
                  className="auth-input"
                  value={newTempPassword}
                  onChange={e => setNewTempPassword(e.target.value)}
                  placeholder="Mínimo 8 car., números y símbolos"
                  required
                />
              </div>

              <button type="submit" className="auth-btn-submit" disabled={loading || newTempPassword.length < 8}>
                {loading ? <RefreshCw size={16} className="spin-icon" /> : <CheckCircle2 size={16} />}
                <span>Guardar Nueva Contraseña</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: TENANCY ISOLATION EXPLANATION */}
        {tab === 'tenancy' && (
          <div className="auth-tab-body">
            <div className="tenancy-grid">
              <div className="tenancy-card">
                <div className="card-header-icon">
                  <Shield size={18} style={{ color: '#00F2FE' }} />
                  <h4>Global Query Filter (EF Core)</h4>
                </div>
                <p>
                  Cada entidad que implementa <code>ITenantScoped</code> posee una condición automática en tiempo de compilación:
                </p>
                <pre><code>e =&gt; e.TenantId == CurrentTenantId || CurrentTenantId == Guid.Empty</code></pre>
                <p className="card-sub">
                  Ningún query SQL generado puede filtrar o exponer dispositivos, comandos ni telemetría de otra empresa.
                </p>
              </div>

              <div className="tenancy-card">
                <div className="card-header-icon">
                  <Layers size={18} style={{ color: '#7F27FF' }} />
                  <h4>Tenant Data Plane Isolation</h4>
                </div>
                <p>
                  El middleware <code>TenantResolutionMiddleware</code> y el atributo <code>[RequireTenantDataPlane]</code> extraen el TenantId de:
                </p>
                <ul>
                  <li>Header HTTP <code>X-Tenant-Id</code></li>
                  <li>Claim JWT <code>tenant_id</code></li>
                  <li>Query parameter <code>?tenantId=</code></li>
                </ul>
              </div>
            </div>

            <div className="tenants-status-list">
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px' }}>
                Tenants Activos Aislados en esta Instancia:
              </div>
              {tenants.map(t => (
                <div key={t.id} className={`tenant-status-row ${t.id === currentTenantId ? 'current' : ''}`}>
                  <div className="tenant-dot" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, color: '#FFF' }}>{t.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>ID: {t.id} &bull; Código: {t.code}</div>
                  </div>
                  {t.id === currentTenantId && <span className="active-tenant-badge">Activo</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`
        .auth-modal-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(3, 7, 18, 0.78);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10000;
          animation: fadeIn 0.2s ease;
        }

        .auth-modal-card {
          width: 540px;
          max-width: 95vw;
          background: #0B1120;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 16px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7), 0 0 30px rgba(0, 242, 254, 0.08);
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }

        .auth-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 20px 24px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          background: rgba(15, 23, 42, 0.6);
        }

        .auth-badge-title {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .auth-icon-circle {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: linear-gradient(135deg, rgba(0, 242, 254, 0.2) 0%, rgba(127, 39, 255, 0.2) 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1px solid rgba(0, 242, 254, 0.3);
        }

        .shield-icon {
          color: #00F2FE;
        }

        .auth-title {
          font-size: 1.05rem;
          font-weight: 700;
          color: #FFF;
          margin: 0;
        }

        .auth-subtitle {
          font-size: 0.72rem;
          color: var(--text-dim);
          margin: 2px 0 0;
        }

        .auth-close-btn {
          background: transparent;
          border: none;
          color: var(--text-dim);
          font-size: 1.2rem;
          cursor: pointer;
          padding: 4px;
          border-radius: 6px;
          transition: all 0.2s;
        }

        .auth-close-btn:hover {
          color: #FFF;
          background: rgba(255, 255, 255, 0.08);
        }

        .auth-tabs {
          display: flex;
          background: rgba(15, 23, 42, 0.4);
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          padding: 6px 16px 0;
          gap: 4px;
        }

        .auth-tab {
          display: flex;
          align-items: center;
          gap: 6px;
          background: transparent;
          border: none;
          border-bottom: 2px solid transparent;
          color: var(--text-dim);
          font-size: 0.78rem;
          font-weight: 600;
          padding: 10px 12px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .auth-tab:hover {
          color: #CBD5E1;
        }

        .auth-tab.active {
          color: #00F2FE;
          border-bottom-color: #00F2FE;
          background: rgba(0, 242, 254, 0.05);
          border-top-left-radius: 6px;
          border-top-right-radius: 6px;
        }

        .auth-tab-body {
          padding: 24px;
          max-height: 75vh;
          overflow-y: auto;
        }

        .auth-alert {
          margin: 16px 24px 0;
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 0.78rem;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .auth-alert.error {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.35);
          color: #FCA5A5;
        }

        .auth-alert.success {
          background: rgba(16, 185, 129, 0.15);
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #6EE7B7;
        }

        .auth-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .form-group label {
          font-size: 0.76rem;
          font-weight: 600;
          color: #CBD5E1;
        }

        .input-with-icon {
          position: relative;
          display: flex;
          align-items: center;
        }

        .input-with-icon svg {
          position: absolute;
          left: 12px;
          color: var(--text-dim);
          pointer-events: none;
        }

        .auth-input {
          width: 100%;
          background: #0F172A;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          color: #FFF;
          font-size: 0.85rem;
          padding: 10px 14px 10px 38px;
          outline: none;
          transition: all 0.2s;
        }

        .auth-input:focus {
          border-color: #00F2FE;
          box-shadow: 0 0 10px rgba(0, 242, 254, 0.2);
        }

        .auth-input.select {
          appearance: none;
          cursor: pointer;
        }

        .auth-input.otp-digits {
          font-size: 1.25rem;
          letter-spacing: 0.4em;
          text-align: center;
          font-weight: 700;
        }

        .pwd-toggle-btn {
          position: absolute;
          right: 10px;
          background: transparent;
          border: none;
          color: var(--text-dim);
          cursor: pointer;
          padding: 4px;
        }

        .pwd-toggle-btn:hover {
          color: #FFF;
        }

        .input-hint {
          font-size: 0.7rem;
          color: var(--text-dim);
          margin-top: 4px;
        }

        .auth-btn-submit {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          background: linear-gradient(135deg, #00F2FE 0%, #4FACFE 100%);
          border: none;
          border-radius: 8px;
          color: #030712;
          font-size: 0.85rem;
          font-weight: 700;
          padding: 12px;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 4px;
        }

        .auth-btn-submit:hover:not(:disabled) {
          box-shadow: 0 0 18px rgba(0, 242, 254, 0.45);
          transform: translateY(-1px);
        }

        .auth-btn-submit:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .spin-icon {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .demo-credentials-box {
          margin-top: 12px;
          padding-top: 16px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
        }

        .demo-title {
          font-size: 0.72rem;
          font-weight: 600;
          color: var(--text-dim);
          margin-bottom: 8px;
        }

        .demo-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .demo-chip {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #CBD5E1;
          font-size: 0.72rem;
          padding: 6px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .demo-chip:hover {
          background: rgba(0, 242, 254, 0.1);
          border-color: rgba(0, 242, 254, 0.3);
          color: #00F2FE;
        }

        .otp-guide-box {
          background: rgba(15, 23, 42, 0.8);
          border: 1px solid rgba(0, 242, 254, 0.2);
          border-radius: 10px;
          padding: 14px;
          display: flex;
          gap: 12px;
          align-items: flex-start;
          margin-bottom: 16px;
        }

        .otp-guide-box p {
          margin: 4px 0 0;
          font-size: 0.74rem;
          color: var(--text-dim);
          line-height: 1.4;
        }

        .auth-logged-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: 24px;
        }

        .auth-btn-primary {
          background: linear-gradient(135deg, #00F2FE 0%, #4FACFE 100%);
          border: none;
          border-radius: 8px;
          color: #030712;
          font-weight: 700;
          font-size: 0.82rem;
          padding: 10px 18px;
          cursor: pointer;
        }

        .auth-btn-secondary {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.35);
          border-radius: 8px;
          color: #FCA5A5;
          font-weight: 600;
          font-size: 0.82rem;
          padding: 10px 18px;
          cursor: pointer;
        }

        .tenancy-grid {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-bottom: 16px;
        }

        .tenancy-card {
          background: #0F172A;
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 14px;
        }

        .card-header-icon {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 8px;
        }

        .card-header-icon h4 {
          margin: 0;
          font-size: 0.82rem;
          color: #FFF;
        }

        .tenancy-card p {
          font-size: 0.74rem;
          color: #94A3B8;
          margin: 0 0 6px;
        }

        .tenancy-card pre {
          background: #030712;
          border-radius: 6px;
          padding: 8px 12px;
          font-size: 0.72rem;
          color: #38BDF8;
          margin: 6px 0;
          overflow-x: auto;
        }

        .tenancy-card ul {
          margin: 4px 0 0 16px;
          padding: 0;
          font-size: 0.72rem;
          color: #CBD5E1;
        }

        .card-sub {
          font-size: 0.7rem !important;
          color: var(--text-dim) !important;
          margin-top: 4px !important;
        }

        .tenant-status-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          background: #0F172A;
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 8px;
          margin-bottom: 6px;
        }

        .tenant-status-row.current {
          border-color: rgba(0, 242, 254, 0.4);
          background: rgba(0, 242, 254, 0.04);
        }

        .tenant-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
        }

        .active-tenant-badge {
          font-size: 0.65rem;
          font-weight: 700;
          background: rgba(0, 242, 254, 0.15);
          color: #00F2FE;
          padding: 2px 8px;
          border-radius: 999px;
        }
      `}</style>
    </div>
  );
};
