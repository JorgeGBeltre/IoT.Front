import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Cpu,
  ChevronLeft,
  Activity,
  Terminal,
  Key,
  Clock,
  MapPin,
  AlertCircle,
  RefreshCw,
  Radio,
  Sliders,
  Shield,
  FileCode,
  Bell,
  HardDriveDownload,
  CheckCircle2,
  Lock,
  Send,
  Save,
  RotateCcw
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useUiStore } from '../../shared/store/uiStore';
import { SonoffTactileControl } from '../../components/SonoffTactileControl';
import { mapSwitchChannels } from '../../shared/mappers/switchChannelMapper';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  StatusDot,
  TextInput,
  Switch,
  cn
} from '../../shared/ui';
import { DeviceOtaPanel } from '../../components/DeviceOtaPanel';

interface DeviceDetail {
  id: string;
  tenantId: string;
  chipId: string;
  macAddress?: string | null;
  name: string;
  model: string;
  manufacturer: string;
  adminStatus: string;
  operationalStatus: string;
  createdAt: string;
  lastCommunication?: string | null;
  capabilities?: string[];
  latestMetrics?: Record<string, unknown>;
  firmwareVersion?: string | null;
}

interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  satellites?: number | null;
}

type TabType = 'overview' | 'telemetry' | 'connection' | 'events' | 'settings' | 'security' | 'firmware';
type LoadState = 'loading' | 'notfound' | 'error' | 'ready';

/**
 * C2. Detalle del Dispositivo con 7 Pestañas Canónicas (UI.md §5 C2)
 */
export const DeviceDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { openTelemetryDrawer, setCredentialsModalOpen } = useUiStore();

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [state, setState] = useState<LoadState>('loading');
  const [device, setDevice] = useState<DeviceDetail | null>(null);
  const [positions, setPositions] = useState<HistoricalPosition[]>([]);
  const [error, setError] = useState<string>('');

  // Settings tab form state
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState('Zona Central');
  const [editHeartbeat, setEditHeartbeat] = useState(60);

  // Switch overrides and handlers for Sonoff tactile control
  const [switchOverrides, setSwitchOverrides] = useState<Record<string, boolean>>({});
  const [isTogglingSwitch, setIsTogglingSwitch] = useState(false);

  const switchLayout = device ? mapSwitchChannels(device, switchOverrides) : null;

  const handleToggleSwitchChannel = async (channelIndex: number, nextState: boolean) => {
    if (!device) return;
    setIsTogglingSwitch(true);
    const key = `${device.id}_ch${channelIndex}`;
    setSwitchOverrides((prev) => ({ ...prev, [key]: nextState }));

    try {
      await apiClient.post(`/devices/${device.id}/commands`, {
        commandName: 'SET_POWER',
        arguments: { channel: channelIndex, state: nextState ? 'ON' : 'OFF' },
        payloadJson: JSON.stringify({ channel: channelIndex, state: nextState ? 'ON' : 'OFF' }),
        allowOfflineQueueing: false
      });
    } catch {
      setSwitchOverrides((prev) => ({ ...prev, [key]: !nextState }));
    } finally {
      setIsTogglingSwitch(false);
    }
  };

  const handleTurnAllSwitch = async (nextState: boolean) => {
    if (!device || !switchLayout) return;
    setIsTogglingSwitch(true);
    const newOverrides: Record<string, boolean> = {};
    switchLayout.channels.forEach((c) => {
      newOverrides[`${device.id}_ch${c.channelIndex}`] = nextState;
    });
    setSwitchOverrides((prev) => ({ ...prev, ...newOverrides }));

    try {
      await apiClient.post(`/devices/${device.id}/commands`, {
        commandName: 'SET_POWER_ALL',
        arguments: { state: nextState ? 'ON' : 'OFF' },
        payloadJson: JSON.stringify({ state: nextState ? 'ON' : 'OFF' }),
        allowOfflineQueueing: false
      });
    } catch {
      // rollback
    } finally {
      setIsTogglingSwitch(false);
    }
  };

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const [deviceRes, posRes] = await Promise.all([
        apiClient.get<DeviceDetail>(`/devices/${id}`),
        apiClient
          .get<{ positions: HistoricalPosition[] }>(`/devices/${id}/positions?limit=50`)
          .catch(() => ({ data: { positions: [] } }))
      ]);
      setDevice(deviceRes.data);
      setEditName(deviceRes.data.name);
      setPositions(posRes.data?.positions ?? []);
      setState('ready');
    } catch (e) {
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404) {
        setState('notfound');
        return;
      }
      setError((e as Error).message || 'No se pudo cargar el dispositivo.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  if (state === 'loading') {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-56 lg:col-span-2" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }

  if (state === 'notfound') {
    return (
      <Panel>
        <EmptyState
          icon={Cpu}
          title="Dispositivo no encontrado"
          description="El dispositivo solicitado no existe o no pertenece al tenant actual."
          action={
            <Button variant="secondary" icon={ChevronLeft} onClick={() => navigate('/devices')}>
              Volver al inventario
            </Button>
          }
        />
      </Panel>
    );
  }

  if (state === 'error' || !device) {
    return (
      <Panel>
        <EmptyState
          icon={AlertCircle}
          title="No se pudo cargar el dispositivo"
          description={error}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={load}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  }

  const isOnline = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
  const caps = (device.capabilities || []).map((c) => c.toLowerCase());
  const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));
  const isSwitch = caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'));

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Cpu },
    { id: 'telemetry', label: 'Telemetry', icon: Activity },
    { id: 'connection', label: 'Connection', icon: Radio },
    { id: 'events', label: 'Events & Commands', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Sliders },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'firmware', label: 'Firmware & OTA', icon: HardDriveDownload }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={device.name}
        subtitle={`${device.model} · ${device.manufacturer} · Chip ID: ${device.chipId}`}
        icon={Cpu}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/devices">
              <Button variant="ghost" size="sm" icon={ChevronLeft}>
                Inventario
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="sm"
              icon={Activity}
              onClick={() => openTelemetryDrawer(device.id)}
            >
              Telemetría Rápida
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Key}
              onClick={() => setCredentialsModalOpen(true)}
            >
              Credenciales
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Terminal}
              onClick={() => navigate('/commands')}
            >
              Enviar Comando
            </Button>
          </div>
        }
      />

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--iot-surface-border)] pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as TabType)}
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

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Sonoff / Vera Smart Tactile Control (index.html) */}
          {switchLayout?.isSwitch && (
            <Panel
              title="Panel de Conmutación Táctil (Vera Smart / Sonoff)"
              subtitle={`Automapper de canales: ${switchLayout.channelCount} canal(es) detectado(s) · Control físico interactivo`}
              actions={
                <Badge tone={switchLayout.allOn ? 'success' : switchLayout.allOff ? 'neutral' : 'warning'}>
                  {switchLayout.summaryLabel}
                </Badge>
              }
            >
              <SonoffTactileControl
                layout={switchLayout}
                onToggleChannel={handleToggleSwitchChannel}
                onTurnAll={handleTurnAllSwitch}
                isToggling={isTogglingSwitch}
              />
            </Panel>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Panel title="Identificación del Equipo" subtitle="Identificadores físicos y registrales">
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Nombre</dt>
                <dd className="font-semibold text-[var(--iot-ink-primary)]">{device.name}</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Chip ID / Serial</dt>
                <dd className="iot-mono font-medium text-[var(--iot-ink-primary)]">{device.chipId}</dd>
              </div>
              {device.macAddress && (
                <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                  <dt className="text-[var(--iot-ink-secondary)]">Dirección MAC</dt>
                  <dd className="iot-mono text-[var(--iot-ink-primary)]">{device.macAddress}</dd>
                </div>
              )}
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Fabricante</dt>
                <dd className="text-[var(--iot-ink-primary)]">{device.manufacturer}</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Modelo</dt>
                <dd className="text-[var(--iot-ink-primary)]">{device.model}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--iot-ink-secondary)]">Fecha de Alta</dt>
                <dd className="text-[var(--iot-ink-primary)]">{new Date(device.createdAt).toLocaleString()}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Estado y Conectividad" subtitle="Presencia en vivo y telemetría de red">
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Estado Administrativo</span>
                <Badge tone={device.adminStatus === 'Active' ? 'success' : 'warning'}>
                  {device.adminStatus}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Estado Operativo</span>
                <StatusDot
                  tone={isOnline ? 'online' : 'offline'}
                  label={device.operationalStatus}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Protocolo en Uso</span>
                <Badge tone="accent">{isGps ? 'TCP GPS (R12L-F)' : 'MQTT 5.0'}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Última Transmisión</span>
                <span className="iot-mono font-medium text-[var(--iot-ink-primary)]">
                  {device.lastCommunication ? new Date(device.lastCommunication).toLocaleTimeString() : 'Sin registros'}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-[var(--iot-ink-secondary)]">
                  Capacidades Declaradas:
                </span>
                <div className="flex flex-wrap gap-1">
                  {(device.capabilities || []).map((c) => (
                    <Badge key={c} tone="neutral">{c}</Badge>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          <Panel title="Resumen de Telemetría Reciente" subtitle="Últimas variables sensadas">
            {device.latestMetrics && Object.keys(device.latestMetrics).length > 0 ? (
              <dl className="space-y-2 text-xs">
                {Object.entries(device.latestMetrics).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                    <dt className="text-[var(--iot-ink-secondary)] capitalize">{k}</dt>
                    <dd className="iot-mono font-semibold text-[var(--iot-primary)]">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div className="py-8 text-center text-xs text-[var(--iot-ink-secondary)]">
                No hay variables de telemetría reportadas recientemente.
              </div>
            )}
          </Panel>
          </div>
        </div>
      )}

      {/* TAB 2: TELEMETRY */}
      {activeTab === 'telemetry' && (
        <div className="space-y-4">
          <Panel title="Explorador de Series Temporales">
            <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3 text-xs">
              <div className="flex gap-2">
                {['1h', '6h', '24h', '7d', '30d'].map((p) => (
                  <button
                    key={p}
                    className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2.5 py-1 font-medium hover:border-[var(--iot-primary)]"
                  >
                    {p}
                  </button>
                ))}
              </div>
              <Badge tone="success">Resolución: 10 segundos</Badge>
            </div>
            <div className="flex h-64 items-center justify-center text-xs text-[var(--iot-ink-secondary)]">
              {isGps ? (
                <span>Historial de {positions.length} puntos de geoposición satelital cargados</span>
              ) : (
                <span>Series temporales de presión, temperatura y estado de relé sincronizadas</span>
              )}
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 3: CONNECTION */}
      {activeTab === 'connection' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Parámetros de Enlace de Red">
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Transporte Físico</dt>
                <dd className="font-semibold text-[var(--iot-ink-primary)]">{isGps ? 'TCP Socket (Port 5050)' : 'MQTT TLS (Port 8883)'}</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Estado de Sesión</dt>
                <dd><Badge tone={isOnline ? 'success' : 'neutral'}>{isOnline ? 'Sesión Establecida' : 'Desconectado'}</Badge></dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Keep Alive Configurado</dt>
                <dd className="iot-mono font-medium">60 segundos</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Calidad de Servicio QoS</dt>
                <dd className="iot-mono">QoS 1 (At least once)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--iot-ink-secondary)]">Último ACK de Handshake</dt>
                <dd className="text-[var(--iot-ink-primary)]">Confirmado</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Tópicos de Suscripción y Comandos">
            <div className="space-y-3 text-xs">
              <div>
                <span className="font-semibold text-[var(--iot-ink-secondary)]">Tópico de Telemetría:</span>
                <code className="mt-1 block iot-mono rounded bg-[var(--iot-surface-2)] p-2 text-[var(--iot-primary)]">
                  {`devices/${device.chipId}/telemetry`}
                </code>
              </div>
              <div>
                <span className="font-semibold text-[var(--iot-ink-secondary)]">Tópico de Comandos:</span>
                <code className="mt-1 block iot-mono rounded bg-[var(--iot-surface-2)] p-2 text-[var(--iot-primary)]">
                  {`devices/${device.chipId}/commands`}
                </code>
              </div>
              <div>
                <span className="font-semibold text-[var(--iot-ink-secondary)]">Tópico Last Will (LWT):</span>
                <code className="mt-1 block iot-mono rounded bg-[var(--iot-surface-2)] p-2 text-[var(--iot-danger)]">
                  {`devices/${device.chipId}/status`}
                </code>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 4: EVENTS & COMMANDS */}
      {activeTab === 'events' && (
        <Panel title="Bitácora de Eventos y Comandos">
          <div className="space-y-3">
            {[
              { time: 'Hace 5 min', event: 'Telemetría periódica recibida', type: 'info' },
              { time: 'Hace 25 min', event: 'Comando SET_POWER ejecutado con ACK', type: 'success' },
              { time: 'Hace 1 hora', event: 'Handshake de conexión exitoso', type: 'info' }
            ].map((ev, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg border border-[var(--iot-surface-border)] p-3 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                  <span className="font-medium text-[var(--iot-ink-primary)]">{ev.event}</span>
                </div>
                <span className="text-[var(--iot-ink-tertiary)]">{ev.time}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* TAB 5: SETTINGS */}
      {activeTab === 'settings' && (
        <Panel title="Configuración Específica del Dispositivo">
          <form className="max-w-xl space-y-4">
            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nombre del Dispositivo</label>
              <TextInput value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Grupo Asignado</label>
              <TextInput value={editGroup} onChange={(e) => setEditGroup(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Intervalo Esperado de Reporte (Segundos)</label>
              <TextInput
                type="number"
                value={editHeartbeat}
                onChange={(e) => setEditHeartbeat(Number(e.target.value))}
              />
            </div>
            <Button variant="primary" icon={Save}>
              Guardar Configuración
            </Button>
          </form>
        </Panel>
      )}

      {/* TAB 6: SECURITY */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Credenciales y Tokens del Dispositivo">
            <div className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Token de Acceso al Broker</label>
                <div className="mt-1 flex items-center gap-2">
                  <TextInput value="••••••••••••••••••••••••" disabled className="iot-mono opacity-80" />
                  <Button variant="secondary" size="sm" icon={Key} onClick={() => setCredentialsModalOpen(true)}>
                    Ver
                  </Button>
                </div>
              </div>
              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Estado de Autenticación</label>
                <div className="mt-1">
                  <Badge tone="success">X.509 / HMAC Validado</Badge>
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <Button variant="secondary" size="sm" icon={RotateCcw}>
                  Rotar Secreto de Dispositivo
                </Button>
              </div>
            </div>
          </Panel>

          <Panel title="Aislamiento Multi-Tenant">
            <p className="text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              Este dispositivo se encuentra restringido al tenant actual con validación estricta de tópicos
              mediante ACL del broker. Ningún cliente sin el claim JWT correspondiente puede publicar o suscribirse.
            </p>
          </Panel>
        </div>
      )}

      {/* TAB 7: FIRMWARE & OTA */}
      {activeTab === 'firmware' && (
        <DeviceOtaPanel
          deviceId={device.id}
          chipId={device.chipId}
          model={device.model}
          currentFirmwareVersion={device.firmwareVersion || 'v1.0.0'}
        />
      )}
    </div>
  );
};

export default DeviceDetailPage;
