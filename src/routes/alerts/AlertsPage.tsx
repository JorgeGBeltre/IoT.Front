import React, { useState, useMemo } from 'react';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Filter,
  ShieldAlert,
  ArrowRight,
  Radio,
  Search,
  Check,
  RotateCcw,
  Download,
  AlertCircle,
  HelpCircle,
  Eye
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  DataTable,
  Column,
  EmptyState,
  TextInput,
  cn
} from '../../shared/ui';

export interface AlertItem {
  id: string;
  deviceId: string;
  deviceName: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'TELEMETRY' | 'CONNECTIVITY' | 'GEOFENCE' | 'HARDWARE';
  message: string;
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved';
  timestamp: string;
  acknowledgedBy?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'alt-1',
    deviceId: 'dev-glp-01',
    deviceName: 'Sensor Presión Tanque 1',
    severity: 'warning',
    category: 'TELEMETRY',
    message: 'Presión por debajo del umbral mínimo de seguridad (1.8 bar)',
    status: 'new',
    timestamp: 'Hace 8 minutos'
  },
  {
    id: 'alt-2',
    deviceId: 'dev-gps-104',
    deviceName: 'Camión Cisterna #14',
    severity: 'critical',
    category: 'GEOFENCE',
    message: 'Salida no autorizada de Geocerca: Zona Industrial Caucedo',
    status: 'new',
    timestamp: 'Hace 24 minutos'
  },
  {
    id: 'alt-3',
    deviceId: 'dev-relay-02',
    deviceName: 'Interruptor Cuarto de Bombas',
    severity: 'info',
    category: 'HARDWARE',
    message: 'Reinicio de microcontrolador por perro guardián (Watchdog)',
    status: 'acknowledged',
    acknowledgedBy: 'Ing. Carlos Ortiz',
    timestamp: 'Hace 1 hora'
  },
  {
    id: 'alt-4',
    deviceId: 'dev-weather-09',
    deviceName: 'Estación Meteorológica Norte',
    severity: 'warning',
    category: 'CONNECTIVITY',
    message: 'Pérdida de señal celular GSM por más de 15 minutos',
    status: 'in_progress',
    acknowledgedBy: 'Soporte Nivel 2',
    timestamp: 'Hace 2 horas'
  },
  {
    id: 'alt-5',
    deviceId: 'dev-cold-03',
    deviceName: 'Sensor Cadena de Frío Frigorífico',
    severity: 'critical',
    category: 'TELEMETRY',
    message: 'Temperatura superior al límite (-12°C reportado vs -18°C requerido)',
    status: 'resolved',
    acknowledgedBy: 'Operador Logístico',
    resolvedBy: 'Ing. María Santos',
    resolutionNote: 'Se restableció el compresor secundario de refrigeración.',
    timestamp: 'Hace 5 horas'
  }
];

export const AlertsPage: React.FC = () => {
  const realtimeAlerts = useRealtimeStore((s) => s.alerts);
  const [alerts, setAlerts] = useState<AlertItem[]>(INITIAL_ALERTS);
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'critical' | 'warning' | 'info'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'new' | 'acknowledged' | 'in_progress' | 'resolved'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Sincronizar alertas en tiempo real provenientes de SignalR
  React.useEffect(() => {
    if (!realtimeAlerts || realtimeAlerts.length === 0) return;
    setAlerts((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const newItems: AlertItem[] = [];
      for (const r of realtimeAlerts) {
        if (!existingIds.has(r.id)) {
          newItems.push({
            id: r.id,
            deviceId: r.deviceId,
            deviceName: r.deviceName || r.deviceId,
            severity: r.severity || 'warning',
            category: 'TELEMETRY',
            message: r.message,
            status: 'new',
            timestamp: r.timestamp
          });
        }
      }
      return newItems.length > 0 ? [...newItems, ...prev] : prev;
    });
  }, [realtimeAlerts]);

  // Modal resolution state
  const [resolvingAlert, setResolvingAlert] = useState<AlertItem | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const updateAlertStatus = (id: string, newStatus: AlertItem['status'], note?: string) => {
    setAlerts((prev) =>
      prev.map((a) => {
        if (a.id === id) {
          return {
            ...a,
            status: newStatus,
            acknowledgedBy: newStatus === 'acknowledged' ? 'Operador Actual' : a.acknowledgedBy,
            resolvedBy: newStatus === 'resolved' ? 'Operador Actual' : a.resolvedBy,
            resolutionNote: note || a.resolutionNote
          };
        }
        return a;
      })
    );
  };

  const handleConfirmResolve = () => {
    if (!resolvingAlert) return;
    updateAlertStatus(resolvingAlert.id, 'resolved', resolutionNote.trim() || 'Incidencia atendida y cerrada.');
    setResolvingAlert(null);
    setResolutionNote('');
  };

  // Filtered alerts
  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      const matchSearch =
        a.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.deviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.deviceId.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchSearch) return false;
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      return true;
    });
  }, [alerts, searchQuery, severityFilter, statusFilter]);

  const handleExportCsv = () => {
    const headers = ['ID', 'Dispositivo', 'Severidad', 'Categoría', 'Mensaje', 'Estado', 'Timestamp', 'Resolución'];
    const rows = filteredAlerts.map((a) => [
      `"${a.id}"`,
      `"${a.deviceName} (${a.deviceId})"`,
      `"${a.severity}"`,
      `"${a.category}"`,
      `"${a.message.replace(/"/g, '""')}"`,
      `"${a.status}"`,
      `"${a.timestamp}"`,
      `"${(a.resolutionNote || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `incidentes_alertas_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Statistics KPIs
  const criticalCount = alerts.filter((a) => a.severity === 'critical' && a.status !== 'resolved').length;
  const activeCount = alerts.filter((a) => a.status !== 'resolved').length;
  const newCount = alerts.filter((a) => a.status === 'new').length;
  const resolvedCount = alerts.filter((a) => a.status === 'resolved').length;

  const columns: Column<AlertItem>[] = [
    {
      key: 'severity',
      header: 'Severidad',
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
          <span className="iot-mono text-[10px] text-[var(--iot-text-secondary)]">{a.deviceId}</span>
        </div>
      )
    },
    {
      key: 'message',
      header: 'Descripción del Incidente',
      render: (a) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-[var(--iot-text-primary)] font-medium">{a.message}</span>
          {a.resolutionNote && (
            <span className="text-[11px] text-[var(--iot-success)]">
              Nota de Cierre: {a.resolutionNote}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'time',
      header: 'Antigüedad',
      render: (a) => (
        <div className="flex flex-col text-xs text-[var(--iot-text-secondary)]">
          <span>{a.timestamp}</span>
          {a.acknowledgedBy && (
            <span className="text-[10px] text-[var(--iot-text-tertiary)]">Por: {a.acknowledgedBy}</span>
          )}
        </div>
      )
    },
    {
      key: 'status',
      header: 'Ciclo de Vida',
      render: (a) => {
        const map = {
          new: { text: 'Nueva', tone: 'danger' as const },
          acknowledged: { text: 'Reconocida', tone: 'warning' as const },
          in_progress: { text: 'En Proceso', tone: 'accent' as const },
          resolved: { text: 'Resuelta', tone: 'success' as const }
        };
        const current = map[a.status];
        return <Badge tone={current.tone}>{current.text}</Badge>;
      }
    },
    {
      key: 'actions',
      header: 'Gestión',
      render: (a) => (
        <div className="flex items-center gap-1.5">
          {a.status === 'new' && (
            <Button
              size="sm"
              variant="secondary"
              icon={Check}
              onClick={() => updateAlertStatus(a.id, 'acknowledged')}
            >
              Reconocer
            </Button>
          )}
          {a.status === 'acknowledged' && (
            <Button
              size="sm"
              variant="secondary"
              icon={Clock}
              onClick={() => updateAlertStatus(a.id, 'in_progress')}
            >
              En Proceso
            </Button>
          )}
          {a.status !== 'resolved' && (
            <Button
              size="sm"
              variant="primary"
              icon={CheckCircle2}
              onClick={() => setResolvingAlert(a)}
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
        title="Centro de Alertas & Gestión de Incidentes"
        subtitle="Detección de anomalías en tiempo real, priorización por severidad y ciclo de vida operativo (Nueva → Reconocida → En Proceso → Resuelta)."
        icon={Bell}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={handleExportCsv}
              disabled={filteredAlerts.length === 0}
            >
              Exportar Registro ({filteredAlerts.length})
            </Button>
          </div>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Alertas No Atendidas
            </span>
            <Badge tone="danger">Nuevas</Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-danger)]">{newCount}</span>
            <span className="text-xs text-[var(--iot-text-tertiary)]">Requieren acción inmediata</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Incidentes Críticos
            </span>
            <Badge tone="danger">Peligro</Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-danger)]">{criticalCount}</span>
            <span className="text-xs text-[var(--iot-text-tertiary)]">SLA &lt; 15 min</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              En Tratamiento
            </span>
            <Badge tone="warning">En Proceso</Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-warning)]">
              {alerts.filter((a) => a.status === 'in_progress' || a.status === 'acknowledged').length}
            </span>
            <span className="text-xs text-[var(--iot-text-tertiary)]">Operadores asignados</span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Resueltas Hoy
            </span>
            <Badge tone="success">Al Día</Badge>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-success)]">{resolvedCount}</span>
            <span className="text-xs text-[var(--iot-text-tertiary)]">MTTR Promedio: 18 min</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3.5 shadow-xs">
        <TextInput
          placeholder="Buscar por mensaje, dispositivo o identificador..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          icon={Search}
          className="w-80"
        />

        <div className="flex flex-wrap items-center gap-2">
          {/* Severity selector */}
          <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
            {(['ALL', 'critical', 'warning', 'info'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setSeverityFilter(sev)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  severityFilter === sev
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {sev === 'ALL'
                  ? 'Todas'
                  : sev === 'critical'
                  ? 'Críticas'
                  : sev === 'warning'
                  ? 'Advertencias'
                  : 'Informativas'}
              </button>
            ))}
          </div>

          {/* Status selector */}
          <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
            {(['ALL', 'new', 'acknowledged', 'in_progress', 'resolved'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  statusFilter === st
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {st === 'ALL'
                  ? 'Todos'
                  : st === 'new'
                  ? 'Nuevas'
                  : st === 'acknowledged'
                  ? 'Reconocidas'
                  : st === 'in_progress'
                  ? 'En Curso'
                  : 'Cerradas'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Panel title="Registro de Incidentes y Alarmas" subtitle={`${filteredAlerts.length} alertas encontradas`}>
        <DataTable
          columns={columns}
          rows={filteredAlerts}
          rowKey={(a) => a.id}
          empty={
            <EmptyState
              icon={CheckCircle2}
              title="Sin incidentes que mostrar"
              description="No existen alertas que coincidan con los filtros seleccionados."
            />
          }
        />
      </Panel>

      {/* Resolution Modal */}
      {resolvingAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Cerrar y Resolver Incidente
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Agrega una nota técnica de resolución para mantener la trazabilidad de auditoría de la plataforma.
            </p>

            <div className="my-4 space-y-3 text-xs">
              <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-3">
                <span className="block text-[11px] text-[var(--iot-text-secondary)]">Alerta:</span>
                <span className="font-semibold text-[var(--iot-text-primary)]">{resolvingAlert.message}</span>
                <span className="block mt-1 iot-mono text-[10px] text-[var(--iot-text-tertiary)]">
                  Dispositivo: {resolvingAlert.deviceName}
                </span>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nota de Resolución</span>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Describe la acción correctiva realizada (ej: reemplazo de sensor, reinicio de servicio, ajuste de parámetros)..."
                  className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface)] p-2.5 text-xs text-[var(--iot-text-primary)] outline-none focus:border-[var(--iot-primary)]"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setResolvingAlert(null)}>
                Cancelar
              </Button>
              <Button variant="primary" icon={CheckCircle2} onClick={handleConfirmResolve}>
                Confirmar Resolución
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
