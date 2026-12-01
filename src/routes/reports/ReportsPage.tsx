import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Filter,
  CheckCircle2,
  FileText,
  Clock,
  Play,
  Mail,
  Plus,
  Trash2,
  Check,
  FileDown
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
  SelectInput,
  cn
} from '../../shared/ui';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { api } from '../../services/api';
import { downloadCsvFile } from '../../shared/utils/csv';

interface ReportTemplate {
  id: string;
  name: string;
  category: 'fleet' | 'telemetry' | 'availability' | 'audit';
  format: 'CSV' | 'XLSX' | 'PDF';
  schedule: 'Manual' | 'Diario (06:00 UTC)' | 'Semanal (Lunes)' | 'Mensual';
  recipients?: string;
  lastGenerated?: string;
}

export const ReportsPage: React.FC = () => {
  const { devices } = useDeviceStore();
  const positions = useRealtimeStore((s) => s.positions);

  const [reports, setReports] = useState<ReportTemplate[]>([
    {
      id: 'rep-fleet',
      name: 'Inventario, Posición y Velocidad de Flota',
      category: 'fleet',
      format: 'CSV',
      schedule: 'Manual',
      lastGenerated: 'Bajo demanda'
    },
    {
      id: 'rep-audit',
      name: 'Bitácora de Eventos y Comandos Operativos',
      category: 'audit',
      format: 'CSV',
      schedule: 'Manual',
      lastGenerated: 'Bajo demanda'
    }
  ]);

  // Generator form
  const [selectedReportType, setSelectedReportType] = useState('telemetry');
  const [selectedFormat, setSelectedFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [timeRange, setTimeRange] = useState('7d');
  const [isGenerating, setIsGenerating] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Scheduled modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [newScheduleName, setNewScheduleName] = useState('');
  const [newScheduleFreq, setNewScheduleFreq] = useState<'Diario (06:00 UTC)' | 'Semanal (Lunes)' | 'Mensual'>('Semanal (Lunes)');
  const [newScheduleEmail, setNewScheduleEmail] = useState('');

  const handleInstantDownload = async () => {
    setIsGenerating(true);
    setDownloadSuccess(false);

    try {
      const baseName = `reporte_${selectedReportType}_${new Date().toISOString().slice(0, 10)}`;
      if (selectedReportType === 'commands' || selectedReportType === 'audit') {
        const events = await api.getEvents({ limit: 500 });
        if (selectedFormat === 'JSON') {
          const blob = new Blob([JSON.stringify(events, null, 2)], {
            type: 'application/json;charset=utf-8;'
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${baseName}.json`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } else {
          const headers = ['Timestamp_UTC', 'Dispositivo', 'ChipId', 'Severidad', 'Tipo', 'Mensaje'];
          const rows = events.map((ev) => [
            ev.timestampUtc || '',
            ev.deviceName || '',
            ev.chipId || '',
            ev.severity || '',
            ev.eventType || '',
            ev.message || ''
          ]);
          downloadCsvFile(`${baseName}.csv`, headers, rows);
        }
      } else {
        const records = devices.map((d) => {
          const pos = positions[d.id] ?? d.latestPosition;
          return {
            timestampUtc: d.lastCommunication || new Date().toISOString(),
            name: d.name,
            chipId: d.chipId,
            model: d.model,
            operationalStatus: d.operationalStatus,
            latitude: pos?.latitude ?? null,
            longitude: pos?.longitude ?? null,
            speedKph: pos?.speedKph ?? pos?.speed ?? null
          };
        });
        if (selectedFormat === 'JSON') {
          const blob = new Blob([JSON.stringify(records, null, 2)], {
            type: 'application/json;charset=utf-8;'
          });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${baseName}.json`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } else {
          const headers = [
            'Timestamp_UTC',
            'Dispositivo',
            'ChipId',
            'Modelo',
            'Estado_Operativo',
            'Latitud',
            'Longitud',
            'Velocidad_Kmh'
          ];
          const rows = records.map((r) => [
            r.timestampUtc,
            r.name,
            r.chipId,
            r.model,
            r.operationalStatus,
            r.latitude ?? '',
            r.longitude ?? '',
            r.speedKph ?? ''
          ]);
          downloadCsvFile(`${baseName}.csv`, headers, rows);
        }
      }
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 4000);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddSchedule = () => {
    if (!newScheduleName.trim()) return;
    const newRep: ReportTemplate = {
      id: `rep_${Date.now()}`,
      name: newScheduleName.trim(),
      category: 'telemetry',
      format: 'CSV',
      schedule: newScheduleFreq,
      recipients: newScheduleEmail.trim() || 'admin@empresa.com',
      lastGenerated: 'Pendiente'
    };
    setReports([newRep, ...reports]);
    setShowScheduleModal(false);
    setNewScheduleName('');
    setNewScheduleEmail('');
  };

  const columns: Column<ReportTemplate>[] = [
    {
      key: 'name',
      header: 'Nombre del Informe',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{r.name}</span>
          <span className="text-[11px] text-[var(--iot-text-secondary)]">ID: {r.id}</span>
        </div>
      )
    },
    {
      key: 'category',
      header: 'Módulo',
      render: (r) => {
        const catMap = {
          fleet: 'GPS & Flotas',
          telemetry: 'Telemetría',
          availability: 'Disponibilidad SLA',
          audit: 'Auditoría & Comandos'
        };
        return <Badge tone="neutral">{catMap[r.category]}</Badge>;
      }
    },
    {
      key: 'schedule',
      header: 'Frecuencia / Envíos',
      render: (r) => (
        <div className="flex flex-col text-xs">
          <span className="font-medium text-[var(--iot-text-primary)]">{r.schedule}</span>
          {r.recipients && (
            <span className="text-[10px] text-[var(--iot-text-tertiary)] flex items-center gap-1">
              <Mail className="h-2.5 w-2.5" />
              {r.recipients}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'format',
      header: 'Formato',
      render: (r) => (
        <Badge tone="accent">
          {r.format}
        </Badge>
      )
    },
    {
      key: 'last',
      header: 'Última Generación',
      render: (r) => (
        <span className="text-xs text-[var(--iot-text-secondary)]">{r.lastGenerated || 'Nunca'}</span>
      )
    },
    {
      key: 'actions',
      header: 'Descarga',
      render: () => (
        <Button size="sm" variant="secondary" icon={Download} onClick={handleInstantDownload}>
          Descargar
        </Button>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Informes & Exportación"
        subtitle="Generación bajo demanda y programación automática de reportes de disponibilidad, telemetría histórica, auditoría y recorridos GPS."
        icon={FileSpreadsheet}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => setShowScheduleModal(true)}
            >
              Programar Informe
            </Button>
          </div>
        }
      />

      {downloadSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 p-3 text-xs text-[var(--iot-success)]">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          <span>El informe se generó y descargó exitosamente en formato CSV.</span>
        </div>
      )}

      {/* Generator Quick Panel */}
      <Panel title="Generador Rápido de Informes" subtitle="Exporta datos agregados inmediatamente">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-[var(--iot-text-secondary)]">Tipo de Reporte</span>
            <SelectInput
              value={selectedReportType}
              onChange={(e) => setSelectedReportType(e.target.value)}
            >
              <option value="telemetry">Telemetría y Métricas Ambientales</option>
              <option value="fleet">Odómetro, Velocidad y Rutas GPS</option>
              <option value="availability">Disponibilidad SLA y Heartbeats</option>
              <option value="commands">Auditoría de Comandos y Operadores</option>
            </SelectInput>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-[var(--iot-text-secondary)]">Ventana Temporal</span>
            <SelectInput value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
              <option value="24h">Últimas 24 Horas</option>
              <option value="7d">Últimos 7 Días</option>
              <option value="30d">Últimos 30 Días</option>
            </SelectInput>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-[var(--iot-text-secondary)]">Formato de Salida</span>
            <SelectInput
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value as 'CSV' | 'JSON')}
            >
              <option value="CSV">Valores Separados por Coma (.CSV)</option>
              <option value="JSON">Estructura JSON Completa (.JSON)</option>
            </SelectInput>
          </label>

          <Button
            variant="primary"
            icon={Download}
            onClick={handleInstantDownload}
            loading={isGenerating}
          >
            Generar y Descargar
          </Button>
        </div>
      </Panel>

      {/* Reports List Panel */}
      <Panel
        title="Plantillas de Informe (Programación en vista previa)"
        subtitle={`${reports.length} plantillas disponibles · La programación automática por correo se almacena localmente`}
        actions={<Badge tone="warning">Programación en vista previa</Badge>}
      >
        <DataTable
          columns={columns}
          rows={reports}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={FileSpreadsheet}
              title="Sin plantillas de informe"
              description="Configura un reporte para descargar información agregada."
            />
          }
        />
      </Panel>

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Programar Envío Recurrente
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Configura la generación automática y el despacho vía email a tu equipo.
            </p>

            <div className="my-4 space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nombre del Informe</span>
                <TextInput
                  placeholder="Ej: Reporte Ejecutivo Semanal de Flotas..."
                  value={newScheduleName}
                  onChange={(e) => setNewScheduleName(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Frecuencia</span>
                <SelectInput
                  value={newScheduleFreq}
                  onChange={(e) => setNewScheduleFreq(e.target.value as any)}
                >
                  <option value="Diario (06:00 UTC)">Diario (06:00 UTC)</option>
                  <option value="Semanal (Lunes)">Semanal (Lunes a primera hora)</option>
                  <option value="Mensual">Mensual (Día 1 de cada mes)</option>
                </SelectInput>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Destinatarios Email</span>
                <TextInput
                  placeholder="analistas@empresa.com, flota@empresa.com"
                  value={newScheduleEmail}
                  onChange={(e) => setNewScheduleEmail(e.target.value)}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowScheduleModal(false)}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={handleAddSchedule} disabled={!newScheduleName.trim()}>
                Guardar Programación
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
