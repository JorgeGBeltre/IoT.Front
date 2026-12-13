import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings,
  User,
  Shield,
  Building,
  Radio,
  Map,
  Activity,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  Database,
  Lock,
  Moon,
  Sun,
  Laptop,
  Layers,
  KeyRound,
  Bell,
  Mic
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/store/authStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { isAdminRole } from '../../shared/auth/roles';
import { useTheme } from '../../shared/theme/theme-provider';
import { getPreferredMapProvider } from '../../components/FleetMap';
import { SmartHomeAssistantsPanel } from '../../components/integrations/SmartHomeAssistantsPanel';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  TextInput,
  SelectInput,
  Switch,
  cn
} from '../../shared/ui';

type SettingsTab = 'profile' | 'security' | 'voice' | 'organization' | 'presence' | 'maps' | 'health';

// Pestañas de administración: sólo visibles para roles admin (gating de UX; la
// autorización real la aplica el backend). Perfil y Seguridad son de cada usuario.
const ADMIN_ONLY_TABS: SettingsTab[] = ['organization', 'presence', 'health'];

/**
 * M1–M10. Configuración General de la Plataforma (UI.md §5 M)
 */
export const SettingsPage: React.FC = () => {
  const { user, currentTenantId, tenants } = useAuthStore();
  const currentTenant = tenants.find((t) => t.id === currentTenantId);
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const { isConnected } = useRealtimeStore();
  const devicesCount = useDeviceStore((s) => s.devices.length);

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const isAdmin = isAdminRole(user?.role);

  // Si un usuario sin rol admin queda sobre una pestaña de administración
  // (p.ej. por estado previo), se le devuelve a su perfil.
  useEffect(() => {
    if (!isAdmin && ADMIN_ONLY_TABS.includes(activeTab)) setActiveTab('profile');
  }, [isAdmin, activeTab]);
  const [saving, setSaving] = useState(false);

  // Profile & UI Preferences State
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email] = useState(user?.email || '');
  const [userLanguage, setUserLanguage] = useState('es-DO');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD HH:mm:ss');
  const [tableDensity, setTableDensity] = useState<'compact' | 'normal'>('normal');

  // Security & MFA State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Organization & Limits State
  const [orgName, setOrgName] = useState(currentTenant?.name || 'Distribuidora IoT');
  const [retentionDays, setRetentionDays] = useState(90);
  const [allowOfflineQueue, setAllowOfflineQueue] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [maxDevicesQuota] = useState(100);

  // Device Presence Policy State
  const [heartbeatInterval, setHeartbeatInterval] = useState(60);
  const [offlineGracePeriod, setOfflineGracePeriod] = useState(180);

  // Maps Configuration State (Preferencias funcionales)
  const [mapProvider, setMapProvider] = useState<'mapbox' | 'leaflet'>(() => getPreferredMapProvider());
  const [mapStyle, setMapStyle] = useState<string>(() => localStorage.getItem('preferred_map_style') || 'streets');
  const [mapRefreshInterval, setMapRefreshInterval] = useState<number>(() => Number(localStorage.getItem('map_refresh_interval')) || 30);
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('km');

  // Cargar configuración real del tenant desde el backend
  useEffect(() => {
    let mounted = true;
    const fetchSettings = async () => {
      try {
        const res = await apiClient.get<{
          retentionDays: number;
          allowOfflineQueue: boolean;
          mapProvider: string;
          webhookUrl: string;
        }>('/tenants/current/settings');
        if (mounted && res.data) {
          if (typeof res.data.retentionDays === 'number') setRetentionDays(res.data.retentionDays);
          if (typeof res.data.allowOfflineQueue === 'boolean') setAllowOfflineQueue(res.data.allowOfflineQueue);
          if (res.data.mapProvider === 'mapbox' || res.data.mapProvider === 'leaflet') {
            setMapProvider(res.data.mapProvider);
            localStorage.setItem('map_provider', res.data.mapProvider);
          }
          if (res.data.webhookUrl) setWebhookUrl(res.data.webhookUrl);
        }
      } catch {
        // Fallback a defaults si el endpoint no está disponible o falta permiso
      }
    };
    fetchSettings();
    return () => {
      mounted = false;
    };
  }, [currentTenantId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);
    try {
      // 1. Guardar preferencias funcionales locales de mapas
      localStorage.setItem('map_provider', mapProvider);
      localStorage.setItem('preferred_map_style', mapStyle);
      localStorage.setItem('map_refresh_interval', String(mapRefreshInterval));
      localStorage.setItem('distance_unit', distanceUnit);

      // 2. Persistir configuración del tenant en el backend (ADR-003 / Settings API)
      await apiClient.put('/tenants/current/settings', {
        retentionDays: Number(retentionDays) || 90,
        allowOfflineQueue: Boolean(allowOfflineQueue),
        mapProvider,
        webhookUrl: webhookUrl.trim()
      });

      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      const msg = err?.response?.data?.error || err?.response?.data?.detail || err?.message || 'Error al guardar configuración';
      alert(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'Complete la contraseña actual, la nueva y su confirmación.' });
      return;
    }
    if (newPassword.length < 10) {
      setPasswordFeedback({ type: 'error', message: 'La nueva contraseña debe tener al menos 10 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'La confirmación no coincide con la nueva contraseña.' });
      return;
    }

    setPasswordSaving(true);
    try {
      await apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({ type: 'success', message: 'Contraseña actualizada correctamente.' });
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.error ||
        err?.message ||
        'No se pudo actualizar la contraseña.';
      setPasswordFeedback({ type: 'error', message: msg });
    } finally {
      setPasswordSaving(false);
    }
  };

  const tabs = [
    { id: 'profile', label: 'Perfil & UI', icon: User },
    { id: 'security', label: 'Seguridad & MFA', icon: Shield },
    { id: 'voice', label: 'Asistentes de Voz', icon: Mic },
    { id: 'organization', label: 'Organización & Cuotas', icon: Building },
    { id: 'presence', label: 'Presencia & Dispositivos', icon: Radio },
    { id: 'maps', label: 'Mapas & Unidades', icon: Map },
    { id: 'health', label: 'Salud del Sistema', icon: Activity }
  ];
  const visibleTabs = tabs.filter((t) => isAdmin || !ADMIN_ONLY_TABS.includes(t.id as SettingsTab));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuración General"
        subtitle={`Preferencias personales, seguridad y políticas operativas para ${currentTenant?.name || 'tu organización'}.`}
        icon={Settings}
        actions={
          <Button
            variant="primary"
            icon={Save}
            onClick={handleSave}
            loading={saving}
          >
            Guardar Cambios
          </Button>
        }
      />

      {savedSuccess && (
        <div className="flex items-center gap-2 rounded-xl bg-[var(--iot-success-soft)] p-3 text-xs text-[var(--iot-success)] font-medium">
          <CheckCircle2 className="h-4 w-4" />
          <span>Configuración guardada y sincronizada correctamente.</span>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--iot-surface-border)] pb-2">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as SettingsTab)}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                isActive
                  ? 'bg-[var(--iot-primary)] text-white shadow-sm'
                  : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Perfil y Preferencias de UI */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Perfil Personal">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nombre Completo</label>
                <TextInput
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Tu nombre completo"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Correo Electrónico (No editable)</label>
                <TextInput value={email} disabled className="opacity-70 cursor-not-allowed" />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Idioma de la Interfaz</label>
                <select
                  value={userLanguage}
                  onChange={(e) => setUserLanguage(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
                >
                  <option value="es-DO">Español (República Dominicana)</option>
                  <option value="es-ES">Español (Internacional)</option>
                  <option value="en-US">English (United States)</option>
                </select>
              </div>
            </div>
          </Panel>

          <Panel title="Preferencias de Interfaz (UI)">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Tema Visual</label>
                <div className="mt-1.5 flex gap-2">
                  {[
                    { id: 'light', label: 'Claro', icon: Sun },
                    { id: 'dark', label: 'Oscuro', icon: Moon },
                    { id: 'system', label: 'Sistema', icon: Laptop }
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTheme(m.id as any)}
                        className={cn(
                          'flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition-colors',
                          theme === m.id
                            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] font-semibold'
                            : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Formato de Fecha y Hora</label>
                <select
                  value={dateFormat}
                  onChange={(e) => setDateFormat(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
                >
                  <option value="YYYY-MM-DD HH:mm:ss">2026-10-23 21:40:00 (ISO)</option>
                  <option value="DD/MM/YYYY hh:mm A">23/10/2026 09:40 PM</option>
                  <option value="MM/DD/YYYY hh:mm A">10/23/2026 09:40 PM</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Densidad de Tablas</label>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTableDensity('normal')}
                    className={cn(
                      'flex-1 rounded-lg border py-1.5 text-xs font-medium',
                      tableDensity === 'normal'
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                    )}
                  >
                    Estándar
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableDensity('compact')}
                    className={cn(
                      'flex-1 rounded-lg border py-1.5 text-xs font-medium',
                      tableDensity === 'compact'
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                    )}
                  >
                    Compacta (Alta Densidad)
                  </button>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* Tab 2: Seguridad y MFA */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Cambio de Contraseña">
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              {passwordFeedback && (
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-lg p-2.5 text-xs font-medium',
                    passwordFeedback.type === 'success'
                      ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                      : 'bg-[var(--iot-danger-soft)] text-[var(--iot-danger)]'
                  )}
                >
                  {passwordFeedback.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  )}
                  <span>{passwordFeedback.message}</span>
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Contraseña Actual</label>
                <TextInput
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nueva Contraseña</label>
                <TextInput
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 10 caracteres"
                  autoComplete="new-password"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Confirmar Nueva Contraseña</label>
                <TextInput
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la contraseña"
                  autoComplete="new-password"
                />
              </div>
              <Button variant="secondary" size="sm" type="submit" loading={passwordSaving}>
                Actualizar Contraseña
              </Button>
            </form>
          </Panel>

          <Panel title="Autenticación Multifactor (MFA)" actions={<Badge tone="neutral">Próximamente</Badge>}>
            <div className="space-y-4">
              <div className="flex items-center justify-between opacity-75">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">MFA mediante TOTP / Authenticator</h4>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    El segundo factor TOTP se encuentra en preparación y aún no está activo en el servidor.
                  </p>
                </div>
                <Switch
                  checked={false}
                  disabled
                  onChange={() => {}}
                />
              </div>

              <div className="rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs text-[var(--iot-ink-secondary)]">
                <span className="font-semibold text-[var(--iot-ink-primary)]">Política de Sesión:</span>
                <p className="mt-1">
                  Los tokens JWT expiran tras 8 horas de inactividad con rotación automática mediante refresh tokens firmados.
                </p>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* Tab 3: Organización & Límites */}
      {activeTab === 'organization' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Datos de la Organización">
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Razón Social o Nombre</label>
                <TextInput
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Identificador Interno (Tenant ID)</label>
                <TextInput value={currentTenantId || '—'} disabled className="iot-mono opacity-70" />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Retención de Telemetría (Días)</label>
                <TextInput
                  type="number"
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(Number(e.target.value))}
                />
                <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
                  Los registros de posición y lecturas de sensores anteriores a este período se archivan automáticamente.
                </span>
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Webhook de Eventos & Alertas (URL)</label>
                <TextInput
                  placeholder="https://tu-servidor.com/webhook/iot-events"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                />
                <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
                  URL HTTPS a la que la plataforma despacha notificaciones de alertas y cambios de estado en tiempo real.
                </span>
              </div>
            </div>
          </Panel>

          <Panel title="Cuotas y Consumo SaaS">
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--iot-ink-secondary)]">Dispositivos Registrados:</span>
                  <span className="iot-tabnum font-semibold text-[var(--iot-ink-primary)]">
                    {devicesCount} / {maxDevicesQuota}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-[var(--iot-surface-2)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--iot-primary)]"
                    style={{ width: `${Math.min(100, Math.round((devicesCount / maxDevicesQuota) * 100))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--iot-ink-secondary)]">Almacenamiento Telemetría:</span>
                  <span className="iot-tabnum font-semibold text-[var(--iot-ink-primary)]">2.4 GB / 50 GB</span>
                </div>
                <div className="mt-2 h-2 w-full rounded-full bg-[var(--iot-surface-2)] overflow-hidden">
                  <div className="h-full bg-[var(--iot-success)]" style={{ width: '5%' }} />
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <Badge tone="accent">Plan Enterprise Telemetría & Flotas</Badge>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* Tab 4: Presencia y Dispositivos */}
      {activeTab === 'presence' && (
        <Panel title="Política de Detección de Presencia">
          <div className="space-y-4 max-w-xl">
            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                Intervalo Máximo entre Reportes de Actividad (Segundos)
              </label>
              <TextInput
                type="number"
                value={heartbeatInterval}
                onChange={(e) => setHeartbeatInterval(Number(e.target.value))}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                Período de Gracia antes de marcar Desconectado (Segundos)
              </label>
              <TextInput
                type="number"
                value={offlineGracePeriod}
                onChange={(e) => setOfflineGracePeriod(Number(e.target.value))}
              />
              <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
                Si un dispositivo no envía señales de actividad durante este tiempo, el sistema conmuta su estado a Desconectado y genera un evento.
              </span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div>
                <h4 className="text-xs font-semibold text-[var(--iot-ink-primary)]">Cola de Comandos Offline</h4>
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                  Almacenar comandos en buffer si el dispositivo no está conectado y entregarlos al reconectar.
                </p>
              </div>
              <Switch checked={allowOfflineQueue} onChange={setAllowOfflineQueue} />
            </div>
          </div>
        </Panel>
      )}

      {/* Tab 5: Mapas & Unidades */}
      {activeTab === 'maps' && (
        <Panel title="Configuración de Mapas y Visualización">
          <div className="space-y-4 max-w-xl">
            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Estilo Visual Predeterminado</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { id: 'streets', label: 'Calles' },
                  { id: 'satellite', label: 'Satélite' },
                  { id: 'dark', label: 'Modo Oscuro' },
                  { id: 'outdoors', label: 'Topográfico' }
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setMapStyle(s.id);
                      localStorage.setItem('preferred_map_style', s.id);
                    }}
                    className={cn(
                      'rounded-lg border py-2 px-2 text-xs font-medium transition-colors text-center',
                      mapStyle === s.id
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] font-semibold'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[var(--iot-ink-secondary)]">
                Selecciona la apariencia inicial de las capas cartográficas en el visor de flota.
              </p>
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Unidad de Distancia y Odometría</label>
              <select
                value={distanceUnit}
                onChange={(e) => setDistanceUnit(e.target.value as any)}
                className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
              >
                <option value="km">Kilómetros (km / km/h) — Métrico</option>
                <option value="mi">Millas (mi / mph) — Imperial</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Frecuencia de Actualización en Pantalla</label>
              <select
                value={mapRefreshInterval}
                onChange={(e) => setMapRefreshInterval(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
              >
                <option value={10}>En tiempo real continuo (cada 10 s)</option>
                <option value={30}>Estándar operativo (cada 30 s)</option>
                <option value={60}>Bajo consumo de datos (cada 60 s)</option>
              </select>
              <p className="mt-1 text-[11px] text-[var(--iot-ink-secondary)]">
                Intervalo con el que la interfaz sincroniza las posiciones y trayectorias de los activos.
              </p>
            </div>
          </div>
        </Panel>
      )}

      {/* Tab Voz: Domótica y asistentes de voz */}
      {activeTab === 'voice' && <SmartHomeAssistantsPanel />}

      {/* Tab 6: Estado del Servicio */}
      {activeTab === 'health' && (
        <Panel title="Estado del Servicio">
          <div className="max-w-xl space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-lg',
                    isConnected
                      ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                      : 'bg-[var(--iot-warning-soft)] text-[var(--iot-warning)]'
                  )}
                >
                  <Activity className="h-4 w-4" />
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                    {isConnected ? 'Plataforma en línea' : 'Reconectando con la plataforma'}
                  </h4>
                  <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                    {isConnected
                      ? 'Recibiendo datos de tus equipos en tiempo real.'
                      : 'Restableciendo la conexión en tiempo real.'}
                  </p>
                </div>
              </div>
              <Badge tone={isConnected ? 'success' : 'warning'}>
                {isConnected ? 'Operativo' : 'Reconectando'}
              </Badge>
            </div>

            <p className="text-[11px] text-[var(--iot-ink-secondary)]">
              ¿Necesitas revisar el estado detallado de la plataforma? Abre el diagnóstico de salud.
            </p>
            <Button variant="secondary" size="sm" icon={Activity} onClick={() => navigate('/diagnostics')}>
              Abrir diagnóstico de salud
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
};

export default SettingsPage;
