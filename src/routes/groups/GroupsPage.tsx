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

  const [customGroups, setCustomGroups] = useState<DeviceGroup[]>([]);

  const derivedGroups = React.useMemo<DeviceGroup[]>(() => {
    const byModel = new Map<string, number>();
    for (const d of devices) {
      const key = d.model || 'General';
      byModel.set(key, (byModel.get(key) ?? 0) + 1);
    }
    return Array.from(byModel.entries()).map(([model, count], idx) => ({
      id: `auto-grp-${idx}`,
      name: `Flota ${model}`,
      description: 'Agrupación automática derivada del inventario activo',
      site: 'Organización actual',
      deviceCount: count,
      tags: [model, 'Inventario']
    }));
  }, [devices]);

  const groups = [...customGroups, ...derivedGroups];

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

    setCustomGroups([newGroup, ...customGroups]);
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

      <Panel
        title="Grupos Configurados"
        subtitle={`${groups.length} grupos (${derivedGroups.length} derivados del inventario · grupos manuales en vista previa local)`}
        actions={<Badge tone="warning">Vista previa local</Badge>}
      >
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
