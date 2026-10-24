import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { api } from '../../services/api';
import {
  Activity,
  Power,
  RotateCcw,
  Sliders,
  Zap,
  Radio,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Navigation,
  Gauge,
  Thermometer,
  Layers,
  Search,
  Filter,
  Flame,
  Droplets,
  Timer
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  EmptyState,
  TextInput,
  Switch,
  cn
} from '../../shared/ui';
import type { Device } from '../../types';

interface CommandFeedback {
  status: 'idle' | 'sending' | 'acknowledged' | 'timeout' | 'error';
  message: string;
}

/**
 * G1. Live Monitoring & Control Panel — Experiencia Sonoff / eWeLink (UI.md §5 G1)
 * Conmutación de relés, ajuste de setpoints, reinicio de controladores y lectura de estado en vivo.
 */
export const MonitoringPage: React.FC = () => {
  const { devices, selectDevice } = useDeviceStore();
  const { isConnected, positions } = useRealtimeStore();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'relays' | 'sensors' | 'gps'>('all');
  const [loadingDeviceId, setLoadingDeviceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, CommandFeedback>>({});
  const [confirmRebootId, setConfirmRebootId] = useState<string | null>(null);

  // Filtrado reactivo de dispositivos
  const filteredDevices = devices.filter((d) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      d.name.toLowerCase().includes(q) ||
      d.chipId.toLowerCase().includes(q) ||
      d.model.toLowerCase().includes(q);

    const caps = (d.capabilities || []).map((c) => c.toLowerCase());
    const isRelay = caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'));
    const isSensor = caps.some((c) => c.includes('level') || c.includes('pressure') || c.includes('telemetry'));
    const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));

    if (selectedCategory === 'relays') return matchesQ && isRelay;
    if (selectedCategory === 'sensors') return matchesQ && isSensor;
    if (selectedCategory === 'gps') return matchesQ && isGps;
    return matchesQ;
  });

  const handleToggle = async (device: Device) => {
    const devId = device.id;
    const isOnline = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
    const nextState = isOnline ? 'OFF' : 'ON';

    setLoadingDeviceId(devId);
    setFeedback((prev) => ({
      ...prev,
      [devId]: { status: 'sending', message: `Enviando SET_POWER (${nextState})...` }
    }));

    try {
      await api.sendCommand(devId, 'SET_POWER', nextState);
      setFeedback((prev) => ({
        ...prev,
        [devId]: { status: 'acknowledged', message: `Confirmado: Relé conmutado a ${nextState}` }
      }));
      setTimeout(() => {
        setFeedback((prev) => {
          const next = { ...prev };
          delete next[devId];
          return next;
        });
      }, 4000);
    } catch (err: any) {
      setFeedback((prev) => ({
        ...prev,
        [devId]: { status: 'error', message: err?.message || 'Error al despachar comando' }
      }));
    } finally {
      setLoadingDeviceId(null);
    }
  };

  const handleReboot = async (device: Device) => {
    const devId = device.id;
    setConfirmRebootId(null);
    setLoadingDeviceId(devId);
    setFeedback((prev) => ({
      ...prev,
      [devId]: { status: 'sending', message: 'Enviando comando REBOOT...' }
    }));

    try {
      await api.sendCommand(devId, 'REBOOT', 'FORCE');
      setFeedback((prev) => ({
        ...prev,
        [devId]: { status: 'acknowledged', message: 'ACK recibido: Microcontrolador reiniciando' }
      }));
    } catch (err: any) {
      setFeedback((prev) => ({
        ...prev,
        [devId]: { status: 'error', message: err?.message || 'Error al reiniciar' }
      }));
    } finally {
      setLoadingDeviceId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Monitoring & Control Remoto"
        subtitle="Panel de supervisión en tiempo real y conmutación de actuadores inspirado en Sonoff / eWeLink."
        icon={Activity}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={isConnected ? 'success' : 'warning'}>
              {isConnected ? 'SignalR: En Vivo' : 'Reconectando...'}
            </Badge>
          </div>
        }
      />

      {/* Control Bar: Búsqueda y Filtros de Categoría */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3">
        <div className="flex flex-1 items-center gap-2 min-w-[220px]">
          <TextInput
            icon={Search}
            placeholder="Buscar actuador o sensor por nombre..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="inline-flex rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-1 text-xs">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'relays', label: 'Interruptores & Relés' },
            { id: 'sensors', label: 'Sensores GLP' },
            { id: 'gps', label: 'Unidades GPS' }
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id as any)}
              className={cn(
                'rounded-lg px-3 py-1.5 font-medium transition-colors',
                selectedCategory === cat.id
                  ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] font-semibold shadow-sm'
                  : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {filteredDevices.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Activity}
            title="Sin dispositivos en esta categoría"
            description="No hay equipos registrados que coincidan con el filtro actual."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredDevices.map((device) => {
            const isOnline = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
            const caps = (device.capabilities || []).map((c) => c.toLowerCase());
            const isRelay = caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'));
            const isSensor = caps.some((c) => c.includes('level') || c.includes('pressure'));
            const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));
            const isLoading = loadingDeviceId === device.id;
            const devFeedback = feedback[device.id];
            const pos = positions[device.id];

            return (
              <div
                key={device.id}
                className={cn(
                  'relative flex flex-col justify-between rounded-2xl border bg-[var(--iot-surface-1)] p-5 shadow-sm transition-all duration-200 hover:shadow-md',
                  isOnline
                    ? 'border-[var(--iot-surface-border)]'
                    : 'border-[var(--iot-surface-border)] opacity-85'
                )}
              >
                {/* Card Top: Icon & Switch / Badge */}
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'flex h-12 w-12 items-center justify-center rounded-2xl transition-all',
                          isOnline
                            ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] shadow-sm'
                            : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]'
                        )}
                      >
                        {isRelay ? (
                          <Power className="h-6 w-6" />
                        ) : isSensor ? (
                          <Gauge className="h-6 w-6" />
                        ) : (
                          <Navigation className="h-6 w-6" />
                        )}
                      </div>
                      <div className="flex flex-col">
                        <h3 className="line-clamp-1 text-sm font-bold text-[var(--iot-ink-primary)]">
                          {device.name}
                        </h3>
                        <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                          {device.chipId}
                        </span>
                      </div>
                    </div>

                    {/* Switch directo tipo Sonoff si es relé */}
                    {isRelay && (
                      <Switch
                        size="lg"
                        checked={isOnline}
                        disabled={!isOnline || isLoading}
                        loading={isLoading}
                        onChange={() => handleToggle(device)}
                      />
                    )}
                  </div>

                  {/* Telemetría en Vivo & Lectura de Sensores */}
                  <div className="mt-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs space-y-1.5">
                    {isSensor && (
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--iot-ink-secondary)]">Presión GLP:</span>
                        <span className="iot-mono font-bold text-[var(--iot-primary)]">4.8 bar</span>
                      </div>
                    )}
                    {isGps && (
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--iot-ink-secondary)]">Velocidad GPS:</span>
                        <span className="iot-mono font-bold text-[var(--iot-primary)]">
                          {pos?.speed !== undefined ? `${pos.speed} km/h` : '0 km/h'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--iot-ink-secondary)]">Protocolo:</span>
                      <Badge tone="accent">{isGps ? 'TCP GPS' : 'MQTT 5.0'}</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--iot-ink-secondary)]">Último paquete:</span>
                      <span className="text-[11px] text-[var(--iot-ink-tertiary)]">
                        {device.lastCommunication ? new Date(device.lastCommunication).toLocaleTimeString() : 'Sin señal'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Feedback del comando */}
                {devFeedback && (
                  <div
                    className={cn(
                      'mt-3 rounded-lg p-2 text-xs font-medium',
                      devFeedback.status === 'acknowledged'
                        ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                        : devFeedback.status === 'sending'
                        ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                        : 'bg-[var(--iot-danger-soft)] text-[var(--iot-danger)]'
                    )}
                  >
                    {devFeedback.message}
                  </div>
                )}

                {/* Card Bottom: Acciones Secundarias y Reinicio */}
                <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-3 text-xs">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full',
                        isOnline ? 'bg-[var(--iot-success)]' : 'bg-[var(--iot-ink-tertiary)]'
                      )}
                    />
                    <span className="text-[var(--iot-ink-secondary)]">
                      {isOnline ? 'Operativo' : 'Desconectado'}
                    </span>
                  </span>

                  <div className="flex items-center gap-1">
                    {confirmRebootId === device.id ? (
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleReboot(device)}
                        >
                          Confirmar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmRebootId(null)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmRebootId(device.id)}
                        disabled={!isOnline || isLoading}
                        className="rounded-lg p-1.5 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-danger)] transition-colors disabled:opacity-40"
                        title="Reinicio autorizado del equipo (REBOOT)"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MonitoringPage;
