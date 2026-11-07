import React, { useEffect, useState, useCallback, useRef } from 'react';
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
  RotateCcw,
  Building2,
  Check,
  ChevronRight,
  Info,
  Tags,
  Trash2,
  Wifi,
  X
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { api, DeviceTimerItem, LocalLanProbeResult } from '../../services/api';
import { signalRService } from '../../services/signalr';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useUiStore } from '../../shared/store/uiStore';
import { sanitizeUserFacingError } from '../../shared/presentation/labels';
import {
  DisplayAsType,
  getDisplayAsOption
} from '../../shared/presentation/displayAsCatalog';
import { useAuthStore } from '../../shared/store/authStore';
import { isAdminRole } from '../../shared/auth/roles';
import {
  PulseSettingValue,
  TactileSwitchControl,
  SwitchCommandPhase
} from '../../components/TactileSwitchControl';
import { DisplayAsIconBadge, DisplayAsModal } from '../../components/DisplayAsModal';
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
  SelectInput,
  Switch,
  cn
} from '../../shared/ui';
import { DeviceOtaPanel } from '../../components/DeviceOtaPanel';
import { DeviceAttributesPanel } from '../../components/DeviceAttributesPanel';
import type { Customer, EventItem } from '../../types';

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
  lastSeenAt?: string | null;
  lastCommunication?: string | null;
  capabilities?: string[];
  latestMetrics?: Record<string, unknown>;
  firmwareVersion?: string | null;
  channelCount?: number | null;
  wifiSsid?: string | null;
  localIp?: string | null;
  room?: string | null;
  displayAs?: string | null;
  lanControlEnabled?: boolean;
  pushNoticeEnabled?: boolean;
  offlineAlertEnabled?: boolean;
  deviceSettings?: Record<string, string> | null;
  /**
   * Cliente de negocio al que pertenece el dispositivo. El DTO del backend puede no
   * traerlos todavía; en ese caso la UI muestra un estado neutro ("Sin asignar").
   */
  customerId?: string | null;
  customerName?: string | null;
}

interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  satellites?: number | null;
}

type TabType = 'overview' | 'telemetry' | 'connection' | 'events' | 'attributes' | 'settings' | 'security' | 'firmware';
type LoadState = 'loading' | 'notfound' | 'error' | 'ready';

const DeviceEventsTab: React.FC<{ deviceId: string }> = ({ deviceId }) => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getEvents({ deviceId, limit: 100 });
      setEvents(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const getTone = (sev: string): 'danger' | 'warning' | 'neutral' => {
    if (sev === 'critical') return 'danger';
    if (sev === 'warning') return 'warning';
    return 'neutral';
  };

  return (
    <Panel
      title="Bitácora de Eventos y Comandos"
      subtitle="Historial de comandos enviados, respuestas del hardware y alertas registradas."
      actions={
        <>
          <Badge tone="neutral">{events.length} registro(s)</Badge>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={fetchEvents} disabled={loading}>
            {loading ? 'Cargando...' : 'Actualizar'}
          </Button>
        </>
      }
      padded={false}
    >
      {events.length === 0 ? (
        <EmptyState
          icon={Activity}
          title={loading ? 'Consultando eventos...' : 'Sin eventos recientes'}
          description="Los eventos y comandos de este dispositivo aparecerán aquí."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-subtle)] text-[11px] font-medium text-[var(--iot-ink-tertiary)]">
              <tr>
                <th className="px-4 py-2.5">Fecha y Hora</th>
                <th className="px-4 py-2.5">Severidad</th>
                <th className="px-4 py-2.5">Tipo</th>
                <th className="px-4 py-2.5">Título</th>
                <th className="px-4 py-2.5">Detalles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--iot-surface-border)]">
              {events.map((evt) => (
                <tr key={evt.id} className="hover:bg-[var(--iot-surface-subtle)]/50 transition-colors">
                  <td className="whitespace-nowrap px-4 py-3 iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                    {new Date(evt.timestampUtc).toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Badge tone={getTone(evt.severity)}>
                      {evt.severity}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 capitalize text-[var(--iot-ink-secondary)]">
                    {evt.eventType}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-[var(--iot-ink-primary)]">
                    {evt.title}
                  </td>
                  <td className="max-w-md px-4 py-3 text-[var(--iot-ink-secondary)] break-words">
                    {evt.message}
                    {evt.dataJson && (
                      <pre className="mt-1 max-h-16 overflow-y-auto rounded bg-[var(--iot-surface-subtle)] p-1 iot-mono text-[10px] text-[var(--iot-ink-tertiary)]">
                        {evt.dataJson}
                      </pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
};

/**
 * C2. Detalle del Dispositivo con 7 Pestañas Canónicas (UI.md §5 C2)
 */
export const DeviceDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { patchDevice, removeDevice } = useDeviceStore();
  const { openTelemetryDrawer, setCredentialsModalOpen } = useUiStore();
  const isAdmin = isAdminRole(useAuthStore((s) => s.user?.role));

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [state, setState] = useState<LoadState>('loading');
  const [device, setDevice] = useState<DeviceDetail | null>(null);
  const [positions, setPositions] = useState<HistoricalPosition[]>([]);
  const [error, setError] = useState<string>('');

  // Asignación de cliente (concepto de negocio). Sólo se expone a admins (gating de UX);
  // la autorización real del endpoint la aplica el backend.
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [assignMsg, setAssignMsg] = useState('');
  const [assignError, setAssignError] = useState('');

  // Settings tab form state
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState('');
  const [editHeartbeat, setEditHeartbeat] = useState(60);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [confirmUnbind, setConfirmUnbind] = useState(false);
  const [unbinding, setUnbinding] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showDisplayAsModal, setShowDisplayAsModal] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showStartupModal, setShowStartupModal] = useState(false);
  const [firmwareAvailability, setFirmwareAvailability] = useState<{
    currentVersion: string;
    updateAvailable: boolean;
    availableVersion?: string | null;
    releaseNotes?: string | null;
  } | null>(null);

  // Switch overrides and handlers for the tactile switch control
  const [switchOverrides, setSwitchOverrides] = useState<Record<string, boolean>>({});
  const [isTogglingSwitch, setIsTogglingSwitch] = useState(false);
  const [commandPhase, setCommandPhase] = useState<SwitchCommandPhase>('idle');
  const [switchError, setSwitchError] = useState<string>('');
  const [deviceTimers, setDeviceTimers] = useState<DeviceTimerItem[]>([]);
  const activeCommandRef = useRef<{
    commandId: string;
    channelIndex?: number;
    desiredState: boolean;
    prevOverrides: Record<string, boolean>;
  } | null>(null);
  const commandTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCommandTimeout = useCallback(() => {
    if (commandTimeoutRef.current) {
      clearTimeout(commandTimeoutRef.current);
      commandTimeoutRef.current = null;
    }
  }, []);

  const armCommandTimeout = useCallback(
    (commandId: string) => {
      clearCommandTimeout();
      commandTimeoutRef.current = setTimeout(() => {
        if (activeCommandRef.current?.commandId !== commandId) return;
        const pending = activeCommandRef.current;
        activeCommandRef.current = null;
        setSwitchOverrides(pending.prevOverrides);
        setCommandPhase('timeout');
      }, 8000);
    },
    [clearCommandTimeout]
  );

  // Cambio de red Wi-Fi (MQTT 5.0 condicionado a misma red local)
  const [lanProbe, setLanProbe] = useState<LocalLanProbeResult>({ reachable: false });
  const [probingLan, setProbingLan] = useState(false);
  const [newWifiSsid, setNewWifiSsid] = useState('');
  const [newWifiPassword, setNewWifiPassword] = useState('');
  const [changingWifi, setChangingWifi] = useState(false);
  const [wifiMsg, setWifiMsg] = useState('');
  const [wifiError, setWifiError] = useState('');

  const handleSaveDeviceTimers = async (nextTimers: DeviceTimerItem[]) => {
    if (!device) return;
    const res = await api.updateDeviceTimers(device.id, nextTimers);
    setDeviceTimers(res.timers);
  };

  const runLocalLanProbe = useCallback(async (ip?: string | null) => {
    const cleanIp = (ip || '').trim();
    if (!cleanIp) {
      setLanProbe({ reachable: false });
      return;
    }
    setProbingLan(true);
    try {
      const result = await api.probeDeviceLocalLan(cleanIp);
      setLanProbe(result);
    } finally {
      setProbingLan(false);
    }
  }, []);

  const switchLayout = device ? mapSwitchChannels(device, switchOverrides) : null;

  const handleToggleSwitchChannel = async (channelIndex: number, nextState: boolean) => {
    if (!device) return;
    setIsTogglingSwitch(true);
    setSwitchError('');
    const key = `${device.id}_ch${channelIndex}`;
    const prevOverrides = { ...switchOverrides };
    const clientRequestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${device.id}-${Date.now()}-${channelIndex}`;

    activeCommandRef.current = {
      commandId: clientRequestId,
      channelIndex,
      desiredState: nextState,
      prevOverrides
    };
    setCommandPhase('sending');
    setSwitchOverrides((prev) => ({ ...prev, [key]: nextState }));

    try {
      const res = await apiClient.post<{ commandId?: string }>(
        `/devices/${device.id}/commands`,
        {
          commandName: 'SET_POWER',
          arguments: { channel: channelIndex, state: nextState ? 'ON' : 'OFF' },
          payloadJson: JSON.stringify({ channel: channelIndex, state: nextState ? 'ON' : 'OFF' }),
          clientRequestId,
          allowOfflineQueueing: false
        },
        { headers: { 'Idempotency-Key': clientRequestId } }
      );
      const serverCommandId = res.data?.commandId || clientRequestId;
      if (activeCommandRef.current?.commandId === clientRequestId) {
        activeCommandRef.current.commandId = serverCommandId;
        setCommandPhase('executing');
        armCommandTimeout(serverCommandId);
      }
    } catch (e) {
      clearCommandTimeout();
      activeCommandRef.current = null;
      setSwitchOverrides(prevOverrides);
      setCommandPhase('error');
      const err = e as { response?: { data?: { error?: string } } };
      setSwitchError(
        sanitizeUserFacingError(
          err.response?.data?.error || (e as Error).message || 'No se pudo enviar la orden al interruptor.'
        )
      );
    } finally {
      setIsTogglingSwitch(false);
    }
  };

  const handleTurnAllSwitch = async (nextState: boolean) => {
    if (!device || !switchLayout) return;
    setIsTogglingSwitch(true);
    setSwitchError('');
    const prevOverrides = { ...switchOverrides };
    const newOverrides: Record<string, boolean> = {};
    switchLayout.channels.forEach((c) => {
      newOverrides[`${device.id}_ch${c.channelIndex}`] = nextState;
    });
    const clientRequestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${device.id}-${Date.now()}-all`;

    activeCommandRef.current = {
      commandId: clientRequestId,
      desiredState: nextState,
      prevOverrides
    };
    setCommandPhase('sending');
    setSwitchOverrides((prev) => ({ ...prev, ...newOverrides }));

    try {
      const res = await apiClient.post<{ commandId?: string }>(
        `/devices/${device.id}/commands`,
        {
          commandName: 'SET_POWER_ALL',
          arguments: { state: nextState ? 'ON' : 'OFF' },
          payloadJson: JSON.stringify({ state: nextState ? 'ON' : 'OFF' }),
          clientRequestId,
          allowOfflineQueueing: false
        },
        { headers: { 'Idempotency-Key': clientRequestId } }
      );
      const serverCommandId = res.data?.commandId || clientRequestId;
      if (activeCommandRef.current?.commandId === clientRequestId) {
        activeCommandRef.current.commandId = serverCommandId;
        setCommandPhase('executing');
        armCommandTimeout(serverCommandId);
      }
    } catch (e) {
      clearCommandTimeout();
      activeCommandRef.current = null;
      setSwitchOverrides(prevOverrides);
      setCommandPhase('error');
      const err = e as { response?: { data?: { error?: string } } };
      setSwitchError(
        sanitizeUserFacingError(
          err.response?.data?.error || (e as Error).message || 'No se pudo enviar la orden al interruptor.'
        )
      );
    } finally {
      setIsTogglingSwitch(false);
    }
  };

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const [deviceRes, posRes, timersRes, fwAvailRes] = await Promise.all([
        apiClient.get<DeviceDetail>(`/devices/${id}`),
        apiClient
          .get<{ positions: HistoricalPosition[] }>(`/devices/${id}/positions?limit=50`)
          .catch(() => ({ data: { positions: [] } })),
        api.getDeviceTimers(id).catch(() => ({ deviceId: id, timers: [] as DeviceTimerItem[], deliveredViaMqtt: false, updatedAtUtc: '' })),
        api.getAvailableDeviceFirmware(id)
      ]);
      setDevice(deviceRes.data);
      setEditName(deviceRes.data.name);
      setEditGroup(deviceRes.data.room ?? '');
      setSelectedCustomerId(deviceRes.data.customerId ?? '');
      setPositions(posRes.data?.positions ?? []);
      setDeviceTimers(timersRes.timers ?? []);
      setFirmwareAvailability(fwAvailRes);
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

  useEffect(() => {
    if (activeTab === 'settings' && device?.localIp) {
      runLocalLanProbe(device.localIp);
    }
  }, [activeTab, device?.localIp, runLocalLanProbe]);

  // Sincronización en tiempo real vía SignalR para reflejar confirmaciones físicas del relé, comandos y temporizadores
  useEffect(() => {
    if (!id) return;

    const unsubTelemetry = signalRService.onTelemetryReceived((data) => {
      setDevice((prev) => {
        if (!prev) return prev;
        const matchesId = data.deviceId === prev.id;
        const matchesChip = Boolean(data.chipId && prev.chipId && data.chipId.toUpperCase() === prev.chipId.toUpperCase());
        if (!matchesId && !matchesChip) return prev;

        const incoming = (data.metrics || {}) as Record<string, unknown>;
        const prevMetrics = (prev.latestMetrics || {}) as Record<string, unknown>;
        const prevVer = Number(prevMetrics.state_version ?? prevMetrics.stateVersion ?? 0);
        const incomingVer = Number(incoming.state_version ?? incoming.stateVersion ?? 0);

        // Protección monotónica state_version contra frames fuera de orden
        if (incomingVer > 0 && prevVer > 0 && incomingVer < prevVer && !(incomingVer <= 1 && prevVer > 2)) {
          return prev;
        }

        const hasRelayMetric = Object.keys(incoming).some(
          (k) =>
            k.startsWith('switch_') ||
            k.startsWith('relay_') ||
            k.includes('switch') ||
            k === 'state' ||
            k === 'power'
        );
        if (hasRelayMetric) {
          setSwitchOverrides((prevOverrides) => {
            const nextOverrides = { ...prevOverrides };
            let clearedSpecific = false;
            for (let ch = 1; ch <= 16; ch++) {
              if (
                incoming[`switch_${ch}`] !== undefined ||
                incoming[`relay_state_${ch}`] !== undefined ||
                incoming[`device_switch${ch}_state_binary`] !== undefined
              ) {
                delete nextOverrides[`${prev.id}_ch${ch}`];
                clearedSpecific = true;
              }
            }
            return clearedSpecific ? nextOverrides : {};
          });
          setSwitchError('');
          if (activeCommandRef.current) {
            clearCommandTimeout();
            activeCommandRef.current = null;
            setCommandPhase('confirmed');
          }
        }

        const mergedMetrics: Record<string, unknown> = { ...prevMetrics, ...incoming };
        for (const countKey of ['channel_count', 'devices_count']) {
          const prevC = Number(prevMetrics[countKey]);
          const nextC = Number(incoming[countKey]);
          if (Number.isFinite(prevC) && Number.isFinite(nextC)) {
            mergedMetrics[countKey] = Math.max(prevC, nextC);
          }
        }

        const nowIso = new Date().toISOString();
        return {
          ...prev,
          operationalStatus: 'Online',
          lastSeenAt: nowIso,
          lastCommunication: nowIso,
          latestMetrics: mergedMetrics
        };
      });
    });

    const unsubCommand = signalRService.onCommandStatusUpdated((evt) => {
      if (evt.deviceId && evt.deviceId !== id) return;
      const pending = activeCommandRef.current;
      if (pending && evt.commandId && pending.commandId !== evt.commandId) {
        return;
      }
      const norm = (evt.status || '').toLowerCase();
      if (norm === 'sent' || norm === 'dispatched') {
        setCommandPhase('executing');
        return;
      }
      if (norm === 'confirmed' || norm === 'applied') {
        clearCommandTimeout();
        activeCommandRef.current = null;
        if (evt.resultJson) {
          try {
            const parsed = JSON.parse(evt.resultJson) as Record<string, unknown>;
            const ackVer = Number(parsed.stateVersion ?? parsed.state_version ?? 0);
            setDevice((prev) => {
              if (!prev) return prev;
              const prevMetrics = (prev.latestMetrics || {}) as Record<string, unknown>;
              const prevVer = Number(prevMetrics.state_version ?? prevMetrics.stateVersion ?? 0);
              if (ackVer > 0 && prevVer > 0 && ackVer < prevVer) return prev;
              const nextMetrics: Record<string, unknown> = { ...prevMetrics };
              if (ackVer > 0) nextMetrics.state_version = ackVer;
              if (Array.isArray(parsed.switches)) {
                for (const s of parsed.switches as Array<Record<string, unknown>>) {
                  const ch = Number(s.outlet ?? 0) + 1;
                  const on = s.switch === 'on' || s.switch === true;
                  nextMetrics[`switch_${ch}`] = on;
                  nextMetrics[`relay_state_${ch}`] = on ? 1 : 0;
                  if (ch === 1) {
                    nextMetrics.switch = on;
                    nextMetrics.relay = on;
                    nextMetrics.relay_state = on ? 1 : 0;
                  }
                }
              } else if (parsed.reportedState !== undefined && parsed.reportedState !== null) {
                const on = parsed.reportedState === true || parsed.reportedState === 'on' || parsed.reportedState === 1;
                const ch = Number(parsed.channel ?? 1);
                nextMetrics[`switch_${ch}`] = on;
                nextMetrics[`relay_state_${ch}`] = on ? 1 : 0;
                if (ch <= 1) {
                  nextMetrics.switch = on;
                  nextMetrics.relay = on;
                  nextMetrics.relay_state = on ? 1 : 0;
                }
              }
              return { ...prev, operationalStatus: 'Online', latestMetrics: nextMetrics };
            });
            setSwitchOverrides({});
          } catch {
            // Ignorar JSON parcial
          }
        }
        setCommandPhase('confirmed');
        return;
      }
      if (norm === 'timedout' || norm === 'timeout') {
        clearCommandTimeout();
        if (pending) {
          setSwitchOverrides(pending.prevOverrides);
        }
        activeCommandRef.current = null;
        setCommandPhase('timeout');
        return;
      }
      if (norm === 'failed' || norm === 'rejected' || norm === 'stale_rejected') {
        clearCommandTimeout();
        if (pending) {
          setSwitchOverrides(pending.prevOverrides);
        }
        activeCommandRef.current = null;
        setCommandPhase('error');
      }
    });

    const unsubAlerts = signalRService.onAlertReceived((alert) => {
      if (alert.deviceId !== id) return;
      if ((alert.alertType || '').toUpperCase() === 'TIMERS_UPDATED') {
        try {
          const parsed = JSON.parse(alert.message);
          const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.timers)
            ? parsed.timers
            : null;
          if (list) {
            setDeviceTimers(list as DeviceTimerItem[]);
          }
        } catch {
          // Ignorar mensaje no JSON
        }
      }
    });

    const unsubStatus = signalRService.onDeviceStatusUpdated((data) => {
      if (String(data.status).toLowerCase() === 'unlinked') {
        if (data.deviceId === id) {
          removeDevice(data.deviceId);
          navigate('/devices');
        }
        return;
      }
      setDevice((prev) => {
        if (!prev) return prev;
        const matchesId = data.deviceId === prev.id;
        const matchesChip = Boolean(data.chipId && prev.chipId && data.chipId.toUpperCase() === prev.chipId.toUpperCase());
        if (!matchesId && !matchesChip) return prev;

        const ts = data.timestamp || new Date().toISOString();
        return {
          ...prev,
          operationalStatus: data.status as 'Online' | 'Offline' | 'Error' | 'Degraded',
          lastSeenAt: data.status === 'Online' ? ts : prev.lastSeenAt,
          lastCommunication: data.status === 'Online' ? ts : prev.lastCommunication
        };
      });
    });

    return () => {
      clearCommandTimeout();
      unsubTelemetry();
      unsubCommand();
      unsubAlerts();
      unsubStatus();
    };
  }, [id, clearCommandTimeout]);

  // El selector de asignación se alimenta del árbol de clientes (lista plana ya acotada
  // por el backend). Sólo se carga para admins, que son quienes pueden reasignar.
  useEffect(() => {
    if (!isAdmin) return;
    let mounted = true;
    api
      .getCustomers()
      .then((list) => {
        if (mounted) setCustomers(list);
      })
      .catch(() => {
        if (mounted) setCustomers([]);
      });
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  const handleAssignCustomer = async () => {
    if (!device || !selectedCustomerId) return;
    setAssigning(true);
    setAssignMsg('');
    setAssignError('');
    try {
      await api.assignDeviceToCustomer(device.id, selectedCustomerId);
      setAssignMsg('Cliente actualizado correctamente.');
      await load();
    } catch (e) {
      setAssignError((e as Error).message || 'No se pudo asignar el cliente.');
    } finally {
      setAssigning(false);
    }
  };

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
    { id: 'overview', label: 'Resumen', icon: Cpu },
    { id: 'telemetry', label: 'Mediciones', icon: Activity },
    { id: 'connection', label: 'Conexión', icon: Radio },
    { id: 'events', label: 'Actividad', icon: Bell },
    { id: 'attributes', label: 'Atributos', icon: Tags },
    { id: 'settings', label: 'Ajustes', icon: Sliders },
    { id: 'security', label: 'Seguridad', icon: Shield },
    { id: 'firmware', label: 'Actualizaciones', icon: HardDriveDownload }
  ];

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device || !editName.trim()) return;
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsError('');
    try {
      const updated = await api.updateDevice(device.id, {
        name: editName.trim(),
        room: editGroup.trim()
      });
      await api
        .setDeviceAttributes(device.id, 'shared', { heartbeatInterval: String(editHeartbeat) })
        .catch(() => undefined);
      setDevice((prev) =>
        prev
          ? {
              ...prev,
              name: updated.name || editName.trim(),
              room: updated.room ?? editGroup.trim()
            }
          : prev
      );
      patchDevice(device.id, {
        name: updated.name || editName.trim(),
        room: updated.room ?? editGroup.trim()
      });
      setShowNameModal(false);
      setShowLocationModal(false);
      setSettingsMsg('Ajustes del dispositivo guardados correctamente.');
    } catch (err: unknown) {
      setSettingsError(sanitizeUserFacingError(err, 'No se pudieron guardar los ajustes.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePatchSettingFlags = async (patch: {
    displayAs?: DisplayAsType;
    room?: string;
    lanControlEnabled?: boolean;
    pushNoticeEnabled?: boolean;
    offlineAlertEnabled?: boolean;
  }) => {
    if (!device) return;
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsError('');
    try {
      const updated = await api.updateDevice(device.id, patch);
      setDevice((prev) =>
        prev
          ? {
              ...prev,
              room: updated.room ?? patch.room ?? prev.room,
              displayAs: updated.displayAs ?? patch.displayAs ?? prev.displayAs,
              lanControlEnabled: updated.lanControlEnabled ?? patch.lanControlEnabled ?? prev.lanControlEnabled,
              pushNoticeEnabled: updated.pushNoticeEnabled ?? patch.pushNoticeEnabled ?? prev.pushNoticeEnabled,
              offlineAlertEnabled: updated.offlineAlertEnabled ?? patch.offlineAlertEnabled ?? prev.offlineAlertEnabled
            }
          : prev
      );
      patchDevice(device.id, {
        room: updated.room ?? patch.room,
        displayAs: updated.displayAs ?? patch.displayAs,
        lanControlEnabled: updated.lanControlEnabled ?? patch.lanControlEnabled,
        pushNoticeEnabled: updated.pushNoticeEnabled ?? patch.pushNoticeEnabled,
        offlineAlertEnabled: updated.offlineAlertEnabled ?? patch.offlineAlertEnabled
      });
      if (patch.room !== undefined) {
        setEditGroup(patch.room);
      }
      setShowDisplayAsModal(false);
      setShowLocationModal(false);
      setSettingsMsg('Configuración actualizada.');
    } catch (err: unknown) {
      setSettingsError(sanitizeUserFacingError(err, 'No se pudo actualizar la configuración.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const rawStartup = String(
    device.deviceSettings?.startup ?? device.latestMetrics?.startup ?? 'stay'
  ).toLowerCase();
  const currentStartupMode: 'stay' | 'on' | 'off' =
    rawStartup === 'on' ? 'on' : rawStartup === 'off' ? 'off' : 'stay';
  const startupLabel =
    currentStartupMode === 'on'
      ? 'Encendido'
      : currentStartupMode === 'off'
      ? 'Apagado'
      : 'Último estado';

  const rawSled = device.deviceSettings?.sledOnline ?? device.latestMetrics?.sledOnline;
  const networkLedOn =
    rawSled === undefined || rawSled === null
      ? true
      : rawSled === true || String(rawSled).toLowerCase() === 'on' || String(rawSled) === '1';

  const currentPulseConfig: PulseSettingValue = {
    enabled:
      device.deviceSettings?.pulse === 'on' ||
      device.deviceSettings?.pulse === 'true' ||
      device.latestMetrics?.pulse === true,
    widthMs:
      Number(device.deviceSettings?.pulseWidth ?? device.latestMetrics?.pulseWidth ?? 1000) || 1000
  };

  const handleSaveStartupMode = async (mode: 'stay' | 'on' | 'off') => {
    if (!device) return;
    setSavingSettings(true);
    setSettingsError('');
    try {
      await api.sendCommand(device.id, `startup:${mode}`);
      setDevice((prev) =>
        prev
          ? {
              ...prev,
              deviceSettings: { ...(prev.deviceSettings ?? {}), startup: mode }
            }
          : prev
      );
      setShowStartupModal(false);
      setSettingsMsg('Estado de encendido actualizado.');
    } catch (err: unknown) {
      setSettingsError(sanitizeUserFacingError(err, 'No se pudo actualizar el estado de encendido.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleNetworkLed = async () => {
    if (!device) return;
    const next = !networkLedOn;
    setSettingsError('');
    try {
      await api.sendCommand(device.id, next ? 'sled:on' : 'sled:off');
      setDevice((prev) =>
        prev
          ? {
              ...prev,
              deviceSettings: { ...(prev.deviceSettings ?? {}), sledOnline: next ? 'on' : 'off' }
            }
          : prev
      );
    } catch (err: unknown) {
      setSettingsError(sanitizeUserFacingError(err, 'No se pudo cambiar el indicador de red.'));
    }
  };

  const handleSavePulseSetting = async (nextPulse: PulseSettingValue) => {
    if (!device) return;
    const wire = nextPulse.enabled ? `pulse:on,${nextPulse.widthMs}` : 'pulse:off';
    await api.sendCommand(device.id, wire);
    setDevice((prev) =>
      prev
        ? {
            ...prev,
            deviceSettings: {
              ...(prev.deviceSettings ?? {}),
              pulse: nextPulse.enabled ? 'on' : 'off',
              pulseWidth: String(nextPulse.widthMs)
            }
          }
        : prev
    );
  };

  const currentDisplayOption = getDisplayAsOption(
    device.displayAs,
    isSwitch ? 'switch' : 'default'
  );
  const resolvedFirmwareVersion =
    device.firmwareVersion ||
    firmwareAvailability?.currentVersion ||
    String(device.latestMetrics?.firmware_version ?? device.latestMetrics?.fw_version ?? '1.0.0');

  const handleUnbindDevice = async () => {
    if (!device) return;
    setUnbinding(true);
    setSettingsError('');
    try {
      await api.unlinkDevice(device.id);
      removeDevice(device.id);
      navigate('/devices');
    } catch (err: unknown) {
      setSettingsError(sanitizeUserFacingError(err, 'No se pudo desvincular el dispositivo.'));
      setUnbinding(false);
    }
  };

  const currentWifiSsid = lanProbe.ssid || device.wifiSsid || null;
  const isSameLocalNetworkVerified = Boolean(isOnline && lanProbe.reachable && lanProbe.lanProof);

  const handleChangeDeviceWifi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device) return;
    setWifiMsg('');
    setWifiError('');

    const targetSsid = newWifiSsid.trim();
    if (!targetSsid || targetSsid.length > 32) {
      setWifiError('Indica un nombre de red Wi-Fi 2.4 GHz válido (1 a 32 caracteres).');
      return;
    }
    if (newWifiPassword.length > 0 && (newWifiPassword.length < 8 || newWifiPassword.length > 64)) {
      setWifiError('La contraseña Wi-Fi debe estar vacía (red abierta) o tener entre 8 y 64 caracteres.');
      return;
    }
    if (!isSameLocalNetworkVerified) {
      setWifiError(
        currentWifiSsid
          ? `Tu PC debe estar conectado a la misma red Wi-Fi local (${currentWifiSsid}) que el dispositivo para cambiar sus credenciales.`
          : 'Tu PC debe estar en la misma red local Wi-Fi que el dispositivo para cambiar sus credenciales.'
      );
      return;
    }

    setChangingWifi(true);
    try {
      await api.changeDeviceWifi(device.id, {
        ssid: targetSsid,
        password: newWifiPassword,
        clientWifiSsid: currentWifiSsid,
        lanProof: lanProbe.lanProof ?? null,
        clientPlatform: 'web'
      });
      setNewWifiPassword('');
      setWifiMsg(
        `Credenciales enviadas por MQTT 5.0 hacia "${targetSsid}". Si la nueva red responde, el equipo migrará automáticamente; de lo contrario conservará su red actual.`
      );
    } catch (err: unknown) {
      setWifiError(
        sanitizeUserFacingError(
          err,
          'No se pudo cambiar la red Wi-Fi. Verifica que tu PC esté en la misma red local que el dispositivo.'
        )
      );
    } finally {
      setChangingWifi(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={device.name}
        subtitle={`${device.model} de ${device.manufacturer} · Serie: ${device.chipId}`}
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
              icon={Info}
              onClick={() => setShowInfoModal(true)}
            >
              Información
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Sliders}
              onClick={() => setActiveTab('settings')}
            >
              Ajustes
            </Button>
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
          {/* Control táctil de conmutación */}
          {switchLayout?.isSwitch && (
            <Panel
              title="Panel de Conmutación Táctil"
              subtitle={`Automapper de canales: ${switchLayout.channelCount} canal(es) detectado(s). Control físico interactivo`}
              actions={
                <Badge tone={switchLayout.allOn ? 'success' : switchLayout.allOff ? 'neutral' : 'warning'}>
                  {switchLayout.summaryLabel}
                </Badge>
              }
            >
              {switchError && (
                <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
                  {switchError}
                </div>
              )}
              <TactileSwitchControl
                layout={switchLayout}
                onToggleChannel={handleToggleSwitchChannel}
                onTurnAll={handleTurnAllSwitch}
                isToggling={isTogglingSwitch}
                commandPhase={commandPhase}
                timers={deviceTimers}
                onSaveTimers={handleSaveDeviceTimers}
                pulseConfig={currentPulseConfig}
                onSavePulse={handleSavePulseSetting}
              />
            </Panel>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Panel title="Identificación del Dispositivo" subtitle="Identificadores físicos y registrales">
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Nombre</dt>
                <dd className="font-semibold text-[var(--iot-ink-primary)]">{device.name}</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Número de serie</dt>
                <dd className="iot-mono font-medium text-[var(--iot-ink-primary)]">{device.chipId}</dd>
              </div>
              {device.macAddress && (
                <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                  <dt className="text-[var(--iot-ink-secondary)]">Identificador de red</dt>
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
                <span className="text-[var(--iot-ink-secondary)]">Tipo de Conexión</span>
                <Badge tone="accent">{isGps ? 'Rastreo GPS' : 'En tiempo real'}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Última Transmisión</span>
                <span className="iot-mono font-medium text-[var(--iot-ink-primary)]">
                  {(device.lastSeenAt ?? device.lastCommunication)
                    ? new Date((device.lastSeenAt ?? device.lastCommunication)!).toLocaleTimeString()
                    : 'Sin registros'}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <span className="mb-2 block text-[11px] font-semibold text-[var(--iot-ink-secondary)]">
                  Capacidades declaradas:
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

          {/* Asignación de Cliente / Organización (concepto de negocio) */}
          <Panel
            title="Cliente"
            subtitle="Organización a la que pertenece este dispositivo dentro de tu cuenta."
          >
            <div className="flex flex-col gap-4 text-xs">
              <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
                <span className="text-[var(--iot-ink-secondary)]">Cliente actual</span>
                {device.customerName ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--iot-ink-primary)]">
                    <Building2 className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                    {device.customerName}
                  </span>
                ) : (
                  <Badge tone="neutral">Sin asignar</Badge>
                )}
              </div>

              {isAdmin ? (
                customers.length > 0 ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                        Asignar a cliente
                      </label>
                      <SelectInput
                        icon={Building2}
                        className="w-full"
                        value={selectedCustomerId}
                        onChange={(e) => {
                          setSelectedCustomerId(e.target.value);
                          setAssignMsg('');
                          setAssignError('');
                        }}
                      >
                        <option value="">Selecciona un cliente…</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id} disabled={!c.isActive}>
                            {'\u00A0\u00A0'.repeat(c.level)}
                            {c.name}
                            {c.isActive ? '' : ' (inactivo)'}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={assigning ? undefined : Check}
                      loading={assigning}
                      disabled={!selectedCustomerId || selectedCustomerId === (device.customerId ?? '')}
                      onClick={handleAssignCustomer}
                    >
                      {device.customerId ? 'Reasignar' : 'Asignar'}
                    </Button>
                  </div>
                ) : (
                  <p className="text-[var(--iot-ink-tertiary)]">
                    Aún no hay clientes disponibles. Crea uno en la sección de Clientes para poder asignar este dispositivo.
                  </p>
                )
              ) : (
                <p className="text-[var(--iot-ink-tertiary)]">
                  Sólo los administradores pueden cambiar la asignación de cliente.
                </p>
              )}

              {assignMsg && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-success)]/30 bg-[var(--iot-success-soft)] p-2.5 text-[var(--iot-success)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{assignMsg}</span>
                </div>
              )}
              {assignError && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-2.5 text-[var(--iot-danger)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{assignError}</span>
                </div>
              )}
            </div>
          </Panel>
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
          <Panel title="Estado de la Conexión">
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Tipo de Conexión</dt>
                <dd className="font-semibold text-[var(--iot-ink-primary)]">{isGps ? 'Rastreo GPS' : 'En tiempo real'}</dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Estado de Sesión</dt>
                <dd><Badge tone={isOnline ? 'success' : 'neutral'}>{isOnline ? 'Conectado' : 'Desconectado'}</Badge></dd>
              </div>
              <div className="flex justify-between border-b border-[var(--iot-surface-border)] pb-1.5">
                <dt className="text-[var(--iot-ink-secondary)]">Última Transmisión</dt>
                <dd className="iot-mono font-medium">{device.lastCommunication ? new Date(device.lastCommunication).toLocaleString() : 'Sin registros'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--iot-ink-secondary)]">Seguridad</dt>
                <dd><Badge tone="success">Conexión cifrada</Badge></dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Capacidades de Comunicación">
            <div className="space-y-3 text-xs text-[var(--iot-ink-secondary)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                <span>Envío de mediciones en tiempo real</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                <span>Recepción de comandos remotos</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                <span>Aviso automático de desconexión</span>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 4: EVENTS & COMMANDS */}
      {activeTab === 'events' && (
        <DeviceEventsTab deviceId={device.id} />
      )}

      {/* TAB: ATRIBUTOS */}
      {activeTab === 'attributes' && (
        <DeviceAttributesPanel deviceId={device.id} canEdit={isAdmin} />
      )}

      {/* TAB 5: SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          {settingsMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--iot-success)]/25 bg-[var(--iot-success-soft)] px-4 py-3 text-xs text-[var(--iot-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{settingsMsg}</span>
            </div>
          )}

          {settingsError && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--iot-danger)]/25 bg-[var(--iot-danger-soft)] px-4 py-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{settingsError}</span>
            </div>
          )}

          {/* Contenedor agrupado limpio estilo Device Settings */}
          <div className="mx-auto max-w-3xl space-y-5 rounded-2xl bg-[#F4F5F7] dark:bg-[var(--iot-surface-subtle)] p-4 sm:p-6">
            {/* Sección 1: Información básica */}
            <div>
              <h4 className="mb-2 px-1 text-xs font-medium text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                Información básica
              </h4>
              <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] overflow-hidden rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                {/* Nombre */}
                <button
                  type="button"
                  onClick={() => {
                    setEditName(device.name);
                    setShowNameModal(true);
                  }}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Nombre
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span className="max-w-[220px] truncate">{device.name}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {/* Versión actual */}
                <button
                  type="button"
                  onClick={() => setActiveTab('firmware')}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Versión actual: <span className="iot-tabnum ml-1">{resolvedFirmwareVersion}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px]">
                    {firmwareAvailability?.updateAvailable && firmwareAvailability.availableVersion ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#3598FF]">
                        <span className="h-2 w-2 rounded-full bg-[#F1524B]" />
                        <span>Nueva versión: {firmwareAvailability.availableVersion}</span>
                      </span>
                    ) : (
                      <span className="text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                        Última versión
                      </span>
                    )}
                    <ChevronRight className="h-4 w-4 text-[#8C9198] opacity-70" />
                  </span>
                </button>

                {/* Mostrar como */}
                <button
                  type="button"
                  onClick={() => setShowDisplayAsModal(true)}
                  className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Mostrar como
                  </span>
                  <span className="inline-flex items-center gap-2 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <DisplayAsIconBadge displayAs={currentDisplayOption.id} size="sm" />
                    <span>{currentDisplayOption.labelEs}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>
              </div>
            </div>

            {/* Sección 2: Accesos rápidos */}
            <div>
              <h4 className="mb-2 px-1 text-xs font-medium text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                Accesos rápidos
              </h4>
              <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] overflow-hidden rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                {/* Asignar ubicación */}
                <button
                  type="button"
                  onClick={() => {
                    setEditGroup(device.room ?? '');
                    setShowLocationModal(true);
                  }}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Asignar ubicación
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{device.room || 'Sin asignar'}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {/* Control LAN */}
                <div className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <span className="block text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                      Control LAN
                    </span>
                    <span className="text-[11px] text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                      Permite control directo de baja latencia cuando el equipo está en la red local
                    </span>
                  </div>
                  <Switch
                    checked={device.lanControlEnabled !== false}
                    onChange={() =>
                      handlePatchSettingFlags({
                        lanControlEnabled: !(device.lanControlEnabled !== false)
                      })
                    }
                    disabled={savingSettings}
                  />
                </div>
              </div>
            </div>

            {/* Sección 3: Ajustes del dispositivo */}
            <div>
              <h4 className="mb-2 px-1 text-xs font-medium text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                Ajustes del dispositivo
              </h4>
              <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] overflow-hidden rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                {/* Notificaciones de actividad */}
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Notificaciones de actividad
                  </span>
                  <Switch
                    checked={device.pushNoticeEnabled !== false}
                    onChange={() =>
                      handlePatchSettingFlags({
                        pushNoticeEnabled: !(device.pushNoticeEnabled !== false)
                      })
                    }
                    disabled={savingSettings}
                  />
                </div>

                {/* Alerta de desconexión */}
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Alerta de desconexión
                  </span>
                  <Switch
                    checked={device.offlineAlertEnabled !== false}
                    onChange={() =>
                      handlePatchSettingFlags({
                        offlineAlertEnabled: !(device.offlineAlertEnabled !== false)
                      })
                    }
                    disabled={savingSettings}
                  />
                </div>

                {/* Registros */}
                <button
                  type="button"
                  onClick={() => setActiveTab('events')}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Registros
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>Bitácora de actividad</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {isSwitch && (
                  <>
                    {/* Indicador de red */}
                    <div className="flex items-center justify-between px-5 py-3.5">
                      <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                        Indicador de red
                      </span>
                      <Switch checked={networkLedOn} onChange={handleToggleNetworkLed} />
                    </div>

                    {/* Estado de encendido */}
                    <button
                      type="button"
                      onClick={() => setShowStartupModal(true)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                    >
                      <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                        Estado de encendido
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                        <span>{startupLabel}</span>
                        <ChevronRight className="h-4 w-4 opacity-70" />
                      </span>
                    </button>
                  </>
                )}

                {/* Intervalo de telemetría */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Intervalo de reporte (segundos)
                  </span>
                  <div className="flex items-center gap-2">
                    <TextInput
                      type="number"
                      min={5}
                      max={3600}
                      value={editHeartbeat}
                      onChange={(e) => setEditHeartbeat(Number(e.target.value))}
                      className="w-24 text-right"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={Save}
                      loading={savingSettings}
                      onClick={handleSaveSettings}
                    >
                      Aplicar
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <Panel
            title="Red Wi-Fi del dispositivo"
            subtitle="Envía nuevas credenciales 2.4 GHz por MQTT 5.0 únicamente cuando este equipo y tu PC comparten la misma red Wi-Fi local."
            actions={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={probingLan}
                onClick={() => runLocalLanProbe(device.localIp)}
              >
                Verificar red local
              </Button>
            }
          >
            <div className="max-w-xl space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 p-3 sm:grid-cols-3">
                <div>
                  <span className="block text-[11px] text-[var(--iot-ink-tertiary)]">Red Wi-Fi actual</span>
                  <span className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-[var(--iot-ink-primary)]">
                    <Wifi className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                    {currentWifiSsid || 'Sin reportar'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--iot-ink-tertiary)]">Dirección IP local</span>
                  <span className="mt-0.5 block iot-mono font-medium text-[var(--iot-ink-primary)]">
                    {lanProbe.localIp || device.localIp || 'No disponible'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--iot-ink-tertiary)]">Verificación de red</span>
                  <div className="mt-0.5">
                    {probingLan ? (
                      <Badge tone="neutral">Comprobando…</Badge>
                    ) : isSameLocalNetworkVerified ? (
                      <Badge tone="success">Misma red local</Badge>
                    ) : (
                      <Badge tone="warning">Fuera de la red local</Badge>
                    )}
                  </div>
                </div>
              </div>

              {!isOnline ? (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-warning)]/30 bg-[var(--iot-warning-soft)] p-3 text-[var(--iot-warning)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    El dispositivo está desconectado. Debe tener sesión MQTT 5.0 en línea y compartir red local con tu PC para adoptar una nueva red Wi-Fi.
                  </span>
                </div>
              ) : !isSameLocalNetworkVerified && !probingLan ? (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-warning)]/30 bg-[var(--iot-warning-soft)] p-3 text-[var(--iot-warning)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Cambio bloqueado por seguridad: tu PC no tiene alcance directo al dispositivo en{' '}
                    <strong>{currentWifiSsid || 'su red Wi-Fi actual'}</strong>. Conéctate primero a esa misma red Wi-Fi y pulsa{' '}
                    <strong>Verificar red local</strong>.
                  </span>
                </div>
              ) : null}

              <form onSubmit={handleChangeDeviceWifi} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                    Nueva red Wi-Fi (2.4 GHz SSID)
                  </label>
                  <TextInput
                    value={newWifiSsid}
                    onChange={(e) => {
                      setNewWifiSsid(e.target.value);
                      setWifiMsg('');
                      setWifiError('');
                    }}
                    placeholder="Nombre de la nueva red Wi-Fi 2.4 GHz"
                    maxLength={32}
                    disabled={!isSameLocalNetworkVerified || changingWifi}
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                    Contraseña de la nueva red Wi-Fi
                  </label>
                  <TextInput
                    type="password"
                    value={newWifiPassword}
                    onChange={(e) => {
                      setNewWifiPassword(e.target.value);
                      setWifiMsg('');
                      setWifiError('');
                    }}
                    placeholder="Dejar en blanco únicamente si la red es abierta"
                    maxLength={64}
                    autoComplete="new-password"
                    disabled={!isSameLocalNetworkVerified || changingWifi}
                  />
                </div>

                {wifiMsg && (
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-success)]/30 bg-[var(--iot-success-soft)] p-3 text-[var(--iot-success)]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{wifiMsg}</span>
                  </div>
                )}

                {wifiError && (
                  <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-3 text-[var(--iot-danger)]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{wifiError}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  icon={Send}
                  loading={changingWifi}
                  disabled={!isSameLocalNetworkVerified || !newWifiSsid.trim()}
                >
                  Enviar nueva red Wi-Fi por MQTT 5.0
                </Button>
              </form>
            </div>
          </Panel>

          <Panel
            title="Desvincular dispositivo"
            subtitle="Retira este equipo de su cuenta, borra sus credenciales y lo devuelve a modo emparejamiento de fábrica."
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs">
              <p className="text-[var(--iot-ink-secondary)] max-w-xl">
                Al desvincularlo, el dispositivo borrará sus credenciales guardadas y entrará automáticamente en modo Quick Pairing como de fábrica.
              </p>
              {!confirmUnbind ? (
                <Button
                  type="button"
                  variant="danger"
                  icon={Trash2}
                  onClick={() => setConfirmUnbind(true)}
                >
                  Desvincular equipo
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmUnbind(false)}
                    disabled={unbinding}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    icon={Trash2}
                    loading={unbinding}
                    onClick={handleUnbindDevice}
                  >
                    Confirmar desvinculación
                  </Button>
                </div>
              )}
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 6: SECURITY */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Panel title="Credenciales y Tokens del Dispositivo">
            <div className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Credencial del Dispositivo</label>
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
                  <Badge tone="success">Autenticado</Badge>
                </div>
              </div>
              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <Button variant="secondary" size="sm" icon={RotateCcw}>
                  Rotar Credencial del Dispositivo
                </Button>
              </div>
            </div>
          </Panel>

          <Panel title="Aislamiento de la Organización">
            <p className="text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              Este dispositivo está aislado dentro de tu organización. Solo los usuarios y dispositivos autorizados de tu
              organización pueden enviar o recibir sus datos; ningún tercero puede acceder a su información.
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
          currentFirmwareVersion={resolvedFirmwareVersion}
          onVersionUpdated={load}
        />
      )}

      {/* Modal: Mostrar como (Display As) */}
      {showDisplayAsModal && (
        <DisplayAsModal
          currentValue={currentDisplayOption.id}
          saving={savingSettings}
          onSave={(nextDisplay) => handlePatchSettingFlags({ displayAs: nextDisplay })}
          onClose={() => setShowDisplayAsModal(false)}
        />
      )}

      {/* Modal: Renombrar dispositivo */}
      {showNameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveSettings}
            className="w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Nombre del dispositivo
              </h3>
              <button
                type="button"
                onClick={() => setShowNameModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <TextInput
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={120}
                placeholder="Ej. Aire acondicionado Sala"
                required
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowNameModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingSettings}>
                Guardar
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Asignar ubicación */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveSettings}
            className="w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Asignar ubicación
              </h3>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {['Mi hogar', 'Sala', 'Dormitorio', 'Cocina', 'Oficina', 'Comedor', 'Exterior', 'Garaje'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditGroup(preset)}
                      className={cn(
                        'rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                        editGroup === preset
                          ? 'bg-[#3598FF] text-white'
                          : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#4A4F57] dark:text-[var(--iot-ink-secondary)] hover:bg-[#E7ECF2]'
                      )}
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <TextInput
                value={editGroup}
                onChange={(e) => setEditGroup(e.target.value)}
                maxLength={80}
                placeholder="Escribe una habitación o ubicación personalizada"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowLocationModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingSettings}>
                Guardar
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Estado de encendido (Power-on State) */}
      {showStartupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Estado de encendido
              </h3>
              <button
                type="button"
                onClick={() => setShowStartupModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              {(
                [
                  { id: 'on', label: 'Encendido', desc: 'Enciende el relé al restablecer la energía' },
                  { id: 'off', label: 'Apagado', desc: 'Mantiene el relé apagado tras un corte eléctrico' },
                  { id: 'stay', label: 'Último estado', desc: 'Restaura el estado previo al corte eléctrico' }
                ] as const
              ).map((opt) => {
                const selected = currentStartupMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={savingSettings}
                    onClick={() => handleSaveStartupMode(opt.id)}
                    className="flex w-full items-center justify-between rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 text-left transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-xs"
                  >
                    <div>
                      <span className="block text-sm font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                        {opt.label}
                      </span>
                      <span className="text-[11px] text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                        {opt.desc}
                      </span>
                    </div>
                    {selected && <Check className="h-5 w-5 text-[#3598FF]" strokeWidth={2.2} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Información básica del dispositivo (botón 𝑖) */}
      {showInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)] p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <div className="flex items-center gap-2.5">
                <DisplayAsIconBadge displayAs={currentDisplayOption.id} size="sm" />
                <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Información del dispositivo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Nombre</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">{device.name}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Mostrar como</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {currentDisplayOption.labelEs}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Ubicación</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {device.room || 'Sin asignar'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Versión actual</dt>
                <dd className="iot-mono font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {resolvedFirmwareVersion}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Número de serie</dt>
                <dd className="iot-mono font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {device.chipId}
                </dd>
              </div>
              {device.macAddress && (
                <div className="flex justify-between py-2.5">
                  <dt className="text-[#8C9198]">Dirección MAC</dt>
                  <dd className="iot-mono text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    {device.macAddress}
                  </dd>
                </div>
              )}
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Red Wi-Fi</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {currentWifiSsid || 'Sin reportar'}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">IP en red local</dt>
                <dd className="iot-mono text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {lanProbe.localIp || device.localIp || 'No disponible'}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex justify-end">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowInfoModal(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeviceDetailPage;
