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
  Radio
} from 'lucide-react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useUiStore } from '../../shared/store/uiStore';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  StatusDot,
  TextInput,
  cn,
  type Column
} from '../../shared/ui';
import type { Device } from '../../types';

type StatusFilter = 'All' | 'Online' | 'Offline';

export const InventoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { devices, selectDevice } = useDeviceStore();
  const {
    openTelemetryDrawer,
    setCredentialsModalOpen,
    setRegisterDeviceModalOpen,
    setBleModalOpen
  } = useUiStore();

  const [searchTerm, setSearchTerm] = useState('');

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return devices.filter((d) => {
      const matchQ =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.chipId.toLowerCase().includes(q) ||
        (d.macAddress ?? '').toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q);
      const matchS = statusFilter === 'All' || d.operationalStatus === statusFilter;
      return matchQ && matchS;
    });
  }, [devices, searchTerm, statusFilter]);

  const columns: Column<Device>[] = [
    {
      key: 'device',
      header: 'Dispositivo',
      render: (d) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-[var(--iot-ink-primary)]">{d.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
            {d.id.slice(0, 8)}
          </span>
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
          <span className="text-xs text-[var(--iot-ink-primary)]">{d.model}</span>
          <span className="text-[11px] text-[var(--iot-ink-tertiary)]">{d.manufacturer}</span>
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (d) => (
        <StatusDot
          tone={d.operationalStatus === 'Online' ? 'online' : 'offline'}
          label={d.operationalStatus}
        />
      )
    },
    {
      key: 'caps',
      header: 'Capacidades',
      render: (d) => (
        <div className="flex flex-wrap gap-1">
          {d.capabilities && d.capabilities.length > 0 ? (
            d.capabilities.slice(0, 3).map((cap) => (
              <Badge key={cap} tone="neutral">
                {cap}
              </Badge>
            ))
          ) : (
            <span className="text-[11px] text-[var(--iot-ink-tertiary)]">—</span>
          )}
          {d.capabilities && d.capabilities.length > 3 && (
            <Badge tone="neutral">+{d.capabilities.length - 3}</Badge>
          )}
        </div>
      )
    },
    {
      key: 'last',
      header: 'Última comunicación',
      render: (d) => {
        const ts = d.lastCommunication || d.createdAt;
        if (!ts) return <span className="text-[11px] text-[var(--iot-ink-tertiary)]">—</span>;
        return (
          <div className="flex items-center gap-1.5 text-xs text-[var(--iot-ink-secondary)]">
            <Clock className="h-3 w-3" />
            <span>{new Date(ts).toLocaleString()}</span>
          </div>
        );
      }
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '180px',
      render: (d) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={ExternalLink}
            onClick={(e) => {
              e.stopPropagation();
              selectDevice(d.id);
              navigate(`/devices/${d.id}`);
            }}
            title="Detalle"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Activity}
            onClick={(e) => {
              e.stopPropagation();
              openTelemetryDrawer(d.id);
            }}
            title="Telemetría rápida"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Terminal}
            onClick={(e) => {
              e.stopPropagation();
              selectDevice(d.id);
              navigate('/commands');
            }}
            title="Comandos"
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
            title="Credenciales"
          />
        </div>
      )
    }
  ];

  const statusOptions: StatusFilter[] = ['All', 'Online', 'Offline'];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario de dispositivos"
        subtitle="Equipos físicos, identificadores únicos, capacidades declaradas y estado de conectividad."
        icon={Cpu}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <TextInput
              icon={Search}
              placeholder="Buscar por nombre, chip ID o modelo"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="min-w-[260px]"
            />
            <div className="inline-flex overflow-hidden rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]">
              {statusOptions.map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium transition-colors',
                    statusFilter === status
                      ? 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)]'
                      : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]/60'
                  )}
                >
                  {status === 'All' ? 'Todos' : status === 'Online' ? 'En línea' : 'Fuera de línea'}
                </button>
              ))}
            </div>

            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setRegisterDeviceModalOpen(true)}
            >
              Agregar Tracker
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={Bluetooth}
              onClick={() => setBleModalOpen(true)}
              title="Aprovisionamiento Bluetooth BLE para microcontroladores"
            >
              Aprovisionar por BLE
            </Button>
          </div>
        }
      />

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
              title={devices.length === 0 ? 'No hay dispositivos registrados' : 'Sin resultados'}
              description={
                devices.length === 0
                  ? 'Registra tu primer rastreador GPS celular (Seeworld R12 / R11) o aprovisiona un controlador por Bluetooth (BLE).'
                  : 'No se encontraron dispositivos que coincidan con el filtro aplicado.'
              }
              action={
                devices.length === 0 ? (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Plus}
                    onClick={() => setRegisterDeviceModalOpen(true)}
                  >
                    Registrar Tracker
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </Panel>
    </div>
  );
};

