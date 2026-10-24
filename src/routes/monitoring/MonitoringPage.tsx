import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { api } from '../../services/api';
import {
  Activity,
  Power,
  RefreshCw,
  Sliders,
  Zap,
  Radio,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Cpu
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  EmptyState,
  Switch,
  cn
} from '../../shared/ui';

/**
 * Live Monitoring — Experiencia Interactiva estilo Sonoff / eWeLink
 * Control directo de relés, interruptores, lectura de estado en tiempo real y ACK de respuesta.
 */
export const MonitoringPage: React.FC = () => {
  const { devices } = useDeviceStore();
  const { isConnected } = useRealtimeStore();
  const [commandLoadingId, setCommandLoadingId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ id: string; text: string; type: 'success' | 'error' } | null>(null);

  // Filtrar dispositivos con capacidades de conmutación o actuador
  const switchDevices = devices.filter(d =>
    (d.capabilities || []).some(c =>
      c.toLowerCase().includes('switch') ||
      c.toLowerCase().includes('relay') ||
      c.toLowerCase().includes('actuator')
    )
  );

  const handleToggle = async (deviceId: string, currentStatus: string) => {
    setCommandLoadingId(deviceId);
    setFeedbackMessage(null);
    try {
      const targetState = currentStatus === 'Online' || currentStatus === 'ON' ? 'OFF' : 'ON';
      await api.sendCommand(deviceId, 'SET_POWER', targetState);
      setFeedbackMessage({
        id: deviceId,
        text: `Comando SET_POWER (${targetState}) enviado y confirmado`,
        type: 'success'
      });
    } catch (err: any) {
      setFeedbackMessage({
        id: deviceId,
        text: err?.message || 'Error al despachar comando',
        type: 'error'
      });
    } finally {
      setCommandLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Monitoring & Control"
        subtitle="Supervisión instantánea y conmutación de actuadores, relés e interruptores en tiempo real."
        icon={Activity}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={isConnected ? 'success' : 'warning'}>
              {isConnected ? 'SignalR Conectado' : 'Reconectando'}
            </Badge>
          </div>
        }
      />

      {switchDevices.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Cpu}
            title="Sin actuadores registrados"
            description="No se encontraron dispositivos con capacidades de relé o interruptor en esta organización. Puedes registrar uno desde el catálogo de dispositivos."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {switchDevices.map((device) => {
            const isOnline = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
            const isOn = isOnline; // Estado inferido de presencia/telemetría
            const isLoading = commandLoadingId === device.id;
            const message = feedbackMessage?.id === device.id ? feedbackMessage : null;

            return (
              <div
                key={device.id}
                className={cn(
                  'relative flex flex-col justify-between rounded-[var(--radius-card)] border bg-[var(--iot-surface)] p-5 shadow-sm transition-all duration-200',
                  isOn
                    ? 'border-[var(--iot-primary)]/40 ring-1 ring-[var(--iot-primary)]/10'
                    : 'border-[var(--iot-border)]'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'flex h-11 w-11 items-center justify-center rounded-xl transition-colors',
                        isOn
                          ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                          : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)]'
                      )}
                    >
                      <Power className="h-5 w-5" />
                    </div>
                    <div className="flex flex-col">
                      <h3 className="text-sm font-semibold text-[var(--iot-text-primary)]">
                        {device.name}
                      </h3>
                      <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">
                        {device.chipId}
                      </span>
                    </div>
                  </div>

                  {/* Switch interactivo tipo Sonoff */}
                  <Switch
                    size="md"
                    checked={isOn}
                    disabled={!isOnline || isLoading}
                    loading={isLoading}
                    onChange={() => handleToggle(device.id, device.operationalStatus)}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-border)] pt-3 text-xs text-[var(--iot-text-secondary)]">
                  <span className="flex items-center gap-1.5">
                    <Radio className={cn('h-3.5 w-3.5', isOnline ? 'text-[var(--iot-success)]' : 'text-[var(--iot-text-tertiary)]')} />
                    {isOnline ? 'En línea' : 'Desconectado'}
                  </span>
                  <span className="iot-mono text-[10px]">
                    {device.model || 'ESP32 Relay'}
                  </span>
                </div>

                {message && (
                  <div
                    className={cn(
                      'mt-3 rounded-md px-2.5 py-1.5 text-xs',
                      message.type === 'success'
                        ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                        : 'bg-[var(--iot-danger-soft)] text-[var(--iot-danger)]'
                    )}
                  >
                    {message.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
