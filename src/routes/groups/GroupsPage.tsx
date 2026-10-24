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
  Trash2,
  Send,
  CheckCircle2,
  Users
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

export interface DeviceGroup {
  id: string;
  name: string;
  description: string;
  site: string;
  deviceCount: number;
  tags: string[];
}

export const GroupsPage: React.FC = () => {
  const { devices } = useDeviceStore();

  const [groups, setGroups] = useState<DeviceGroup[]>([
    {
      id: 'grp-1',
      name: 'Flota Distribución Norte',
      description: 'Vehículos de transporte y logística para zona norte',
      site: 'Terminal Central Caucedo',
      deviceCount: 6,
      tags: ['GPS', 'Rastreo', 'Transporte']
    },
    {
      id: 'grp-2',
      name: 'Sensores de Gas GLP',
      description: 'Monitoreo de presión y nivel en tanques estacionarios',
      site: 'Planta Envasadora San Cristóbal',
      deviceCount: 4,
      tags: ['GLP', 'Telemetría', 'Seguridad']
    },
    {
      id: 'grp-3',
      name: 'Actuadores y Bombas Hidráulicas',
      description: 'Conmutadores para sistemas de riego y bombeo',
      site: 'Sucursal Este Santiago',
      deviceCount: 2,
      tags: ['Relay', 'ESP32', 'Control']
    }
  ]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupSite, setGroupSite] = useState('');
  const [groupTags, setGroupTags] = useState('');

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;

    const tagsArray = groupTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const newGroup: DeviceGroup = {
      id: `grp-${Date.now()}`,
      name: groupName.trim(),
      description: groupDescription.trim() || 'Sin descripción',
      site: groupSite.trim() || 'Sede Principal',
      deviceCount: 0,
      tags: tagsArray.length > 0 ? tagsArray : ['General']
    };

    setGroups([newGroup, ...groups]);
    setShowCreateModal(false);
    setGroupName('');
    setGroupDescription('');
    setGroupSite('');
    setGroupTags('');
  };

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
      header: 'Dispositivos Asignados',
      render: (g) => (
        <div className="flex items-center gap-1.5 text-xs">
          <Cpu className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
          <span className="iot-mono font-medium">{g.deviceCount} dispositivos</span>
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
        subtitle="Organización jerárquica por sucursales, plantas industriales y etiquetas personalizadas para despacho masivo."
        icon={FolderTree}
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setShowCreateModal(true)}>
            Crear Grupo
          </Button>
        }
      />

      <Panel title="Grupos Configurados" subtitle={`${groups.length} grupos creados`}>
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

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Crear Nuevo Grupo de Dispositivos
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Organiza dispositivos por planta, proyecto o tipo para gestionar configuraciones comunes.
            </p>

            <form onSubmit={handleCreateGroup} className="my-4 space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nombre del Grupo</span>
                <TextInput
                  placeholder="Ej: Bombas Subterráneas Sector B..."
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Descripción</span>
                <TextInput
                  placeholder="Finalidad del grupo u objetivo..."
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Sitio / Planta</span>
                <TextInput
                  placeholder="Ej: Planta Central Santiago..."
                  value={groupSite}
                  onChange={(e) => setGroupSite(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Etiquetas (separadas por coma)</span>
                <TextInput
                  placeholder="Relay, Bomba, Control, Crítico"
                  value={groupTags}
                  onChange={(e) => setGroupTags(e.target.value)}
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                  Cancelar
                </Button>
                <Button variant="primary" type="submit">
                  Guardar Grupo
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
