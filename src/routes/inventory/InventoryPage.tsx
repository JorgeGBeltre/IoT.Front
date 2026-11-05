import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Search,
  Activity,
  Key,
  ExternalLink,
  Plus,
  Bluetooth,
  LayoutGrid,
  List,
  Power,
  Navigation,
  Gauge,
  Download,
  Pencil,
  Trash2,
  X
} from 'lucide-react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useUiStore } from '../../shared/store/uiStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { mapSwitchChannels } from '../../shared/mappers/switchChannelMapper';
import {
  formatDeviceCategoryLabel,
  formatOperationalStatusLabel,
  formatRelativeUpdate,
  sanitizeUserFacingError
} from '../../shared/presentation/labels';
import { api } from '../../services/api';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  StatusDot,
  TextInput,
  Switch,
  cn,
  type Column
} from '../../shared/ui';
import type { Device } from '../../types';

type StatusFilter = 'All' | 'Online' | 'Offline' | 'Degraded';
type CategoryFilter = 'All' | 'GPS' | 'Relay' | 'Sensor';
type ViewMode = 'grid' | 'table';

export const InventoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { devices, selectDevice, patchDevice, removeDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();
  const {
    openTelemetryDrawer,
    setCredentialsModalOpen,
    setRegisterDeviceModalOpen,
    setBleModalOpen
  } = useUiStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Switch overrides for responsive toggle feedback
  const [commandLoadingId, setCommandLoadingId] = useState<string | null>(null);
  const [powerOverrides, setPowerOverrides] = useState<Record<string, boolean>>({});

  // Edit / Unbind Dialog States
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const [unbindingDevice, setUnbindingDevice] = useState<Device | null>(null);
  const [unbinding, setUnbinding] = useState(false);

  const handleTogglePower = async (device: Device, currentPowerOn: boolean) => {
    const nextState = !currentPowerOn;
    setCommandLoadingId(device.id);
    setPowerOverrides((prev) => ({ ...prev, [device.id]: nextState }));
    try {
      await api.sendCommand(device.id, 'SET_POWER', nextState ? 'ON' : 'OFF');
    } catch (err: unknown) {
      setPowerOverrides((prev) => ({ ...prev, [device.id]: currentPowerOn }));
      alert(sanitizeUserFacingError(err, 'No fue posible enviar la orden al dispositivo.'));
    } finally {
      setCommandLoadingId(null);
    }
  };

  const openEditModal = (device: Device) => {
    setEditingDevice(device);
    setEditName(device.name);
    setEditRoom('');
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDevice || !editName.trim()) return;
    setSavingEdit(true);
    setEditError('');
    try {
      await api.updateDevice(editingDevice.id, {
        name: editName.trim(),
        room: editRoom.trim() ? editRoom.trim() : undefined
      });
      patchDevice(editingDevice.id, { name: editName.trim() });
      setEditingDevice(null);
    } catch (err: unknown) {
      setEditError(sanitizeUserFacingError(err, 'No se pudo actualizar el dispositivo.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmUnbind = async () => {
    if (!unbindingDevice) return;
    setUnbinding(true);
    try {
      await api.unlinkDevice(unbindingDevice.id);
      removeDevice(unbindingDevice.id);
      setUnbindingDevice(null);
    } catch (err: unknown) {
      alert(sanitizeUserFacingError(err, 'No se pudo desvincular el dispositivo.'));
    } finally {
      setUnbinding(false);
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return devices.filter((d) => {
      const matchQ =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.chipId.toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q) ||
        d.manufacturer.toLowerCase().includes(q);

      const matchS =
        statusFilter === 'All' ||
        (statusFilter === 'Online' &&
          (d.operationalStatus === 'Online' || d.operationalStatus === 'Moving')) ||
        (statusFilter === 'Offline' && d.operationalStatus === 'Offline') ||
        (statusFilter === 'Degraded' && d.operationalStatus === 'Degraded');

      const caps = (d.capabilities || []).map((c) => c.toLowerCase());
      const matchC =
        categoryFilter === 'All' ||
        (categoryFilter === 'GPS' &&
          caps.some((c) => c.includes('gps') || c.includes('location') || c.includes('accident'))) ||
        (categoryFilter === 'Relay' &&
          caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'))) ||
        (categoryFilter === 'Sensor' &&
          caps.some((c) => c.includes('level') || c.includes('pressure') || c.includes('telemetry')));

      return matchQ && matchS && matchC;
    });
  }, [devices, searchTerm, statusFilter, categoryFilter]);

  const exportCsv = () => {
    const headers = [
      'ID',
      'Nombre',
      'NumeroDeSerie',
      'IdentificadorRed',
      'Modelo',
      'Fabricante',
      'Estado'
    ];
    const rows = filtered.map((d) => [
      d.id,
      `"${d.name.replace(/"/g, '""')}"`,
      d.chipId,
      d.macAddress || '',
      d.model,
      d.manufacturer,
      formatOperationalStatusLabel(d.operationalStatus)
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `dispositivos_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns: Column<Device>[] = [
    {
      key: 'device',
      header: 'Dispositivo',
      render: (d) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-[var(--iot-ink-primary)]">{d.name}</span>
          <span className="text-[11px] text-[var(--iot-ink-secondary)]">
            {formatDeviceCategoryLabel(d.capabilities, d.model)}
          </span>
        </div>
      )
    },
    {
      key: 'ids',
      header: 'Número de serie',
      render: (d) => (
        <span className="iot-mono text-xs text-[var(--iot-ink-primary)]">{d.chipId}</span>
      )
    },
    {
      key: 'hw',
      header: 'Modelo',
      render: (d) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-[var(--iot-ink-primary)]">{d.model}</span>
          <span className="text-[11px] text-[var(--iot-ink-secondary)]">{d.manufacturer}</span>
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (d) => {
        const isOnline = d.operationalStatus === 'Online' || d.operationalStatus === 'Moving';
        return (
          <StatusDot
            tone={isOnline ? 'online' : 'offline'}
            label={
              d.operationalStatus === 'Moving'
                ? 'En movimiento'
                : formatOperationalStatusLabel(d.operationalStatus)
            }
          />
        );
      }
    },
    {
      key: 'lastComm',
      header: 'Última actividad',
      render: (d) => (
        <span className="iot-tabnum text-xs text-[var(--iot-ink-secondary)]">
          {formatRelativeUpdate(d.lastCommunication)}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (d) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            icon={ExternalLink}
            onClick={() => {
              selectDevice(d.id);
              navigate(`/devices/${d.id}`);
            }}
            title="Ver detalle"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Pencil}
            onClick={() => openEditModal(d)}
            title="Renombrar dispositivo"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Activity}
            onClick={() => openTelemetryDrawer(d.id)}
            title="Mediciones en vivo"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Key}
            onClick={() => {
              selectDevice(d.id);
              setCredentialsModalOpen(true);
            }}
            title="Credenciales"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={() => setUnbindingDevice(d)}
            title="Desvincular dispositivo"
          />
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mis dispositivos"
        subtitle="Gestione sus interruptores inteligentes, sensores y localizadores desde un solo lugar."
        icon={Cpu}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors',
                  viewMode === 'grid'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-xs'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
                title="Vista de tarjetas"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tarjetas</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                  'flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors',
                  viewMode === 'table'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-xs'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
                title="Vista de lista"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lista</span>
              </button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={exportCsv}
              title="Exportar listado a CSV"
            >
              Exportar
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Bluetooth}
              onClick={() => setBleModalOpen(true)}
              title="Asistente guiado para vincular un equipo cercano"
            >
              Vincular equipo
            </Button>

            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setRegisterDeviceModalOpen(true)}
            >
              Agregar por código
            </Button>
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3">
        <div className="flex flex-1 items-center gap-2 min-w-[240px]">
          <TextInput
            icon={Search}
            placeholder="Buscar por nombre, número de serie o modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-[var(--iot-ink-secondary)]">Categoría:</span>
            <div className="inline-flex rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-0.5 text-xs">
              {[
                { id: 'All', label: 'Todos' },
                { id: 'Relay', label: 'Interruptores' },
                { id: 'Sensor', label: 'Sensores' },
                { id: 'GPS', label: 'Localizadores' }
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id as CategoryFilter)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    categoryFilter === c.id
                      ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] font-semibold shadow-xs'
                      : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-[var(--iot-ink-secondary)]">Estado:</span>
            <div className="inline-flex rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-0.5 text-xs">
              {[
                { id: 'All', label: 'Todos' },
                { id: 'Online', label: 'En línea' },
                { id: 'Offline', label: 'Sin conexión' }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStatusFilter(s.id as StatusFilter)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === s.id
                      ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] font-semibold shadow-xs'
                      : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Grid vs Table */}
      {viewMode === 'grid' ? (
        filtered.length === 0 ? (
          <Panel>
            <EmptyState
              icon={Cpu}
              title="No se encontraron dispositivos"
              description="No hay equipos que coincidan con los filtros seleccionados."
            />
          </Panel>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((device) => {
              const isOnline =
                device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
              const caps = (device.capabilities || []).map((c) => c.toLowerCase());
              const isSwitch = caps.some(
                (c) => c.includes('switch') || c.includes('relay') || c.includes('actuator')
              );
              const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));
              const isSensor = caps.some((c) => c.includes('level') || c.includes('pressure'));
              const pos = positions[device.id] ?? device.latestPosition;

              const switchLayout = isSwitch ? mapSwitchChannels(device) : null;
              const derivedPowerOn =
                powerOverrides[device.id] ??
                (switchLayout ? switchLayout.channels.some((ch) => ch.state) : false);

              return (
                <div
                  key={device.id}
                  onClick={() => {
                    selectDevice(device.id);
                    navigate(`/devices/${device.id}`);
                  }}
                  className={cn(
                    'group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-[var(--iot-surface)] p-5 transition-all duration-200 hover:border-[var(--iot-primary)]/50 iot-card-elevated',
                    isOnline ? 'border-[var(--iot-border)]' : 'border-[var(--iot-border)] opacity-85'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors',
                          isOnline
                            ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                            : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)]'
                        )}
                      >
                        {isGps ? (
                          <Navigation className="h-5 w-5" />
                        ) : isSensor ? (
                          <Gauge className="h-5 w-5" />
                        ) : (
                          <Power className="h-5 w-5" />
                        )}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <h3 className="truncate text-sm font-semibold text-[var(--iot-text-primary)] group-hover:text-[var(--iot-primary)] transition-colors">
                          {device.name}
                        </h3>
                        <span className="truncate text-[11px] text-[var(--iot-text-secondary)]">
                          {formatDeviceCategoryLabel(device.capabilities, device.model)}
                        </span>
                      </div>
                    </div>

                    {isSwitch ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Switch
                          size="md"
                          checked={derivedPowerOn}
                          disabled={!isOnline || commandLoadingId === device.id}
                          loading={commandLoadingId === device.id}
                          onChange={() => handleTogglePower(device, derivedPowerOn)}
                        />
                      </div>
                    ) : (
                      <span
                        className={cn(
                          'h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-[var(--iot-surface)]',
                          isOnline ? 'bg-[var(--iot-success)]' : 'bg-[var(--iot-text-tertiary)]'
                        )}
                      />
                    )}
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[var(--iot-border)] pt-3 text-xs">
                    <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                      <span>Modelo:</span>
                      <span className="font-medium text-[var(--iot-text-primary)] truncate max-w-[140px]">
                        {device.model}
                      </span>
                    </div>

                    {isGps && (
                      <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                        <span>Velocidad:</span>
                        <span className="iot-mono iot-tabnum font-semibold text-[var(--iot-primary)]">
                          {Math.round(pos?.speedKph ?? pos?.speed ?? 0)} km/h
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                      <span>Actividad:</span>
                      <span className="iot-tabnum text-[11px]">
                        {formatRelativeUpdate(device.lastCommunication)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-border)] pt-2.5">
                    <Badge tone={isOnline ? 'success' : 'neutral'}>
                      {isOnline ? 'En línea' : 'Sin conexión'}
                    </Badge>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEditModal(device)}
                        className="rounded-lg p-1.5 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-surface-secondary)] hover:text-[var(--iot-primary)] transition-colors"
                        title="Renombrar dispositivo"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openTelemetryDrawer(device.id)}
                        className="rounded-lg p-1.5 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-surface-secondary)] hover:text-[var(--iot-primary)] transition-colors"
                        title="Mediciones en vivo"
                      >
                        <Activity className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setUnbindingDevice(device)}
                        className="rounded-lg p-1.5 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-danger-soft)] hover:text-[var(--iot-danger)] transition-colors"
                        title="Desvincular dispositivo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <Panel padded={false}>
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(d) => d.id}
            onRowClick={(d) => {
              selectDevice(d.id);
              navigate(`/devices/${d.id}`);
            }}
            empty={
              <EmptyState
                icon={Cpu}
                title="No hay dispositivos que coincidan"
                description="Ajuste los filtros de búsqueda o vincule un nuevo equipo."
              />
            }
          />
        </Panel>
      )}

      {/* Rename / Room Edit Modal */}
      {editingDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditingDevice(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
                Editar dispositivo
              </h3>
              <button
                type="button"
                onClick={() => setEditingDevice(null)}
                className="rounded-lg p-1 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-surface-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Personalice el nombre y la habitación o zona donde está instalado este equipo.
            </p>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[var(--iot-text-secondary)]">
                  Nombre del dispositivo
                </label>
                <TextInput
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={120}
                  required
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--iot-text-secondary)]">
                  Habitación o zona (opcional)
                </label>
                <TextInput
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                  placeholder="Ej. Sala principal, Almacén norte, Vehículo 04"
                  maxLength={80}
                />
              </div>

              {editError && (
                <p className="rounded-xl bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setEditingDevice(null)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" loading={savingEdit} disabled={!editName.trim()}>
                  Guardar cambios
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unbind Confirmation Modal */}
      {unbindingDevice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setUnbindingDevice(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              ¿Desvincular «{unbindingDevice.name}»?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--iot-text-secondary)]">
              El equipo dejará de estar asociado a su cuenta y se cerrará su sesión activa. Podrá volver a vincularlo en cualquier momento.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setUnbindingDevice(null)}
                disabled={unbinding}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                icon={Trash2}
                loading={unbinding}
                onClick={handleConfirmUnbind}
              >
                Desvincular equipo
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryPage;
