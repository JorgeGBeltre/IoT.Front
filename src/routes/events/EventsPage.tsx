import React, { useEffect, useState, useCallback } from 'react';
import { Bell, Radio, Database, AlertCircle, RefreshCw, Terminal, ShieldAlert, Cpu } from 'lucide-react';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { Badge, Button, EmptyState, PageHeader, Panel, StatusDot } from '../../shared/ui';
import { api } from '../../services/api';
import { EventItem } from '../../types';

export const EventsPage: React.FC = () => {
  const { alerts, isConnected } = useRealtimeStore();
  const [persistedEvents, setPersistedEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  const loadPersistedEvents = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.getEvents({
        severity: severityFilter || undefined,
        eventType: typeFilter || undefined,
        limit: 100
      });
      setPersistedEvents(data);
    } catch (err) {
      console.error('Error al cargar eventos persistidos:', err);
    } finally {
      setIsLoading(false);
    }
  }, [severityFilter, typeFilter]);

  useEffect(() => {
    loadPersistedEvents();
  }, [loadPersistedEvents]);

  const getSeverityBadge = (severity: string) => {
    switch (severity.toLowerCase()) {
      case 'critical':
        return <Badge tone="danger">Crítico</Badge>;
      case 'warning':
        return <Badge tone="warning">Advertencia</Badge>;
      default:
        return <Badge tone="neutral">Info</Badge>;
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'command':
        return <Terminal className="h-4 w-4 text-[var(--iot-accent)]" />;
      case 'alert':
        return <ShieldAlert className="h-4 w-4 text-[var(--iot-danger)]" />;
      default:
        return <Database className="h-4 w-4 text-[var(--iot-ink-tertiary)]" />;
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Eventos y alertas"
        subtitle="Monitoreo en tiempo real y bitácora histórica persistida de eventos, alertas operativas y comandos."
        icon={Bell}
        actions={
          <StatusDot
            tone={isConnected ? 'online' : 'degraded'}
            label={isConnected ? 'En vivo' : 'Reconectando'}
          />
        }
      />

      {/* Stream en vivo de la sesión actual */}
      <Panel
        title={`Stream en vivo de la sesión · ${alerts.length} alerta(s)`}
        subtitle="Las alertas emitidas por hardware vía SignalR se acumulan en memoria durante la sesión."
        padded={false}
      >
        {alerts.length === 0 ? (
          <EmptyState
            icon={Radio}
            title="No han llegado alertas en esta sesión"
            description={
              isConnected
                ? 'Las alertas aparecerán aquí en cuanto algún dispositivo publique un evento (SOS, impacto, vuelco, alarmas).'
                : 'La conexión en tiempo real está degradada; vuelve a intentarlo en unos momentos.'
            }
          />
        ) : (
          <ul className="divide-y divide-[var(--iot-surface-border)]">
            {alerts.map((a, i) => (
              <li key={`${a.timestamp}-${i}`} className="px-4 py-3 text-xs">
                <div className="mb-1 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-3.5 w-3.5 text-[var(--iot-warning)]" />
                    <Badge tone="warning">Alerta en vivo</Badge>
                    {a.deviceName && (
                      <span className="font-semibold text-[var(--iot-ink-primary)]">
                        {a.deviceName}
                      </span>
                    )}
                  </div>
                  <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                    {a.timestamp}
                  </span>
                </div>
                <p className="text-[var(--iot-ink-primary)]">{a.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Histórico persistido en base de datos */}
      <Panel
        title={`Histórico persistido · ${persistedEvents.length} registro(s)`}
        subtitle="Eventos de hardware, comandos enviados y auditoría registrados en la plataforma."
        actions={
          <div className="flex items-center gap-2">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-base)] px-2.5 py-1 text-xs text-[var(--iot-ink-primary)] focus:outline-none"
            >
              <option value="">Todas las severidades</option>
              <option value="critical">Crítica</option>
              <option value="warning">Advertencia</option>
              <option value="info">Informativa</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-base)] px-2.5 py-1 text-xs text-[var(--iot-ink-primary)] focus:outline-none"
            >
              <option value="">Todos los tipos</option>
              <option value="alert">Alertas</option>
              <option value="command">Comandos</option>
              <option value="audit">Auditoría / Sistema</option>
            </select>

            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={loadPersistedEvents}
              disabled={isLoading}
            >
              {isLoading ? 'Cargando...' : 'Actualizar'}
            </Button>
          </div>
        }
        padded={false}
      >
        {persistedEvents.length === 0 ? (
          <EmptyState
            icon={Database}
            title={isLoading ? 'Consultando eventos...' : 'Sin eventos registrados con estos filtros'}
            description="Los comandos ejecutados, alertas de telemetría y eventos de auditoría aparecerán en este registro."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-subtle)] text-[11px] font-medium text-[var(--iot-ink-tertiary)]">
                <tr>
                  <th className="px-4 py-2.5">Fecha y Hora (UTC)</th>
                  <th className="px-4 py-2.5">Severidad</th>
                  <th className="px-4 py-2.5">Tipo</th>
                  <th className="px-4 py-2.5">Dispositivo</th>
                  <th className="px-4 py-2.5">Título / Acción</th>
                  <th className="px-4 py-2.5">Detalles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--iot-surface-border)]">
                {persistedEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[var(--iot-surface-subtle)]/50 transition-colors">
                    <td className="whitespace-nowrap px-4 py-3 iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                      {new Date(evt.timestampUtc).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {getSeverityBadge(evt.severity)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {getTypeIcon(evt.eventType)}
                        <span className="capitalize text-[var(--iot-ink-secondary)]">
                          {evt.eventType}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {evt.deviceName ? (
                        <div className="flex items-center gap-1.5">
                          <Cpu className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />
                          <span className="font-medium text-[var(--iot-ink-primary)]">
                            {evt.deviceName}
                          </span>
                          {evt.chipId && (
                            <span className="iot-mono text-[10px] text-[var(--iot-ink-tertiary)]">
                              ({evt.chipId})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--iot-ink-tertiary)] italic">Plataforma</span>
                      )}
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
    </div>
  );
};
