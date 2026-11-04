import React, { useEffect, useState } from 'react';
import { Device } from '../types';
import { apiClient } from '../shared/api/client';
import {
  X,
  Activity,
  Terminal,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Zap
} from 'lucide-react';
import { Badge, Button, EmptyState, Panel, StatusDot, cn } from '../shared/ui';

/**
 * Drawer de telemetría del dispositivo seleccionado.
 *
 * Reglas de contenido:
 *  - Nunca muestra valores "placeholder" (p.ej. 6.2 bar hardcoded). Si falta un
 *    dato, muestra "—".
 *  - Las acciones físicas (toggle de relés) requieren confirmación explícita.
 *  - Los comandos se envían vía `apiClient` con `Idempotency-Key` automático; el
 *    `RequestedBy` lo asigna el backend desde el JWT (nunca el cliente).
 */
interface TelemetryDrawerProps {
  device: Device;
  tenantId: string;
  onClose: () => void;
  onLoadTrail: (deviceId: string) => void;
  isTrailActive: boolean;
}

interface LatestMetricsResponse {
  deviceId: string;
  recordedAt?: string;
  metrics?: Record<string, unknown>;
}

interface PendingCommand {
  commandName: string;
  description: string;
  payload: Record<string, unknown>;
}

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({ device, onClose }) => {
  const [metrics, setMetrics] = useState<Record<string, unknown> | null>(
    (device.latestMetrics as Record<string, unknown> | undefined) ?? null
  );
  const [metricsRecordedAt, setMetricsRecordedAt] = useState<string | null>(null);
  const [metricsState, setMetricsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [metricsError, setMetricsError] = useState<string>('');

  const [pending, setPending] = useState<PendingCommand | null>(null);
  const [commandError, setCommandError] = useState<string>('');
  const [commandSuccess, setCommandSuccess] = useState<string>('');
  const [sending, setSending] = useState(false);

  const loadMetrics = async () => {
    setMetricsState('loading');
    setMetricsError('');
    try {
      // Devolver los más recientes del backend; el endpoint `metrics` acepta
      // from/to pero sin params devuelve "último día" según TelemetryController.
      const res = await apiClient.get<{
        metrics: Array<{ recordedAt: string; metrics?: Record<string, unknown> }>;
      }>(`/devices/${device.id}/metrics`, { params: { limit: 5 } });
      const rows = res.data.metrics ?? [];
      const latest = rows.length > 0 ? rows[rows.length - 1] : undefined;
      if (latest) {
        const merged = rows.reduce<Record<string, unknown>>(
          (acc, r) => ({ ...acc, ...(r.metrics ?? {}) }),
          { ...((device.latestMetrics as Record<string, unknown>) ?? {}) }
        );
        setMetrics(merged);
        setMetricsRecordedAt(latest.recordedAt);
      } else if (device.latestMetrics) {
        setMetrics(device.latestMetrics as Record<string, unknown>);
      }
      setMetricsState('ready');
    } catch (e) {
      setMetricsError((e as Error).message || 'No se pudo cargar la telemetría.');
      setMetricsState('error');
    }
  };

  useEffect(() => {
    loadMetrics();
  }, [device.id]);

  const fmt = (v: unknown, unit = ''): string => {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'boolean') return v ? 'ON' : 'OFF';
    if (typeof v === 'object') return JSON.stringify(v);
    const n = Number(v);
    return Number.isFinite(n) ? `${n}${unit}` : String(v);
  };

  const promptToggleRelay = (relayIndex: number, currentOn: boolean) => {
    const nextState = !currentOn;
    setPending({
      commandName: 'SET_RELAY_STATE',
      description: `Cambiar el relé ${relayIndex} del dispositivo a estado ${nextState ? 'ON' : 'OFF'}.`,
      payload: { relay: relayIndex, state: nextState ? 'on' : 'off' }
    });
  };

  const executeCommand = async () => {
    if (!pending) return;
    setSending(true);
    setCommandError('');
    setCommandSuccess('');
    try {
      await apiClient.post(`/devices/${device.id}/commands`, {
        commandName: pending.commandName,
        payloadJson: JSON.stringify(pending.payload)
      });
      setCommandSuccess(`Comando ${pending.commandName} aceptado por el servidor.`);
      setPending(null);
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { error?: string; code?: string } } };
      const msg =
        err.response?.data?.error ??
        (e as Error).message ??
        'Error desconocido al despachar el comando.';
      setCommandError(msg);
    } finally {
      setSending(false);
    }
  };

  // Deducir metricas semánticas comunes para presentarlas con etiquetas.
  const extract = (key: string): unknown => metrics?.[key];
  const relay1 = Boolean(extract('relay_1_state_binary') ?? extract('relay1'));
  const relay2 = Boolean(extract('relay_2_state_binary') ?? extract('relay2'));
  const hasRelays =
    metrics && (Object.keys(metrics).some((k) => k.startsWith('relay_')) || 'relay1' in (metrics ?? {}));

  const metricRows: Array<{ key: string; label: string; unit?: string }> = [
    { key: 'voltage', label: 'Voltaje', unit: ' V' },
    { key: 'battery_v', label: 'Voltaje batería', unit: ' V' },
    { key: 'speed_kph', label: 'Velocidad', unit: ' km/h' },
    { key: 'satellites', label: 'Satélites GPS' },
    { key: 'heading', label: 'Rumbo', unit: '°' },
    { key: 'pressure_bar', label: 'Presión', unit: ' bar' },
    { key: 'tank_level_percentage', label: 'Nivel tanque', unit: '%' },
    { key: 'volume_percent', label: 'Volumen', unit: '%' },
    { key: 'temperature_c', label: 'Temperatura', unit: ' °C' },
    { key: 'rssi_dbm', label: 'RSSI Wi-Fi', unit: ' dBm' }
  ].filter((r) => metrics && r.key in metrics);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/50"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-5 py-3">
          <div className="flex min-w-0 flex-col leading-tight">
            <h2 className="truncate text-sm font-semibold text-[var(--iot-ink-primary)]">
              {device.name}
            </h2>
            <code className="iot-mono truncate text-[11px] text-[var(--iot-ink-tertiary)]">
              {device.chipId}
            </code>
          </div>
          <div className="flex items-center gap-3">
            <StatusDot
              tone={device.operationalStatus === 'Online' ? 'online' : 'offline'}
              label={device.operationalStatus}
            />
            <button
              type="button"
              onClick={onClose}
              className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {commandSuccess && (
            <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 p-3 text-xs text-[var(--iot-success)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{commandSuccess}</span>
            </div>
          )}
          {commandError && (
            <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{commandError}</span>
            </div>
          )}

          <Panel
            title="Última telemetría"
            subtitle={
              metricsRecordedAt
                ? `Reportado ${new Date(metricsRecordedAt).toLocaleString()}`
                : 'Último dato recibido'
            }
            actions={
              metricsState === 'loading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--iot-ink-tertiary)]" />
              ) : null
            }
          >
            {metricsState === 'error' ? (
              <EmptyState
                icon={AlertCircle}
                title="Error al cargar telemetría"
                description={metricsError}
                action={
                  <Button variant="secondary" size="sm" onClick={loadMetrics}>
                    Reintentar
                  </Button>
                }
              />
            ) : metricRows.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="Sin métricas disponibles"
                description="El dispositivo aún no ha reportado valores reconocidos por los adaptadores configurados."
              />
            ) : (
              <dl className="space-y-2 text-xs">
                {metricRows.map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3">
                    <dt className="text-[var(--iot-ink-secondary)]">{row.label}</dt>
                    <dd className="iot-mono text-[var(--iot-ink-primary)]">
                      {fmt(extract(row.key), row.unit)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          {hasRelays && (
            <Panel title="Actuadores" subtitle="Operaciones físicas con confirmación obligatoria">
              <div className="space-y-2">
                <RelayRow index={1} on={relay1} onToggle={() => promptToggleRelay(1, relay1)} />
                <RelayRow index={2} on={relay2} onToggle={() => promptToggleRelay(2, relay2)} />
              </div>
            </Panel>
          )}

          <Panel title="Capacidades declaradas">
            <div className="flex flex-wrap gap-1">
              {device.capabilities && device.capabilities.length > 0 ? (
                device.capabilities.map((c) => (
                  <Badge key={c} tone="neutral">
                    {c}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-[var(--iot-ink-tertiary)]">
                  Ninguna capacidad declarada.
                </span>
              )}
            </div>
          </Panel>
        </div>

        <footer className="border-t border-[var(--iot-surface-border)] p-4">
          <Button variant="secondary" icon={Terminal} onClick={onClose} className="w-full">
            Cerrar
          </Button>
        </footer>
      </aside>

      {/* Modal de confirmación de comando físico */}
      {pending && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => !sending && setPending(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--iot-warning)]" />
              <div>
                <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  Confirmar operación física
                </h3>
                <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                  Esta acción enviará un comando al dispositivo real. Verifica antes de proceder.
                </p>
              </div>
            </div>
            <dl className="my-3 space-y-1.5 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Comando</dt>
                <dd className="iot-mono text-[var(--iot-ink-primary)]">{pending.commandName}</dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Descripción</dt>
                <dd className="text-right text-[var(--iot-ink-primary)]">{pending.description}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Dispositivo</dt>
                <dd className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.chipId}</dd>
              </div>
            </dl>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setPending(null)} disabled={sending}>
                Cancelar
              </Button>
              <Button variant="primary" icon={Zap} loading={sending} onClick={executeCommand}>
                Confirmar y enviar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ========================================================================== */
/* Fila de relé — toggle con estado visual                                    */
/* ========================================================================== */
const RelayRow: React.FC<{ index: number; on: boolean; onToggle: () => void }> = ({
  index,
  on,
  onToggle
}) => (
  <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-[var(--iot-ink-primary)]">Relé {index}</span>
      <span className="text-[11px] text-[var(--iot-ink-tertiary)]">
        Estado actual reportado por el dispositivo
      </span>
    </div>
    <div className="flex items-center gap-2">
      <Badge tone={on ? 'success' : 'neutral'}>{on ? 'ON' : 'OFF'}</Badge>
      <Button
        variant={on ? 'danger' : 'primary'}
        size="sm"
        onClick={onToggle}
      >
        {on ? 'Apagar' : 'Encender'}
      </Button>
    </div>
  </div>
);
