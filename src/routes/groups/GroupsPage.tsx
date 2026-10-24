import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import {
  FolderTree,
  Plus,
  Building,
  Layers,
  Tag,
  Cpu,
  MoreVertical,
  Edit,
  Trash2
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

interface DeviceGroup {
  id: string;
  name: string;
  description: string;
  site: string;
  deviceCount: number;
  tags: string[];
}

/**
 * Device Groups — Agrupación, sitios, plantas y etiquetas
 */
export const GroupsPage: React.FC = () => {
  const { devices } = useDeviceStore();

  const [groups, setGroups] = useState<DeviceGroup[]>([
    {
      id: 'grp-1',
      name: 'Flota Distribución Norte',
      description: 'Vehículos de transporte y logística para zona norte',
      site: 'Terminal Central',
      deviceCount: 6,
      tags: ['GPS', 'Rastreo', 'Transporte']
    },
    {
      id: 'grp-2',
      name: 'Sensores de Gas GLP',
      description: 'Monitoreo de presión y nivel en tanques estacionarios',
      site: 'Planta Envasadora',
      deviceCount: 4,
      tags: ['GLP', 'Telemetría', 'Seguridad']
    },
    {
      id: 'grp-3',
      name: 'Actuadores y Bombas',
      description: 'Conmutadores para sistemas de riego y bombeo',
      site: 'Sucursal Este',
      deviceCount: 2,
      tags: ['Relay', 'ESP32', 'Control']
    }
  ]);

  const columns: Column<DeviceGroup>[] = [
    {
      key: 'name',
      header: 'Grupo / Conjunto',
      render: (g) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{g.name}</span>
          <span className="text-xs text-[var(--iot-text-secondary)]">{g.description}</span>
        </div>
      )
    },
    {
      key: 'site',
      header: 'Sitio / Ubicación',
      render: (g) => (
        <div className="flex items-center gap-1.5 text-xs text-[var(--iot-text-primary)]">
          <Building className="h-3.5 w-3.5 text-[var(--iot-text-tertiary)]" />
          <span>{g.site}</span>
        </div>
      )
    },
    {
      key: 'devices',
      header: 'Dispositivos',
      render: (g) => (
        <div className="flex items-center gap-1.5 text-xs">
          <Cpu className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
          <span className="iot-mono font-medium">{g.deviceCount} asignados</span>
        </div>
      )
    },
    {
      key: 'tags',
      header: 'Etiquetas',
      render: (g) => (
        <div className="flex flex-wrap gap-1">
          {g.tags.map((t) => (
            <span
              key={t}
              className="rounded bg-[var(--iot-surface-secondary)] px-2 py-0.5 text-[10px] font-medium text-[var(--iot-text-secondary)]"
            >
              #{t}
            </span>
          ))}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grupos de Dispositivos & Sitios"
        subtitle="Organización jerárquica por sucursales, plantas industriales y etiquetas personalizadas."
        icon={FolderTree}
        actions={
          <Button variant="primary" icon={Plus}>
            Crear Grupo
          </Button>
        }
      />

      <Panel title="Grupos Configurados">
        <DataTable
          columns={columns}
          rows={groups}
          rowKey={(g) => g.id}
          empty={
            <EmptyState
              icon={FolderTree}
              title="Sin grupos de dispositivos"
              description="Agrupa tus equipos para asignar reglas masivas, geocercas o permisos específicos."
            />
          }
        />
      </Panel>
    </div>
  );
};
