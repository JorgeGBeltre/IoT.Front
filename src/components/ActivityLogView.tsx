import React, { useState } from 'react';
import { Clock, Globe, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Panel, Badge, cn } from '../shared/ui';

export interface ActivityEntry {
  id: string;
  timestamp: string;
  device: string;
  chipId: string;
  action: string;
  ip: string;
  location: string;
  type: 'command' | 'telemetry' | 'auth' | 'alert';
  status: 'confirmed' | 'delivered' | 'warning';
}

interface ActivityLogViewProps {
  logs: ActivityEntry[];
  onClearLogs?: () => void;
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({ logs }) => {
  const [filterType, setFilterType] = useState<string>('all');

  const filteredLogs = logs.filter((l) => {
    if (filterType === 'all') return true;
    return l.type === filterType;
  });

  return (
    <Panel
      title="Registro de Actividad & Auditoría"
      subtitle="Historial de eventos operativos, comandos remotos despachados y actividad de dispositivos en tiempo real."
      actions={
        <div className="inline-flex rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-0.5">
          {[
            { key: 'all', label: 'Todos' },
            { key: 'command', label: 'Comandos' },
            { key: 'telemetry', label: 'Telemetría' },
            { key: 'alert', label: 'Alertas' }
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilterType(t.key)}
              className={cn(
                'px-2.5 py-1 text-xs font-medium rounded transition-colors',
                filterType === t.key
                  ? 'bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] shadow-xs font-semibold'
                  : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
      padded={false}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[var(--iot-surface-2)]/60 text-[var(--iot-ink-secondary)] uppercase text-[10px] tracking-wider border-b border-[var(--iot-surface-border)] font-semibold">
            <tr>
              <th className="px-4 py-3 font-medium">Hora / Fecha</th>
              <th className="px-4 py-3 font-medium">Dispositivo / Nodo</th>
              <th className="px-4 py-3 font-medium">Evento / Actividad</th>
              <th className="px-4 py-3 font-medium">IP & Ubicación</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--iot-surface-border)]">
            {filteredLogs.map((entry) => (
              <tr
                key={entry.id}
                className="hover:bg-[var(--iot-surface-2)]/50 text-[var(--iot-ink-primary)] transition-colors"
              >
                <td className="px-4 py-3 iot-mono text-xs text-[var(--iot-ink-secondary)] whitespace-nowrap">
                  <Clock className="inline h-3 w-3 mr-1 text-[var(--iot-ink-tertiary)]" />
                  {entry.timestamp}
                </td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-[var(--iot-ink-primary)]">{entry.device}</div>
                  <span className="iot-mono text-[11px] text-[var(--iot-accent-500)]">
                    {entry.chipId}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        entry.type === 'command'
                          ? 'accent'
                          : entry.type === 'telemetry'
                          ? 'success'
                          : 'danger'
                      }
                    >
                      {entry.type === 'command'
                        ? 'COMANDO'
                        : entry.type === 'telemetry'
                        ? 'TELEMETRÍA'
                        : 'ALERTA'}
                    </Badge>
                    <span className="text-[var(--iot-ink-secondary)]">{entry.action}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[var(--iot-ink-primary)]">
                    <Globe className="h-3 w-3 text-[var(--iot-ink-tertiary)]" />
                    <span className="iot-mono text-xs">{entry.ip}</span>
                  </div>
                  <span className="text-[10px] text-[var(--iot-ink-tertiary)] block">
                    {entry.location}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Badge tone={entry.status === 'confirmed' ? 'success' : 'warning'}>
                    {entry.status === 'confirmed' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Confirmado
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3 w-3 mr-1" /> Advertencia
                      </>
                    )}
                  </Badge>
                </td>
              </tr>
            ))}

            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-10 text-[var(--iot-ink-tertiary)]">
                  No hay registros de actividad disponibles para este filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
};
