import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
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
  Plus,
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
  tempUnit?: 'C' | 'F' | string | null;
  fwName?: string | null;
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

const SHORT_MONTHS_ES = [
  'Ene.',
  'Feb.',
  'Mar.',
  'Abr.',
  'May.',
  'Jun.',
  'Jul.',
  'Ago.',
  'Sept.',
  'Oct.',
  'Nov.',
  'Dic.'
];

function sanitizeManufacturerLabel(raw?: string | null): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Vesis';
  const lower = clean.toLowerCase();
  if (
    lower.startsWith('son') ||
    lower.startsWith('ewe') ||
    lower.startsWith('cool') ||
    lower.startsWith('ite') ||
    lower.startsWith('ckn') ||
    lower === 'unknown' ||
    lower === 'generic' ||
    lower === 'default'
  ) {
    return 'Vesis';
  }
  return clean;
}

function formatMacColonSeparated(rawMac?: string | null, fallbackChipId?: string | null): string {
  const source = (rawMac || '').trim() || (fallbackChipId || '').trim();
  if (!source) return '—';
  if (source.includes(':')) return source.toUpperCase();
  const hex = source.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  if (hex.length === 12) {
    return (hex.match(/.{1,2}/g) || [hex]).join(':');
  }
  return source.toUpperCase();
}

function extractEventSwitchAction(evt: EventItem): 'ON' | 'OFF' | null {
  const combined = `${evt.title} ${evt.message} ${evt.dataJson || ''}`.toUpperCase();
  if (
    combined.includes('"STATE":"ON"') ||
    combined.includes('"SWITCH":"ON"') ||
    combined.includes('STATE=ON') ||
    combined.includes('ENCENDIDO') ||
    /\bON\b/.test(combined)
  ) {
    return 'ON';
  }
  if (
    combined.includes('"STATE":"OFF"') ||
    combined.includes('"SWITCH":"OFF"') ||
    combined.includes('STATE=OFF') ||
    combined.includes('APAGADO') ||
    /\bOFF\b/.test(combined)
  ) {
    return 'OFF';
  }
  return null;
}

function sanitizeEventSourceLabel(evt: EventItem): string {
  const combined = `${evt.eventType} ${evt.title} ${evt.message}`.toLowerCase();
  if (combined.includes('physical') || combined.includes('button') || combined.includes('pulsador')) {
    return 'Pulsador físico del equipo';
  }
  if (combined.includes('timer') || combined.includes('schedule') || combined.includes('cron')) {
    return 'Temporizador programado';
  }
  if (combined.includes('lan') || combined.includes('zeroconf')) {
    return 'Control en red local (LAN)';
  }
  if (combined.includes('command') || combined.includes('set_power') || combined.includes('app')) {
    return 'Accionado desde la aplicación';
  }
  return evt.message || evt.title || 'Registro de actividad';
}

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

  // Agrupación por día estilo línea de tiempo (27/Oct.)
  const groupedByDate = React.useMemo(() => {
    const groups: Array<{
      dateKey: string;
      dayNum: string;
      monthLabel: string;
      items: Array<{ evt: EventItem; isGlobalNewest: boolean; timeStr: string }>;
    }> = [];
    const indexByKey = new Map<string, number>();

    events.forEach((evt, idx) => {
      const dt = new Date(evt.timestampUtc);
      const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
      const dayNum = String(safeDt.getDate()).padStart(2, '0');
      const monthLabel = SHORT_MONTHS_ES[safeDt.getMonth()] || '';
      const dateKey = `${safeDt.getFullYear()}-${safeDt.getMonth()}-${dayNum}`;
      const timeStr = [
        String(safeDt.getHours()).padStart(2, '0'),
        String(safeDt.getMinutes()).padStart(2, '0'),
        String(safeDt.getSeconds()).padStart(2, '0')
      ].join(':');

      const existingIdx = indexByKey.get(dateKey);
      if (existingIdx === undefined) {
        indexByKey.set(dateKey, groups.length);
        groups.push({
          dateKey,
          dayNum,
          monthLabel,
          items: [{ evt, isGlobalNewest: idx === 0, timeStr }]
        });
      } else {
        groups[existingIdx].items.push({ evt, isGlobalNewest: idx === 0, timeStr });
      }
    });
    return groups;
  }, [events]);

  return (
    <Panel
      title="Registros"
      subtitle="Bitácora cronológica de encendidos, comandos enviados y actividad del dispositivo."
      actions={
        <>
          <Badge tone="neutral">{events.length} registro(s)</Badge>
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={fetchEvents} disabled={loading}>
            {loading ? 'Cargando...' : 'Actualizar'}
          </Button>
        </>
      }
    >
      {events.length === 0 ? (
        <EmptyState
          icon={Activity}
          title={loading ? 'Consultando registros...' : 'Sin registros recientes'}
          description="El historial cronológico de actividad de este dispositivo aparecerá aquí."
        />
      ) : (
        <div className="space-y-6 px-2 py-1">
          {groupedByDate.map((group) => (
            <div key={group.dateKey}>
              {/* Encabezado de fecha estilo 27/Oct. */}
              <div className="mb-3 flex items-baseline gap-0.5 text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                <span className="text-[22px] font-medium tracking-tight iot-tabnum">{group.dayNum}</span>
                <span className="text-[13px] font-normal text-[#5A6068] dark:text-[var(--iot-ink-secondary)]">
                  /{group.monthLabel}
                </span>
              </div>

              <div className="space-y-0 pl-2">
                {group.items.map(({ evt, isGlobalNewest, timeStr }, itemIdx) => {
                  const switchAction = extractEventSwitchAction(evt);
                  const sourceDesc = sanitizeEventSourceLabel(evt);
                  const isLastInGroup = itemIdx === group.items.length - 1;

                  return (
                    <div key={evt.id} className="relative flex items-start gap-3.5 pb-4">
                      {/* Línea vertical conectora */}
                      {!isLastInGroup && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[7px] top-[18px] bottom-0 w-[1.5px] bg-[#E6E8EC] dark:bg-[var(--iot-surface-border)]"
                        />
                      )}

                      {/* Punto diana (azul cielo en el más reciente, gris en los anteriores) */}
                      <span
                        className={cn(
                          'relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                          isGlobalNewest ? 'bg-[#3598FF]/20' : 'bg-[#D5D8DE]/45 dark:bg-white/10'
                        )}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full',
                            isGlobalNewest ? 'bg-[#3598FF]' : 'bg-[#B8BDC6] dark:bg-white/40'
                          )}
                        />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="iot-tabnum text-[13px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                            {timeStr}
                          </span>
                          <span className="truncate text-[13px] text-[#9AA0A6] dark:text-[var(--iot-ink-tertiary)]">
                            {sourceDesc}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          {switchAction ? (
                            <span className="text-[14px] font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                              {switchAction}
                            </span>
                          ) : (
                            <span className="text-[13px] font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                              {evt.title}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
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
  const [showSmartSceneModal, setShowSmartSceneModal] = useState(false);
  const [smartSceneTab, setSmartSceneTab] = useState<'scenes' | 'log'>('scenes');
  const [smartScenes, setSmartScenes] = useState<
    Array<{ id: string; name: string; trigger: string; turnOn: boolean; enabled: boolean }>
  >([]);
  const [smartSceneLogs, setSmartSceneLogs] = useState<
    Array<{ id: string; title: string; detail: string; timeStr: string }>
  >([]);
  const [showCreateSceneForm, setShowCreateSceneForm] = useState(false);
  const [smartSceneStep, setSmartSceneStep] = useState<'list' | 'add' | 'trigger' | 'action'>('list');
  const [newSceneTriggerLabel, setNewSceneTriggerLabel] = useState<string | null>(null);
  const [newSceneActionConfigured, setNewSceneActionConfigured] = useState(false);
  const [newSceneTurnOn, setNewSceneTurnOn] = useState(true);
  const [showPulseSettingsModal, setShowPulseSettingsModal] = useState(false);
  const [pulseEnabledModalDraft, setPulseEnabledModalDraft] = useState(false);
  const [pulseSecModalDraft, setPulseSecModalDraft] = useState('0.5');
  const [showInchingScenariosInfo, setShowInchingScenariosInfo] = useState(false);
  const [showTempUnitModal, setShowTempUnitModal] = useState(false);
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
    tempUnit?: 'C' | 'F';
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
              offlineAlertEnabled: updated.offlineAlertEnabled ?? patch.offlineAlertEnabled ?? prev.offlineAlertEnabled,
              tempUnit: updated.tempUnit ?? patch.tempUnit ?? prev.tempUnit
            }
          : prev
      );
      patchDevice(device.id, {
        room: updated.room ?? patch.room,
        displayAs: updated.displayAs ?? patch.displayAs,
        lanControlEnabled: updated.lanControlEnabled ?? patch.lanControlEnabled,
        pushNoticeEnabled: updated.pushNoticeEnabled ?? patch.pushNoticeEnabled,
        offlineAlertEnabled: updated.offlineAlertEnabled ?? patch.offlineAlertEnabled,
        tempUnit: updated.tempUnit ?? patch.tempUnit
      });
      if (patch.room !== undefined) {
        setEditGroup(patch.room);
      }
      setShowDisplayAsModal(false);
      setShowLocationModal(false);
      setShowTempUnitModal(false);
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

  const resolvedTempUnit: 'C' | 'F' =
    String(device.tempUnit ?? device.deviceSettings?.temp_unit ?? 'C').toUpperCase() === 'F'
      ? 'F'
      : 'C';

  const sanitizedManufacturer = sanitizeManufacturerLabel(device.manufacturer);
  const formattedMacAddress = formatMacColonSeparated(device.macAddress, device.chipId);
  const resolvedFwName =
    (device.fwName || device.deviceSettings?.fw_name || '').trim() ||
    `${(device.model || 'ESP32').toUpperCase()}-MQTT5`;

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

                {/* Escena inteligente (Smart Scene) */}
                <button
                  type="button"
                  onClick={() => {
                    setSmartSceneTab('scenes');
                    setShowCreateSceneForm(false);
                    setSmartSceneStep('list');
                    setNewSceneTriggerLabel(null);
                    setNewSceneActionConfigured(false);
                    setShowSmartSceneModal(true);
                  }}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Escena inteligente
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {smartScenes.length > 0 && <span>{smartScenes.length}</span>}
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

                    {/* Ajustes de pulso (Inching Settings) */}
                    <button
                      type="button"
                      onClick={() => {
                        setPulseEnabledModalDraft(currentPulseConfig.enabled);
                        setPulseSecModalDraft((currentPulseConfig.widthMs / 1000).toFixed(1));
                        setShowInchingScenariosInfo(false);
                        setShowPulseSettingsModal(true);
                      }}
                      className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                    >
                      <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                        Ajustes de pulso
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                        <span>
                          {currentPulseConfig.enabled
                            ? `${(currentPulseConfig.widthMs / 1000).toFixed(1)}s`
                            : 'Inactivo'}
                        </span>
                        <ChevronRight className="h-4 w-4 opacity-70" />
                      </span>
                    </button>
                  </>
                )}

                {/* Unidades de temperatura (Temp. Units) */}
                <button
                  type="button"
                  onClick={() => setShowTempUnitModal(true)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                >
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Unidades de temperatura
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>°{resolvedTempUnit}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {/* Cambiar red Wi-Fi (WiFi Settings) */}
                <div className="flex items-center justify-between px-5 py-4">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Ajustes de Wi-Fi
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <Wifi className="h-3.5 w-3.5 text-[#3598FF]" />
                    <span>{currentWifiSsid || 'Sin reportar'}</span>
                  </span>
                </div>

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

            {/* Sección 4: Información del dispositivo (5 filas de solo lectura) */}
            <div>
              <h4 className="mb-2 px-1 text-xs font-medium text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]">
                Información del dispositivo
              </h4>
              <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] overflow-hidden rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Fabricante
                  </span>
                  <span className="text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {sanitizedManufacturer}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Modelo del dispositivo
                  </span>
                  <span className="text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {device.model}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    ID del dispositivo
                  </span>
                  <span className="iot-mono text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {device.chipId}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Dirección MAC
                  </span>
                  <span className="iot-mono text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {formattedMacAddress}
                  </span>
                </div>
                <div className="flex items-center justify-between px-5 py-3.5">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Nombre de firmware
                  </span>
                  <span className="iot-mono text-[13px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    {resolvedFwName}
                  </span>
                </div>
              </div>
            </div>

            {/* Tarjeta inferior de ancho completo con texto rojo centrado: Eliminar / Desvincular dispositivo */}
            <div className="pt-1">
              {!confirmUnbind ? (
                <button
                  type="button"
                  onClick={() => setConfirmUnbind(true)}
                  className="flex w-full items-center justify-center rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] px-5 py-4 text-[14.5px] font-medium text-[#E53935] shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#FFF5F5] dark:hover:bg-red-500/10"
                >
                  Desvincular equipo
                </button>
              ) : (
                <div className="flex flex-col items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:flex-row">
                  <span className="text-xs text-[#5A6068] dark:text-[var(--iot-ink-secondary)]">
                    ¿Confirmar desvinculación? El dispositivo borrará sus credenciales y volverá a modo emparejamiento de fábrica.
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmUnbind(false)}
                      disabled={unbinding}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      loading={unbinding}
                      onClick={handleUnbindDevice}
                    >
                      Confirmar desvinculación
                    </Button>
                  </div>
                </div>
              )}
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

      {/* Modal: Asignar ubicación (Assign Location) */}
      {showLocationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowLocationModal(false)}
        >
          <form
            onSubmit={handleSaveSettings}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] dark:border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[#111318] shadow-2xl"
          >
            {/* Header Bar */}
            <div className="flex items-center justify-between bg-white dark:bg-[#1A1D24] px-4 py-3.5 border-b border-[#ECEEF2] dark:border-[var(--iot-surface-border)]">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#111827] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                aria-label="Cerrar"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h3 className="text-[17px] font-semibold text-[#111827] dark:text-[var(--iot-ink-primary)]">
                Asignar ubicación
              </h3>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-2 py-1 text-[15px] font-semibold text-[#111827] dark:text-[var(--iot-ink-primary)] hover:opacity-75 disabled:opacity-40"
              >
                {savingSettings ? 'Guardando...' : 'Guardar'}
              </button>
            </div>

            <div className="pt-3 pb-6 space-y-2.5">
              {/* Top Home Selector Row ("Mi hogar >") */}
              <button
                type="button"
                onClick={() => setEditGroup('Mi hogar')}
                className="flex w-full items-center justify-between bg-white dark:bg-[#1A1D24] px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
              >
                <span className="text-[15px] font-normal text-[#1F2937] dark:text-[var(--iot-ink-primary)]">
                  Mi hogar
                </span>
                <ChevronRight className="h-4 w-4 text-[#C0C4CC]" />
              </button>

              {/* Grouped Room List ("Sala", "Dormitorio", "Otro", ...) */}
              <div className="divide-y divide-[#F1F3F5] dark:divide-[var(--iot-surface-border)] bg-white dark:bg-[#1A1D24]">
                {['Sala', 'Dormitorio', 'Otro', 'Cocina', 'Oficina', 'Exterior'].map((roomName) => {
                  const isSelected = editGroup.trim().toLowerCase() === roomName.toLowerCase();
                  return (
                    <button
                      key={roomName}
                      type="button"
                      onClick={() => setEditGroup(roomName)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                    >
                      <span className="text-[15px] font-normal text-[#1F2937] dark:text-[var(--iot-ink-primary)]">
                        {roomName}
                      </span>
                      {isSelected && <Check className="h-4 w-4 text-[#3598FF]" />}
                    </button>
                  );
                })}
              </div>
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
                <dt className="text-[#8C9198]">Fabricante</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {sanitizedManufacturer}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Modelo del dispositivo</dt>
                <dd className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">{device.model}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">ID del dispositivo</dt>
                <dd className="iot-mono font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {device.chipId}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Dirección MAC</dt>
                <dd className="iot-mono text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {formattedMacAddress}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#8C9198]">Nombre de firmware</dt>
                <dd className="iot-mono text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  {resolvedFwName}
                </dd>
              </div>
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

      {/* Modal: Escena inteligente (Smart Scene - Screenshot 2 / 4 / 5) */}
      {showSmartSceneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          {smartSceneStep === 'trigger' ? (
            /* Vista: Set Trigger (Configurar disparador - Screenshot 5) */
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
              <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
                <button
                  type="button"
                  onClick={() => setSmartSceneStep('add')}
                  className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h3 className="text-[16px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Configurar disparador
                </h3>
                <span className="w-7" />
              </div>

              <div className="p-4 space-y-3 min-h-[360px]">
                {[
                  {
                    id: 'tap',
                    label: 'Tocar para ejecutar',
                    badgeBg: '#EDE9FE',
                    iconColor: '#8B5CF6',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 11V5a2 2 0 114 0v6m-4 0a2 2 0 10-4 0v4m4-4h4a2 2 0 012 2v3a5 5 0 01-5 5h-2a5 5 0 01-5-5v-2" />
                      </svg>
                    )
                  },
                  {
                    id: 'time',
                    label: 'Hora del día',
                    badgeBg: '#DBEAFE',
                    iconColor: '#2563EB',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="13" r="7" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v3l2 1.5M5 4L3 6m16-2l2 2" />
                      </svg>
                    )
                  },
                  {
                    id: 'sun',
                    label: 'Amanecer/Atardecer',
                    badgeBg: '#FEF3C7',
                    iconColor: '#F59E0B',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v3m-6.36 1.64l2.12 2.12M18.36 7.64l-2.12 2.12M4 15h16M7 15a5 5 0 0110 0M6 19h12" />
                      </svg>
                    )
                  },
                  {
                    id: 'device',
                    label: 'Dispositivo inteligente',
                    badgeBg: '#D1FAE5',
                    iconColor: '#10B981',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="6" y="4" width="12" height="16" rx="2.5" />
                        <circle cx="12" cy="15" r="1.5" />
                        <path strokeLinecap="round" d="M9.5 8.5a3.5 3.5 0 015 0" />
                      </svg>
                    )
                  }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setNewSceneTriggerLabel(opt.label);
                      setSmartSceneStep('add');
                    }}
                    className="flex w-full items-center justify-between rounded-[14px] bg-white dark:bg-[var(--iot-surface-1)] px-4 py-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-black/[0.015]"
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-full"
                        style={{ backgroundColor: opt.badgeBg, color: opt.iconColor }}
                      >
                        {opt.icon}
                      </span>
                      <span className="text-[15px] font-normal text-[#1F2329] dark:text-[var(--iot-ink-primary)]">
                        {opt.label}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#B8BEC6]" />
                  </button>
                ))}
              </div>
            </div>
          ) : smartSceneStep === 'action' ? (
            /* Vista: Action (Acción de escena - Screenshot 2) */
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
              <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
                <button
                  type="button"
                  onClick={() => setSmartSceneStep('add')}
                  className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h3 className="text-[16px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Acción
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setNewSceneActionConfigured(true);
                    setSmartSceneStep('add');
                  }}
                  className="text-[15px] font-medium text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF]"
                >
                  Guardar
                </button>
              </div>
              <div className="mt-2.5 bg-white dark:bg-[var(--iot-surface-1)] px-5 pt-4 pb-6">
                <div className="text-[15px] font-normal text-[#333333] dark:text-[var(--iot-ink-primary)]">
                  Interruptor
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3.5">
                  {([true, false] as const).map((turnOnOpt) => {
                    const selected = newSceneTurnOn === turnOnOpt;
                    return (
                      <button
                        key={turnOnOpt ? 'ON' : 'OFF'}
                        type="button"
                        onClick={() => setNewSceneTurnOn(turnOnOpt)}
                        className="flex h-[74px] items-center justify-center gap-2 rounded-[10px] bg-[#F8F9FB] dark:bg-[var(--iot-surface-2)] transition-colors hover:bg-[#F0F3F8]"
                      >
                        {selected && (
                          <span className="flex h-[21px] w-[21px] items-center justify-center rounded-full bg-[#3598FF] text-white">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                          </span>
                        )}
                        <span
                          className={cn(
                            'text-[15px]',
                            selected
                              ? 'font-medium text-[#3598FF]'
                              : 'font-normal text-[#333333] dark:text-[var(--iot-ink-primary)]'
                          )}
                        >
                          {turnOnOpt ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="h-44" />
            </div>
          ) : smartSceneStep === 'add' ? (
            /* Vista: Add (Añadir escena - If / Then - Screenshot 4) */
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
              <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
                <button
                  type="button"
                  onClick={() => setSmartSceneStep('list')}
                  className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <h3 className="text-[16px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Añadir
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const resolvedTrigger = newSceneTriggerLabel || 'Tocar para ejecutar';
                    const sceneTitle = `${resolvedTrigger} → ${device.name} ${newSceneTurnOn ? 'ON' : 'OFF'}`;
                    const now = new Date();
                    const tStr = now.toTimeString().slice(0, 8);
                    setSmartScenes((prev) => [
                      {
                        id: `sc-${Date.now()}`,
                        name: sceneTitle,
                        trigger: resolvedTrigger,
                        turnOn: newSceneTurnOn,
                        enabled: true
                      },
                      ...prev
                    ]);
                    setSmartSceneLogs((prev) => [
                      {
                        id: `log-${Date.now()}`,
                        title: sceneTitle,
                        detail: `${device.name} -> ${newSceneTurnOn ? 'ON' : 'OFF'}`,
                        timeStr: tStr
                      },
                      ...prev
                    ]);
                    setSmartSceneStep('list');
                  }}
                  className="text-[15px] font-medium text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF]"
                >
                  Guardar
                </button>
              </div>

              <div className="p-5 space-y-7 min-h-[360px]">
                {/* Sección If (Si esto activa) */}
                <div>
                  <div className="mb-3 flex items-baseline gap-1.5">
                    <span className="text-[22px] font-bold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                      Si
                    </span>
                    <span className="text-[13px] text-[#8C9198]">esto activa</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSmartSceneStep('trigger')}
                    className="flex h-[76px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[#DCEAFE] text-[#4285F4] transition-colors hover:bg-[#D0E3FD]"
                  >
                    <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#4285F4] text-white">
                      <Plus className="h-4 w-4" strokeWidth={2.6} />
                    </span>
                    <span className="text-[16px] font-medium text-[#4285F4]">
                      {newSceneTriggerLabel ?? 'Añadir'}
                    </span>
                  </button>
                </div>

                {/* Sección Then (Entonces esas acciones) */}
                <div>
                  <div className="mb-3 flex items-baseline gap-1.5">
                    <span className="text-[22px] font-bold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                      Entonces
                    </span>
                    <span className="text-[13px] text-[#8C9198]">esas acciones</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSmartSceneStep('action')}
                    className="flex h-[76px] w-full items-center justify-center gap-2.5 rounded-[12px] bg-[#DCEAFE] text-[#4285F4] transition-colors hover:bg-[#D0E3FD]"
                  >
                    <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#4285F4] text-white">
                      <Plus className="h-4 w-4" strokeWidth={2.6} />
                    </span>
                    <span className="text-[16px] font-medium text-[#4285F4]">
                      {newSceneActionConfigured
                        ? `${device.name}: ${newSceneTurnOn ? 'ON' : 'OFF'}`
                        : 'Añadir'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)] shadow-2xl">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
                <button
                  type="button"
                  onClick={() => setShowSmartSceneModal(false)}
                  className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <h3 className="text-[15px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Escena inteligente
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setNewSceneTriggerLabel(null);
                    setNewSceneActionConfigured(false);
                    setNewSceneTurnOn(true);
                    setSmartSceneStep('add');
                  }}
                  className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                  title="Crear escena"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {/* Pestañas Scenes / Log con barra corta azul #3598FF */}
              <div className="flex items-center gap-6 px-6 pt-3 pb-1">
                <button
                  type="button"
                  onClick={() => setSmartSceneTab('scenes')}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={cn(
                      'text-[15px] transition-colors',
                      smartSceneTab === 'scenes'
                        ? 'font-bold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]'
                        : 'font-normal text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]'
                    )}
                  >
                    Escenas
                  </span>
                  <span
                    className={cn(
                      'h-[3px] w-4 rounded-full transition-colors',
                      smartSceneTab === 'scenes' ? 'bg-[#3598FF]' : 'bg-transparent'
                    )}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSmartSceneTab('log')}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={cn(
                      'text-[15px] transition-colors',
                      smartSceneTab === 'log'
                        ? 'font-bold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]'
                        : 'font-normal text-[#8C9198] dark:text-[var(--iot-ink-tertiary)]'
                    )}
                  >
                    Registro
                  </span>
                  <span
                    className={cn(
                      'h-[3px] w-4 rounded-full transition-colors',
                      smartSceneTab === 'log' ? 'bg-[#3598FF]' : 'bg-transparent'
                    )}
                  />
                </button>
              </div>

              {showCreateSceneForm && null}

              <div className="min-h-[300px] p-6 flex flex-col justify-center">
                {smartSceneTab === 'scenes' ? (
                  smartScenes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-center py-6">
                      {/* Ilustración vectorial portapapeles + personaje estilo Screenshot 2 */}
                      <svg viewBox="0 0 220 155" className="h-36 w-52">
                        <ellipse cx="112" cy="138" rx="68" ry="8" fill="#EEF4FF" />
                        <path
                          d="M58 42c0-5 4-9 9-9h14c3 0 6 2 7 5h6c4 0 7 3 7 7v2H58v-5z"
                          fill="#DCE9FF"
                        />
                        <rect x="92" y="34" width="48" height="82" rx="8" fill="#8AB8FF" />
                        <rect x="98" y="42" width="36" height="66" rx="5" fill="#FFFFFF" />
                        <circle cx="116" cy="36" r="3" fill="#4B8DFF" />
                        <line x1="104" y1="53" x2="128" y2="53" stroke="#B6D3FF" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="104" y1="62" x2="124" y2="62" stroke="#B6D3FF" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="104" y1="71" x2="126" y2="71" stroke="#B6D3FF" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="104" y1="80" x2="120" y2="80" stroke="#B6D3FF" strokeWidth="2.5" strokeLinecap="round" />
                        <circle cx="79" cy="70" r="7" fill="#22252A" />
                        <rect x="73" y="80" width="12" height="22" rx="4" fill="#FFC83D" />
                        <rect x="74" y="101" width="4.5" height="25" rx="2" fill="#4B82E8" />
                        <rect x="80" y="101" width="4.5" height="25" rx="2" fill="#4B82E8" />
                      </svg>
                      <p className="mt-3 text-[13px] text-[#9AA0A6] dark:text-[var(--iot-ink-tertiary)]">
                        No hay escenas. Pulsa &ldquo;+&rdquo; para crear una.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {smartScenes.map((sc) => (
                        <div
                          key={sc.id}
                          className="flex items-center justify-between rounded-xl border border-[#EEEEEE] dark:border-[var(--iot-surface-border)] bg-[#F9FAFC] dark:bg-[var(--iot-surface-2)] px-4 py-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                              {sc.name}
                            </div>
                            <div className="text-[11px] text-[#8C9198]">
                              {sc.trigger} • {sc.turnOn ? 'ON' : 'OFF'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                handleTurnAllSwitch(sc.turnOn);
                                setSmartSceneLogs((prev) => [
                                  {
                                    id: `log-${Date.now()}`,
                                    title: sc.name,
                                    detail: `${device.name}: ${sc.turnOn ? 'ON' : 'OFF'} (Ejecutada)`,
                                    timeStr: new Date().toTimeString().slice(0, 8)
                                  },
                                  ...prev
                                ]);
                              }}
                            >
                              Ejecutar
                            </Button>
                            <Switch
                              checked={sc.enabled}
                              onChange={() =>
                                setSmartScenes((prev) =>
                                  prev.map((item) =>
                                    item.id === sc.id ? { ...item, enabled: !item.enabled } : item
                                  )
                                )
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : smartSceneLogs.length === 0 ? (
                  <div className="py-12 text-center text-[13px] text-[#9AA0A6]">
                    Sin registros de ejecución de escenas.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {smartSceneLogs.map((lg) => (
                      <div
                        key={lg.id}
                        className="flex items-center justify-between rounded-xl border border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-4 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                            {lg.title}
                          </div>
                          <div className="text-[11px] text-[#8C9198]">{lg.detail}</div>
                        </div>
                        <span className="iot-mono text-[11px] text-[#8C9198]">{lg.timeStr}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Ajustes de pulso desde Settings (Inching Settings - Screenshot 4) */}
      {showPulseSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
            <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <button
                type="button"
                onClick={() => setShowPulseSettingsModal(false)}
                className="rounded-lg p-1 text-[#22252A] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h3 className="text-[15px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Ajustes de pulso
              </h3>
              <button
                type="button"
                disabled={savingSettings}
                onClick={async () => {
                  const parsed = Number(pulseSecModalDraft);
                  const widthMs = Number.isFinite(parsed)
                    ? Math.min(3600000, Math.max(500, Math.round(parsed * 1000)))
                    : 500;
                  setSavingSettings(true);
                  try {
                    await handleSavePulseSetting({
                      enabled: pulseEnabledModalDraft,
                      widthMs
                    });
                    setShowPulseSettingsModal(false);
                    setSettingsMsg('Ajustes de pulso guardados.');
                  } catch (err: unknown) {
                    setSettingsError(
                      sanitizeUserFacingError(err, 'No se pudieron guardar los ajustes de pulso.')
                    );
                  } finally {
                    setSavingSettings(false);
                  }
                }}
                className="text-[14px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF]"
              >
                Guardar
              </button>
            </div>

            <div className="mt-2.5 divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)]">
              <div className="flex items-center justify-between px-5 py-4">
                <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                  Ajustes de pulso
                </span>
                <Switch
                  checked={pulseEnabledModalDraft}
                  onChange={() => setPulseEnabledModalDraft((v) => !v)}
                />
              </div>
              <div className="px-5 py-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-normal text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Pulso
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13px] text-[#8C9198]">
                    <span>{Number(pulseSecModalDraft || 0.5).toFixed(1)}s</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['0.5', '1.0', '1.5', '2.0', '5.0', '10.0', '30.0', '60.0'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPulseSecModalDraft(preset)}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                        Number(pulseSecModalDraft).toFixed(1) === preset
                          ? 'bg-[#3598FF] text-white'
                          : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#5A6068] dark:text-[var(--iot-ink-secondary)]'
                      )}
                    >
                      {preset}s
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 px-5 pt-3 text-[12px] leading-relaxed text-[#8C9198]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Cuando el modo de pulso está activado, el dispositivo se apagará automáticamente después del tiempo configurado tras cada encendido.
              </span>
            </div>

            <div className="px-5 pb-5 pt-6 text-center">
              <button
                type="button"
                onClick={() => setShowInchingScenariosInfo((v) => !v)}
                className="text-[12.5px] font-medium text-[#3598FF] hover:underline"
              >
                ¿En qué escenarios se utiliza el modo de pulso?
              </button>
              {showInchingScenariosInfo && (
                <div className="mt-3 rounded-xl bg-white dark:bg-[var(--iot-surface-1)] p-3.5 text-left text-[12px] text-[#4A4F57] dark:text-[var(--iot-ink-secondary)] space-y-1.5 shadow-xs">
                  <p>• <strong>Portones y puertas de garaje</strong>: envía un pulso breve (0.5s – 1.0s) como pulsador momentáneo.</p>
                  <p>• <strong>Cerraduras eléctricas y controles de acceso</strong>: libera el pestillo durante unos segundos y vuelve a bloquear automáticamente.</p>
                  <p>• <strong>Temporización de ahorro energético</strong>: apaga luces de pasillo, bombas o extractores tras un tiempo fijo.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Unidades de temperatura (Temp. Units - °C / °F) */}
      {showTempUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
            <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Unidades de temperatura
              </h3>
              <button
                type="button"
                onClick={() => setShowTempUnitModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              {(
                [
                  { id: 'C', label: '°C (Celsius)' },
                  { id: 'F', label: '°F (Fahrenheit)' }
                ] as const
              ).map((u) => {
                const selected = resolvedTempUnit === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={savingSettings}
                    onClick={() => handlePatchSettingFlags({ tempUnit: u.id })}
                    className="flex w-full items-center justify-between rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 text-left transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
                  >
                    <span className="text-sm font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                      {u.label}
                    </span>
                    {selected && <Check className="h-5 w-5 text-[#3598FF]" strokeWidth={2.2} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeviceDetailPage;
