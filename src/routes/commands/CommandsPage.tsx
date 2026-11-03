import React, { useState, useEffect, useRef } from 'react';
import {
  Terminal,
  Send,
  AlertCircle,
  CheckCircle2,
  Clock,
  RotateCcw,
  Power,
  Navigation,
  Timer,
  Sliders,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useAuthStore } from '../../shared/store/authStore';
import { signalRService } from '../../services/signalr';
import {
  Badge,
  Button,
  EmptyState,
  LiveDot,
  PageHeader,
  Panel,
  SelectInput,
  TextArea,
  TextInput,
  cn
} from '../../shared/ui';

export type CommandLifecycleStatus = 'Pending' | 'Sent' | 'Delivered' | 'Confirmed' | 'Rejected' | 'Expired' | 'Failed' | 'TimedOut';

interface CommandLogEntry {
  id: string;
  clientRequestId: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  commandName: string;
  payload: string;
  status: CommandLifecycleStatus;
  response?: string;
  code?: string;
  latencyMs?: number;
  requestedBy: string;
  ackCountdown?: number;
  deliveredAt?: string;
  confirmedAt?: string;
}

interface CommandPreset {
  id: string;
  name: string;
  commandName: string;
  description: string;
  icon: React.ElementType;
  defaultPayload: string;
  requiredCapability?: string;
  riskLevel: 'low' | 'medium' | 'high';
}

const PRESETS: CommandPreset[] = [
  {
    id: 'set_power_on',
    name: 'Encender Relé',
    commandName: 'SET_POWER',
    description: 'Cierra el circuito y conmuta el relé de potencia a estado ON.',
    icon: Power,
    defaultPayload: JSON.stringify({ state: 'ON', channel: 1 }, null, 2),
    requiredCapability: 'relay',
    riskLevel: 'low'
  },
  {
    id: 'set_power_off',
    name: 'Apagar Relé',
    commandName: 'SET_POWER',
    description: 'Abre el circuito y apaga la salida de potencia (OFF).',
    icon: Power,
    defaultPayload: JSON.stringify({ state: 'OFF', channel: 1 }, null, 2),
    requiredCapability: 'relay',
    riskLevel: 'low'
  },
  {
    id: 'reboot_graceful',
    name: 'Reinicio Seguro',
    commandName: 'REBOOT',
    description: 'Guarda parámetros en EEPROM/Flash y realiza un reinicio ordenado.',
    icon: RotateCcw,
    defaultPayload: JSON.stringify({ mode: 'graceful', delaySeconds: 2 }, null, 2),
    riskLevel: 'medium'
  },
  {
    id: 'loc_request',
    name: 'Ping de Ubicación',
    commandName: 'LOC_REQUEST',
    description: 'Fuerza fijación satelital instantánea y reporte inmediato de posición.',
    icon: Navigation,
    defaultPayload: JSON.stringify({ priority: 'high', accuracy: 'gps' }, null, 2),
    requiredCapability: 'gps',
    riskLevel: 'low'
  },
  {
    id: 'set_interval',
    name: 'Frecuencia de Reporte',
    commandName: 'SET_INTERVAL',
    description: 'Ajusta el temporizador de telemetría regular (en segundos).',
    icon: Timer,
    defaultPayload: JSON.stringify({ reportingIntervalSeconds: 30 }, null, 2),
    riskLevel: 'low'
  },
  {
    id: 'custom_json',
    name: 'Comando Personalizado',
    commandName: 'CUSTOM_EXEC',
    description: 'Despacho libre de payload JSON estructurado al firmware del dispositivo.',
    icon: Sliders,
    defaultPayload: '{\n  "action": "QUERY_STATUS"\n}',
    riskLevel: 'high'
  }
];

export const CommandsPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { user } = useAuthStore();

  const [selectedPreset, setSelectedPreset] = useState<string>('set_power_on');
  const [commandName, setCommandName] = useState<string>('SET_POWER');
  const [payloadRaw, setPayloadRaw] = useState<string>(
    JSON.stringify({ state: 'ON', channel: 1 }, null, 2)
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>('');
  const [log, setLog] = useState<CommandLogEntry[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Confirmed' | 'Pending' | 'Failed'>('ALL');
  const [selectedEntryDetails, setSelectedEntryDetails] = useState<CommandLogEntry | null>(null);

  // Active command execution progress tracker
  const [activeTrackingId, setActiveTrackingId] = useState<string | null>(null);
  const [activeCountdown, setActiveCountdown] = useState<number>(10);

  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const device = devices.find((d) => d.id === selectedDeviceId) ?? devices[0];

  // Select Preset Handler
  const handleSelectPreset = (preset: CommandPreset) => {
    setSelectedPreset(preset.id);
    setCommandName(preset.commandName);
    setPayloadRaw(preset.defaultPayload);
    setError('');
  };

  // Clean timer and listen to real hardware CommandStatusUpdated events via SignalR
  useEffect(() => {
    const unsubscribe = signalRService.onCommandStatusUpdated((data) => {
      const statusMap: Record<string, CommandLifecycleStatus> = {
        Pending: 'Pending',
        Sent: 'Delivered',
        Delivered: 'Delivered',
        Confirmed: 'Confirmed',
        Failed: 'Failed',
        TimedOut: 'TimedOut',
        Rejected: 'Rejected'
      };

      const mappedStatus: CommandLifecycleStatus = statusMap[data.status] || (data.status as CommandLifecycleStatus);

      setLog((prev) =>
        prev.map((item) => {
          if (item.id === data.commandId || (item.clientRequestId && item.id.includes(data.commandId))) {
            return {
              ...item,
              status: mappedStatus,
              response: data.resultJson || `Estado actualizado a ${data.status} por el dispositivo`,
              deliveredAt: data.deliveredAt || item.deliveredAt,
              confirmedAt: data.confirmedAt || (mappedStatus === 'Confirmed' ? new Date().toISOString() : item.confirmedAt)
            };
          }
          return item;
        })
      );

      if (data.status === 'Confirmed' || data.status === 'Failed' || data.status === 'TimedOut' || data.status === 'Rejected') {
        if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
        setActiveTrackingId(null);
      }
    });

    return () => {
      unsubscribe();
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, []);

  // Check if capability is satisfied
  const checkCapability = (capability?: string) => {
    if (!capability || !device) return true;
    const caps = (device.capabilities || []).map((c) => c.toLowerCase());
    return caps.some((c) => c.includes(capability.toLowerCase()));
  };

  const dispatch = async () => {
    if (!device) return;
    setConfirming(false);
    setSending(true);
    setError('');

    let parsedPayload: Record<string, unknown> = {};
    if (payloadRaw.trim()) {
      try {
        parsedPayload = JSON.parse(payloadRaw);
      } catch {
        setError('El payload debe ser un objeto JSON válido.');
        setSending(false);
        return;
      }
    }

    const clientRequestId = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const startTime = performance.now();
    const operatorName = user?.fullName || user?.username || user?.email || 'Operador SaaS';

    // Optimistic initial entry in log (Pending)
    const newEntryId = `cmd_${Date.now()}`;
    const initialEntry: CommandLogEntry = {
      id: newEntryId,
      clientRequestId,
      timestamp: new Date().toISOString(),
      deviceId: device.id,
      deviceName: device.name,
      commandName: commandName.trim(),
      payload: payloadRaw,
      status: 'Pending',
      requestedBy: operatorName,
      ackCountdown: 10
    };

    setLog((prev) => [initialEntry, ...prev]);
    setActiveTrackingId(newEntryId);
    setActiveCountdown(10);

    // Start 10s visual countdown for real hardware ACK
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    countdownIntervalRef.current = setInterval(() => {
      setActiveCountdown((prev) => {
        if (prev <= 1) {
          if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
          setLog((entries) =>
            entries.map((entry) =>
              entry.id === newEntryId || entry.id === activeTrackingId
                ? entry.status === 'Pending' || entry.status === 'Sent' || entry.status === 'Delivered'
                  ? {
                      ...entry,
                      status: 'TimedOut',
                      response: 'Tiempo de espera de confirmación de hardware agotado (10s).'
                    }
                  : entry
                : entry
            )
          );
          setActiveTrackingId(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    try {
      // Step 1: POST to backend API with Idempotency-Key
      const res = await apiClient.post<{ commandId: string; status: string }>(
        `/devices/${device.id}/commands`,
        {
          commandName: commandName.trim(),
          arguments: parsedPayload,
          payloadJson: JSON.stringify(parsedPayload),
          allowOfflineQueueing: false,
          clientRequestId
        },
        {
          headers: {
            'Idempotency-Key': clientRequestId
          }
        }
      );

      const serverCommandId = res.data.commandId || newEntryId;
      const latency = Math.round(performance.now() - startTime);

      // Step 2: Mark as Delivered and wait for real hardware ACK via SignalR
      setLog((prev) =>
        prev.map((item) =>
          item.id === newEntryId
            ? {
                ...item,
                id: serverCommandId,
                status: 'Delivered',
                latencyMs: latency,
                response: 'Entregado al canal de transporte. Esperando confirmación de hardware en vivo...'
              }
            : item
        )
      );
      setActiveTrackingId(serverCommandId);
    } catch (e) {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      const err = e as { response?: { status?: number; data?: { error?: string; code?: string } } };
      const message = err.response?.data?.error ?? (e as Error).message ?? 'Error al enviar comando.';
      const status: CommandLifecycleStatus = err.response?.status === 409 ? 'Rejected' : 'Failed';

      setLog((prev) =>
        prev.map((item) =>
          item.id === newEntryId
            ? {
                ...item,
                status,
                response: message,
                code: err.response?.data?.code
              }
            : item
        )
      );
      setError(message);
      setActiveTrackingId(null);
    } finally {
      setSending(false);
    }
  };

  const retryCommand = (entry: CommandLogEntry) => {
    setCommandName(entry.commandName);
    setPayloadRaw(entry.payload);
    selectDevice(entry.deviceId);
    setConfirming(true);
  };

  const filteredLog = log.filter((entry) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'Confirmed') return entry.status === 'Confirmed';
    if (statusFilter === 'Pending') return entry.status === 'Pending' || entry.status === 'Sent' || entry.status === 'Delivered';
    if (statusFilter === 'Failed') return entry.status === 'Failed' || entry.status === 'Rejected' || entry.status === 'Expired';
    return true;
  });

  const activePreset = PRESETS.find((p) => p.id === selectedPreset);
  const capabilityMissing = activePreset?.requiredCapability && !checkCapability(activePreset.requiredCapability);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consola de comandos"
        subtitle="Despacha instrucciones inmediatas y sigue su ciclo de vida (Pending → Sent → Delivered → Confirmed). Cada comando queda registrado y auditado."
        icon={Terminal}
        actions={
          <span className="inline-flex items-center gap-2.5 rounded-full border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-1 text-xs text-[var(--iot-ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--iot-success)]" />
              Gateway Activo
            </span>
            <span className="h-3 w-px bg-[var(--iot-surface-border)]" />
            <span className="iot-tabnum">Timeout 10s</span>
          </span>
        }
      />

      {/* Preset Command Selector */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {PRESETS.map((preset) => {
          const Icon = preset.icon;
          const isSelected = selectedPreset === preset.id;
          const hasCap = checkCapability(preset.requiredCapability);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelectPreset(preset)}
              className={cn(
                'flex flex-col items-start rounded-xl border p-3.5 text-left transition-all',
                isSelected
                  ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
                  : 'border-[var(--iot-border)] bg-[var(--iot-surface)] hover:border-[var(--iot-border-hover)] hover:bg-[var(--iot-surface-secondary)]/50',
                !hasCap && 'opacity-60'
              )}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-lg',
                    isSelected
                      ? 'bg-[var(--iot-primary)] text-white'
                      : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                {preset.riskLevel === 'high' && (
                  <span className="rounded bg-[color:var(--iot-danger)]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--iot-danger)]">
                    Avanzado
                  </span>
                )}
              </div>
              <span className="mt-2 text-xs font-semibold text-[var(--iot-text-primary)]">
                {preset.name}
              </span>
              <span className="iot-mono mt-0.5 text-[10px] text-[var(--iot-text-tertiary)]">
                {preset.commandName}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Form: Dispatcher */}
        <div className="space-y-6 lg:col-span-6">
          <Panel
            title="Despachar Comando"
            subtitle="Configura el dispositivo destino y parámetros del payload antes de transmitir."
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirming(true);
              }}
              className="space-y-4"
            >
              {/* Device Selector with Status Pill */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--iot-text-secondary)]">
                  Dispositivo Destino
                </label>
                <div className="flex gap-2">
                  <SelectInput
                    value={device?.id ?? ''}
                    onChange={(e) => selectDevice(e.target.value)}
                    required
                    className="flex-1"
                  >
                    {devices.length === 0 && <option value="">— sin dispositivos —</option>}
                    {devices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.chipId} ({d.model || d.manufacturer})
                      </option>
                    ))}
                  </SelectInput>
                </div>
                {device && (
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                    <span>
                      Estado:{' '}
                      <span
                        className={cn(
                          'font-medium',
                          device.operationalStatus === 'Online'
                            ? 'text-[var(--iot-success)]'
                            : 'text-[var(--iot-text-tertiary)]'
                        )}
                      >
                        {device.operationalStatus || 'Online'}
                      </span>
                    </span>
                    <span className="iot-mono">Modelo: {device.model || 'Universal IoT'}</span>
                  </div>
                )}
              </div>

              {/* Capability Warning */}
              {capabilityMissing && (
                <div className="flex items-start gap-2.5 rounded-lg border border-[color:var(--iot-warning)]/20 bg-[color:var(--iot-warning)]/10 p-3 text-xs text-[var(--iot-warning)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div>
                    <span className="font-semibold">Capacidad no declarada:</span> El dispositivo{' '}
                    <span className="font-medium">{device?.name}</span> no declara explícitamente{' '}
                    <code className="iot-mono rounded bg-[color:var(--iot-warning)]/20 px-1 py-0.5">
                      {activePreset?.requiredCapability}
                    </code>
                    . El comando podría ser rechazado por el firmware receptor.
                  </div>
                </div>
              )}

              {/* Command Name Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--iot-text-secondary)]">
                  Nombre Canónico del Comando
                </label>
                <TextInput
                  value={commandName}
                  onChange={(e) => setCommandName(e.target.value)}
                  placeholder="SET_POWER, REBOOT, LOC_REQUEST..."
                  required
                  maxLength={120}
                  className="iot-mono font-medium"
                />
              </div>

              {/* Payload JSON Editor */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[var(--iot-text-secondary)]">
                    Payload JSON (Parámetros / Argumentos)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const parsed = JSON.parse(payloadRaw);
                        setPayloadRaw(JSON.stringify(parsed, null, 2));
                      } catch {
                        // ignore format
                      }
                    }}
                    className="text-[11px] text-[var(--iot-primary)] hover:underline"
                  >
                    Formatear JSON
                  </button>
                </div>
                <TextArea
                  value={payloadRaw}
                  onChange={(e) => setPayloadRaw(e.target.value)}
                  rows={6}
                  className="iot-mono text-xs leading-relaxed"
                  placeholder='{ "state": "ON" }'
                />
              </div>

              {/* Error display */}
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Safety notice and dispatch button */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2 text-[11px] text-[var(--iot-text-secondary)]">
                  <ShieldAlert className="h-4 w-4 text-[var(--iot-warning)]" />
                  <span>Requiere confirmación previa al despacho.</span>
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  icon={Send}
                  disabled={!device || !commandName.trim() || sending}
                >
                  Verificar y Enviar
                </Button>
              </div>
            </form>
          </Panel>

          {/* Active Command State Visualizer */}
          {activeTrackingId && (
            <Panel tone="hero" title="Ciclo de Vida en Ejecución" subtitle="Progreso de entrega y recepción de ACK">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-[var(--iot-ink-primary)]">
                    <LiveDot />
                    Esperando confirmación del dispositivo...
                  </span>
                  <span className="iot-tabnum font-bold text-[var(--iot-primary)]">
                    {activeCountdown}s restantes
                  </span>
                </div>

                {/* Stepper */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] p-2.5">
                    <span className="block font-semibold text-[var(--iot-primary)]">1. Solicitud</span>
                    <span className="text-[10px] text-[var(--iot-ink-secondary)]">Registrada</span>
                  </div>
                  <div className="rounded-lg border border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] p-2.5">
                    <span className="block font-semibold text-[var(--iot-primary)]">2. Enviada</span>
                    <span className="text-[10px] text-[var(--iot-ink-secondary)]">A la plataforma</span>
                  </div>
                  <div className="rounded-lg border border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] p-2.5">
                    <span className="block font-semibold text-[var(--iot-primary)]">3. Entregado</span>
                    <span className="text-[10px] text-[var(--iot-ink-secondary)]">Al dispositivo</span>
                  </div>
                  <div className="rounded-lg border border-[color:var(--iot-live)]/30 bg-[color:var(--iot-live-soft)] p-2.5">
                    <span className="block font-semibold" style={{ color: 'var(--iot-live-strong)' }}>4. Ejecución</span>
                    <span className="text-[10px] text-[var(--iot-ink-secondary)]">Confirmado</span>
                  </div>
                </div>
              </div>
            </Panel>
          )}
        </div>

        {/* Right Section: Session Log & Audit Trail */}
        <div className="space-y-6 lg:col-span-6">
          <Panel
            title="Historial de Auditoría de Comandos"
            subtitle={`${log.length} registros en esta sesión`}
            padded={false}
            actions={
              <div className="flex items-center gap-1">
                {(['ALL', 'Confirmed', 'Pending', 'Failed'] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setStatusFilter(filter)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                      statusFilter === filter
                        ? 'bg-[var(--iot-surface-secondary)] text-[var(--iot-primary)] font-semibold'
                        : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                    )}
                  >
                    {filter === 'ALL'
                      ? 'Todos'
                      : filter === 'Confirmed'
                      ? 'Confirmados'
                      : filter === 'Pending'
                      ? 'En Tránsito'
                      : 'Fallidos'}
                  </button>
                ))}
              </div>
            }
          >
            {filteredLog.length === 0 ? (
              <EmptyState
                icon={Terminal}
                title="Sin comandos registrados"
                description="Los comandos despachados aparecerán aquí con su estado de confirmación, tiempo de respuesta y auditoría de usuario."
              />
            ) : (
              <div className="max-h-[640px] divide-y divide-[var(--iot-border)] overflow-y-auto">
                {filteredLog.map((entry) => {
                  const isSuccess = entry.status === 'Confirmed';
                  const isPending = entry.status === 'Pending' || entry.status === 'Sent' || entry.status === 'Delivered';

                  return (
                    <div
                      key={entry.id}
                      className="p-4 text-xs transition-colors hover:bg-[var(--iot-surface-secondary)]/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {isSuccess ? (
                            <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                          ) : isPending ? (
                            <Clock className="h-4 w-4 text-[var(--iot-primary)] animate-spin" />
                          ) : (
                            <XCircle className="h-4 w-4 text-[var(--iot-danger)]" />
                          )}
                          <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
                            {entry.commandName}
                          </span>
                          <Badge
                            tone={
                              isSuccess
                                ? 'success'
                                : isPending
                                ? 'accent'
                                : entry.status === 'Rejected'
                                ? 'warning'
                                : 'danger'
                            }
                          >
                            {entry.status}
                          </Badge>
                        </div>
                        <div className="text-right">
                          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                          {entry.latencyMs !== undefined && (
                            <span className="block iot-mono text-[10px] text-[var(--iot-text-tertiary)]">
                              {entry.latencyMs} ms
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                        <span>
                          Unidad: <strong className="text-[var(--iot-text-primary)]">{entry.deviceName}</strong>
                        </span>
                        <span>Operador: {entry.requestedBy}</span>
                      </div>

                      <div className="mt-2 rounded bg-[var(--iot-surface-secondary)] p-2">
                        <div className="flex items-center justify-between text-[10px] text-[var(--iot-text-tertiary)]">
                          <span className="iot-mono">Clave: {entry.clientRequestId}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedEntryDetails(entry)}
                            className="font-medium text-[var(--iot-primary)] hover:underline"
                          >
                            Ver Payload & Respuesta
                          </button>
                        </div>
                      </div>

                      {!isSuccess && !isPending && (
                        <div className="mt-2 flex items-center justify-end">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={RotateCcw}
                            onClick={() => retryCommand(entry)}
                          >
                            Reintentar Despacho
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirming && device && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-[color:var(--iot-warning)]/10 text-[var(--iot-warning)]">
                <AlertCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
                  Confirmación Obligatoria de Comando
                </h3>
                <p className="mt-1 text-xs text-[var(--iot-text-secondary)] leading-relaxed">
                  Esta orden se transmitirá directamente al microcontrolador/hardware receptor. Verifica los datos antes de proceder:
                </p>
              </div>
            </div>

            <div className="my-4 space-y-2 rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-3.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Dispositivo:</span>
                <span className="font-semibold text-[var(--iot-text-primary)]">{device.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Número de serie:</span>
                <span className="iot-mono font-medium text-[var(--iot-text-primary)]">{device.chipId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Comando:</span>
                <span className="iot-mono font-bold text-[var(--iot-primary)]">{commandName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Operador Responsable:</span>
                <span className="font-medium text-[var(--iot-text-primary)]">
                  {user?.fullName || user?.username || user?.email || 'Operador SaaS'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={sending}>
                Cancelar
              </Button>
              <Button variant="primary" icon={Send} onClick={dispatch} loading={sending}>
                Confirmar y Despachar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Payload Details Modal */}
      {selectedEntryDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--iot-border)]">
              <div>
                <h3 className="text-sm font-semibold text-[var(--iot-text-primary)]">
                  Detalle del Comando: {selectedEntryDetails.commandName}
                </h3>
                <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">
                  ID: {selectedEntryDetails.id}
                </span>
              </div>
              <Badge tone={selectedEntryDetails.status === 'Confirmed' ? 'success' : 'neutral'}>
                {selectedEntryDetails.status}
              </Badge>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <span className="font-semibold text-[var(--iot-text-secondary)] block mb-1">
                  Payload Enviado:
                </span>
                <pre className="iot-mono max-h-40 overflow-y-auto rounded-lg bg-[var(--iot-surface-secondary)] p-3 text-[11px] leading-relaxed">
                  {selectedEntryDetails.payload}
                </pre>
              </div>

              {selectedEntryDetails.response && (
                <div>
                  <span className="font-semibold text-[var(--iot-text-secondary)] block mb-1">
                    Respuesta del Dispositivo / Gateway:
                  </span>
                  <pre className="iot-mono max-h-40 overflow-y-auto rounded-lg bg-[var(--iot-surface-secondary)] p-3 text-[11px] text-[var(--iot-primary)] leading-relaxed">
                    {selectedEntryDetails.response}
                  </pre>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <Button variant="secondary" onClick={() => setSelectedEntryDetails(null)}>
                Cerrar Detalle
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
