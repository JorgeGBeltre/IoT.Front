import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Search,
  Activity,
  Terminal,
  Key,
  ExternalLink,
  Clock,
  Plus,
  Bluetooth,
  Radio,
  LayoutGrid,
  List,
  Power,
  Navigation,
  Gauge,
  Sliders,
  Download,
  Filter,
  Layers,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useUiStore } from '../../shared/store/uiStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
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
  const { devices, selectDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();
  const {
    openTelemetryDrawer,
    setCredentialsModalOpen,
    setRegisterDeviceModalOpen,
    setBleModalOpen,
    setHttpTcpModalOpen
  } = useUiStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Control local para switch interactivo en tarjetas
  const [commandLoadingId, setCommandLoadingId] = useState<string | null>(null);

  const handleTogglePower = async (e: React.MouseEvent, device: Device) => {
    e.stopPropagation();
    setCommandLoadingId(device.id);
    try {
      const isCurrentlyOn = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
      const targetState = isCurrentlyOn ? 'OFF' : 'ON';
      await api.sendCommand(device.id, 'SET_POWER', targetState);
    } catch (err: any) {
      alert(err?.message || 'Error al despachar comando al dispositivo');
    } finally {
      setCommandLoadingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return devices.filter((d) => {
      const matchQ =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.chipId.toLowerCase().includes(q) ||
        (d.macAddress ?? '').toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q);

      const matchS =
        statusFilter === 'All' ||
        (statusFilter === 'Online' && (d.operationalStatus === 'Online' || d.operationalStatus === 'Moving')) ||
        (statusFilter === 'Offline' && d.operationalStatus === 'Offline') ||
        (statusFilter === 'Degraded' && d.operationalStatus === 'Degraded');

      const caps = (d.capabilities || []).map((c) => c.toLowerCase());
      const matchC =
        categoryFilter === 'All' ||
        (categoryFilter === 'GPS' && caps.some((c) => c.includes('gps') || c.includes('location') || c.includes('accident'))) ||
        (categoryFilter === 'Relay' && caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'))) ||
        (categoryFilter === 'Sensor' && caps.some((c) => c.includes('level') || c.includes('pressure') || c.includes('telemetry')));

      return matchQ && matchS && matchC;
    });
  }, [devices, searchTerm, statusFilter, categoryFilter]);

  const exportCsv = () => {
    const headers = ['ID', 'Nombre', 'ChipID', 'MAC', 'Modelo', 'Fabricante', 'Estado'];
    const rows = filtered.map((d) => [
      d.id,
      `"${d.name.replace(/"/g, '""')}"`,
      d.chipId,
      d.macAddress || '',
      d.model,
      d.manufacturer,
      d.operationalStatus
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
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
          <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">ID: {d.id.slice(0, 8)}</span>
        </div>
      )
    },
    {
      key: 'ids',
      header: 'Identificadores',
      render: (d) => (
        <div className="flex flex-col gap-0.5">
          <span className="iot-mono text-xs text-[var(--iot-ink-primary)]">{d.chipId}</span>
          {d.macAddress && (
            <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">{d.macAddress}</span>
          )}
        </div>
      )
    },
    {
      key: 'hw',
      header: 'Fabricante / Modelo',
      render: (d) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-[var(--iot-ink-primary)]">{d.model}</span>
          <span className="text-[11px] text-[var(--iot-ink-tertiary)]">{d.manufacturer}</span>
        </div>
      )
    },
    {
      key: 'protocol',
      header: 'Protocolo / Transporte',
      render: (d) => {
        const caps = (d.capabilities || []).map((c) => c.toLowerCase());
        const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));
        return (
          <Badge tone="accent">
            {isGps ? 'TCP GPS (R12L-F)' : 'MQTT 5.0'}
          </Badge>
        );
      }
    },
    {
      key: 'status',
      header: 'Estado de Conexión',
      render: (d) => {
        const isOnline = d.operationalStatus === 'Online' || d.operationalStatus === 'Moving';
        return (
          <StatusDot
            tone={isOnline ? 'online' : 'offline'}
            label={d.operationalStatus === 'Moving' ? 'Móvil (GPS)' : isOnline ? 'En línea' : 'Desconectado'}
          />
        );
      }
    },
    {
      key: 'lastComm',
      header: 'Última Comunicación',
      render: (d) => {
        const date = d.lastCommunication ? new Date(d.lastCommunication).toLocaleTimeString() : '—';
        return <span className="text-xs text-[var(--iot-ink-secondary)]">{date}</span>;
      }
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (d) => (
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={ExternalLink}
            onClick={(e) => {
              e.stopPropagation();
              selectDevice(d.id);
              navigate(`/devices/${d.id}`);
            }}
            title="Ver Detalle Integral"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Activity}
            onClick={(e) => {
              e.stopPropagation();
              openTelemetryDrawer(d.id);
            }}
            title="Telemetría en Vivo"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Key}
            onClick={(e) => {
              e.stopPropagation();
              selectDevice(d.id);
              setCredentialsModalOpen(true);
            }}
            title="Credenciales y Tokens"
          />
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de Dispositivos e Inventario"
        subtitle="Administración centralizada de sensores, actuadores y rastreadores GPS multiprotocolo."
        icon={Cpu}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle: Grid (Sonoff style) vs Table */}
            <div className="flex rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-1 text-xs">
              <button
                onClick={() => setViewMode('grid')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                  viewMode === 'grid'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
                title="Vista de Cuadrícula (Sonoff/eWeLink)"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tarjetas</span>
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                  viewMode === 'table'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
                title="Vista de Tabla Técnica"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tabla</span>
              </button>
            </div>

            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={exportCsv}
              title="Exportar inventario filtrado a CSV"
            >
              Exportar CSV
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Bluetooth}
              onClick={() => setBleModalOpen(true)}
              title="Aprovisionamiento Bluetooth BLE para ESP32"
            >
              Vincular BLE
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Radio}
              onClick={() => setHttpTcpModalOpen(true)}
              title="Aprovisionamiento especializado de rastreadores GPS por protocolo TCP y dispositivos HTTP"
            >
              Aprovisionar HTTP / TCP
            </Button>

            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setRegisterDeviceModalOpen(true)}
            >
              Registrar Dispositivo
            </Button>
          </div>
        }
      />

      {/* Barra de Filtros Combinables */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3">
        <div className="flex flex-1 items-center gap-2 min-w-[240px]">
          <TextInput
            icon={Search}
            placeholder="Buscar por nombre, chip ID, MAC o modelo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtro por Categoría */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-[var(--iot-ink-tertiary)] uppercase tracking-wider">Tipo:</span>
            <div className="inline-flex rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-0.5 text-xs">
              {[
                { id: 'All', label: 'Todos' },
                { id: 'Relay', label: 'Relés' },
                { id: 'Sensor', label: 'GLP/Presión' },
                { id: 'GPS', label: 'GPS Flota' }
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCategoryFilter(c.id as CategoryFilter)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    categoryFilter === c.id
                      ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] font-semibold shadow-sm'
                      : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Filtro por Estado de Presencia */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-medium text-[var(--iot-ink-tertiary)] uppercase tracking-wider">Estado:</span>
            <div className="inline-flex rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-0.5 text-xs">
              {[
                { id: 'All', label: 'Todos' },
                { id: 'Online', label: 'En línea' },
                { id: 'Offline', label: 'Fuera de línea' }
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStatusFilter(s.id as StatusFilter)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === s.id
                      ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] font-semibold shadow-sm'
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

      {/* Renderizado Condicional: Cuadrícula Sonoff vs Tabla Técnica */}
      {viewMode === 'grid' ? (
        filtered.length === 0 ? (
          <Panel>
            <EmptyState
              icon={Cpu}
              title="No se encontraron dispositivos"
              description="No hay equipos que coincidan con los filtros de búsqueda o categoría seleccionados."
            />
          </Panel>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((device) => {
              const isOnline = device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
              const caps = (device.capabilities || []).map((c) => c.toLowerCase());
              const isSwitch = caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'));
              const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));
              const isSensor = caps.some((c) => c.includes('level') || c.includes('pressure'));
              const pos = positions[device.id];

              return (
                <div
                  key={device.id}
                  onClick={() => {
                    selectDevice(device.id);
                    navigate(`/devices/${device.id}`);
                  }}
                  className={cn(
                    'group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-[var(--iot-surface)] p-5 shadow-sm transition-all duration-200 hover:border-[var(--iot-primary)]/50 hover:shadow-md',
                    isOnline
                      ? 'border-[var(--iot-border)]'
                      : 'border-[var(--iot-border)] opacity-85'
                  )}
                >
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'flex h-11 w-11 items-center justify-center rounded-xl transition-colors',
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
                      <div className="flex flex-col">
                        <h3 className="line-clamp-1 text-sm font-semibold text-[var(--iot-text-primary)] group-hover:text-[var(--iot-primary)] transition-colors">
                          {device.name}
                        </h3>
                        <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">
                          {device.chipId}
                        </span>
                      </div>
                    </div>

                    {/* Switch interactivo directo si es actuador */}
                    {isSwitch ? (
                      <div onClick={(e) => e.stopPropagation()}>
                        <Switch
                          size="md"
                          checked={isOnline}
                          disabled={!isOnline || commandLoadingId === device.id}
                          loading={commandLoadingId === device.id}
                          onChange={() => handleTogglePower({} as any, device)}
                        />
                      </div>
                    ) : (
                      <span
                        className={cn(
                          'h-2.5 w-2.5 rounded-full ring-2 ring-[var(--iot-surface)]',
                          isOnline ? 'bg-[var(--iot-success)]' : 'bg-[var(--iot-text-tertiary)]'
                        )}
                      />
                    )}
                  </div>

                  {/* Card Metrics & Details */}
                  <div className="mt-4 space-y-2 border-t border-[var(--iot-border)] pt-3 text-xs">
                    <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                      <span>Modelo:</span>
                      <span className="font-medium text-[var(--iot-text-primary)] truncate max-w-[120px]">
                        {device.model}
                      </span>
                    </div>

                    {isGps && (
                      <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                        <span>Velocidad:</span>
                        <span className="iot-mono font-semibold text-[var(--iot-primary)]">
                          {pos?.speed !== undefined ? `${pos.speed} km/h` : '0 km/h'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[var(--iot-text-secondary)]">
                      <span>Último reporte:</span>
                      <span className="text-[11px]">
                        {device.lastCommunication ? new Date(device.lastCommunication).toLocaleTimeString() : 'Sin datos'}
                      </span>
                    </div>
                  </div>

                  {/* Card Bottom Quick Actions */}
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-border)] pt-2.5">
                    <Badge tone={isOnline ? 'success' : 'neutral'}>
                      {isOnline ? 'En línea' : 'Desconectado'}
                    </Badge>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openTelemetryDrawer(device.id)}
                        className="rounded-md p-1 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-surface-secondary)] hover:text-[var(--iot-primary)] transition-colors"
                        title="Telemetría rápida"
                      >
                        <Activity className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          selectDevice(device.id);
                          setCredentialsModalOpen(true);
                        }}
                        className="rounded-md p-1 text-[var(--iot-text-secondary)] hover:bg-[var(--iot-surface-secondary)] hover:text-[var(--iot-primary)] transition-colors"
                        title="Credenciales"
                      >
                        <Key className="h-3.5 w-3.5" />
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
                description="Ajusta los filtros de búsqueda o registra un nuevo equipo."
              />
            }
          />
        </Panel>
      )}
    </div>
  );
};

export default InventoryPage;
