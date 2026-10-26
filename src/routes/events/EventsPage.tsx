import React from 'react';
import { Bell, Radio, Database, AlertCircle } from 'lucide-react';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { Badge, EmptyState, PageHeader, Panel, StatusDot } from '../../shared/ui';

/**
 * Página de eventos y alertas.
 *
 * El backend aún no persiste un stream de eventos propio: las alertas
 * aparecen en tiempo real vía SignalR (`realtimeStore.alerts`) pero no hay
 * endpoint HTTP para consultar histórico. El dispatch de comandos y los
 * logins quedan en `/audit`. Esta vista muestra las alertas vivas de la
 * sesión actual y una referencia honesta a lo pendiente.
 */
export const EventsPage: React.FC = () => {
  const { alerts, isConnected } = useRealtimeStore();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Eventos y alertas"
        subtitle="Alertas recibidas en tiempo real. El histórico persistido se habilitará próximamente."
        icon={Bell}
        actions={
          <StatusDot
            tone={isConnected ? 'online' : 'degraded'}
            label={isConnected ? 'En vivo' : 'Reconectando'}
          />
        }
      />

      <Panel
        title={`Stream de la sesión actual · ${alerts.length} alerta(s)`}
        subtitle="Las alertas recibidas se acumulan aquí mientras la sesión está activa."
        padded={false}
      >
        {alerts.length === 0 ? (
          <EmptyState
            icon={Radio}
            title="No han llegado alertas en esta sesión"
            description={
              isConnected
                ? 'Las alertas aparecerán aquí en cuanto algún dispositivo publique un evento (SOS, accidente, impacto, rollover, offline).'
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
                    <Badge tone="warning">Alerta</Badge>
                  </div>
                  <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                    {new Date(a.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="text-[var(--iot-ink-primary)]">{a.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Histórico persistido"
        subtitle="Pendiente de habilitar en el backend"
      >
        <div className="flex items-start gap-3">
          <Database className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--iot-ink-tertiary)]" />
          <div className="flex flex-col gap-1 text-xs text-[var(--iot-ink-secondary)]">
            <p>
              Los eventos técnicos (envío de comandos, cambios de credenciales, inicios de sesión) se registran en{' '}
              <strong className="text-[var(--iot-ink-primary)]">Auditoría</strong>, y los eventos operativos de
              tus equipos (SOS, accidentes, sensores fuera de rango) llegan en vivo y aparecen arriba.
            </p>
            <p>
              Próximamente esta vista mostrará el histórico filtrable por severidad, dispositivo y rango de fechas.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
};
