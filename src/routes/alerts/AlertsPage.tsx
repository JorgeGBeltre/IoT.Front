import React, { useState } from 'react';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  ShieldAlert,
  ArrowRight,
  Radio
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  DataTable,
  Column,
  EmptyState
} from '../../shared/ui';

interface AlertItem {
  id: string;
  deviceId: string;
  deviceName: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved';
  timestamp: string;
}

/**
 * Alerts & Events — Centro de gestión de incidentes y alarmas operativas
 * Ciclo de vida: Nueva → Reconocida → En proceso → Resuelta
 */
export const AlertsPage: React.FC = () => {
  const { alerts } = useRealtimeStore();

  const [localAlerts, setLocalAlerts] = useState<AlertItem[]>([
    {
      id: 'alt-1',
      deviceId: 'dev-glp-01',
      deviceName: 'Sensor Presión Tanque 1',
      severity: 'warning',
      message: 'Presión por debajo del umbral mínimo de seguridad (1.8 bar)',
      status: 'new',
      timestamp: 'Hace 10 minutos'
    },
    {
      id: 'alt-2',
      deviceId: 'dev-gps-104',
      deviceName: 'Camión Cisterna #14',
      severity: 'critical',
      message: 'Salida de geocerca permitida: Zona Industrial Norte',
      status: 'acknowledged',
      timestamp: 'Hace 35 minutos'
    },
    {
      id: 'alt-3',
      deviceId: 'dev-relay-02',
      deviceName: 'Interruptor Cuarto de Bombas',
      severity: 'info',
      message: 'Reinicio de dispositivo por watchdog de hardware',
      status: 'resolved',
      timestamp: 'Hace 3 horas'
    }
  ]);

  const updateAlertStatus = (id: string, newStatus: AlertItem['status']) => {
    setLocalAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
  };

  const columns: Column<AlertItem>[] = [
    {
      key: 'severity',
      header: 'Prioridad',
      render: (a) => (
        <Badge
          tone={
            a.severity === 'critical'
              ? 'danger'
              : a.severity === 'warning'
              ? 'warning'
              : 'neutral'
          }
        >
          {a.severity === 'critical'
            ? 'Crítica'
            : a.severity === 'warning'
            ? 'Advertencia'
            : 'Informativa'}
        </Badge>
      )
    },
    {
      key: 'device',
      header: 'Dispositivo / Origen',
      render: (a) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{a.deviceName}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{a.deviceId}</span>
        </div>
      )
    },
    {
      key: 'message',
      header: 'Descripción del Evento',
      render: (a) => (
        <span className="text-xs text-[var(--iot-text-secondary)]">{a.message}</span>
      )
    },
    {
      key: 'time',
      header: 'Fecha / Hora',
      render: (a) => (
        <span className="text-xs text-[var(--iot-text-tertiary)]">{a.timestamp}</span>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (a) => {
        const statusMap = {
          new: { text: 'Nueva', tone: 'danger' as const },
          acknowledged: { text: 'Reconocida', tone: 'warning' as const },
          in_progress: { text: 'En Proceso', tone: 'accent' as const },
          resolved: { text: 'Resuelta', tone: 'success' as const }
        };
        const cur = statusMap[a.status];
        return <Badge tone={cur.tone}>{cur.text}</Badge>;
      }
    },
    {
      key: 'actions',
      header: 'Acción',
      render: (a) => (
        <div className="flex items-center gap-1.5">
          {a.status === 'new' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => updateAlertStatus(a.id, 'acknowledged')}
            >
              Reconocer
            </Button>
          )}
          {a.status === 'acknowledged' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => updateAlertStatus(a.id, 'resolved')}
            >
              Resolver
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Alertas & Eventos"
        subtitle="Monitoreo de anomalías, estado de incidentes y ciclo de vida de resolución."
        icon={Bell}
      />

      <Panel title="Alertas Activas e Incidentes">
        <DataTable
          columns={columns}
          rows={localAlerts}
          rowKey={(a) => a.id}
          empty={
            <EmptyState
              icon={CheckCircle2}
              title="Todo en orden"
              description="No hay alertas pendientes en este espacio de trabajo."
            />
          }
        />
      </Panel>
    </div>
  );
};
