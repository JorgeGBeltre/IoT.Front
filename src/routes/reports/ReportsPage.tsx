import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Filter,
  CheckCircle2,
  FileText,
  Clock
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

interface ReportTemplate {
  id: string;
  name: string;
  category: 'fleet' | 'telemetry' | 'availability' | 'audit';
  format: 'CSV' | 'XLSX' | 'PDF';
  lastGenerated?: string;
}

/**
 * Reports — Centro de Informes y exportación de datos
 */
export const ReportsPage: React.FC = () => {
  const [reports] = useState<ReportTemplate[]>([
    {
      id: 'rep-1',
      name: 'Resumen de Trayectos y Kilometraje Flota',
      category: 'fleet',
      format: 'XLSX',
      lastGenerated: 'Hoy, 08:30'
    },
    {
      id: 'rep-2',
      name: 'Histórico de Presión y Niveles de GLP',
      category: 'telemetry',
      format: 'CSV',
      lastGenerated: 'Ayer, 18:00'
    },
    {
      id: 'rep-3',
      name: 'Disponibilidad y Conectividad SLA',
      category: 'availability',
      format: 'PDF',
      lastGenerated: '2026-10-20'
    },
    {
      id: 'rep-4',
      name: 'Bitácora de Auditoría y Comandos Físicos',
      category: 'audit',
      format: 'CSV',
      lastGenerated: 'Hoy, 14:15'
    }
  ]);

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
          availability: 'Disponibilidad',
          audit: 'Auditoría'
        };
        return <Badge tone="neutral">{catMap[r.category]}</Badge>;
      }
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
      header: 'Exportar',
      render: (r) => (
        <Button size="sm" variant="secondary" icon={Download}>
          Generar
        </Button>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Informes & Exportación"
        subtitle="Generación de reportes de disponibilidad, telemetría histórica, auditoría y trayectorias GPS."
        icon={FileSpreadsheet}
        actions={
          <Button variant="primary" icon={Calendar}>
            Programar Informe
          </Button>
        }
      />

      <Panel title="Informes Preconfigurados">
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
    </div>
  );
};
