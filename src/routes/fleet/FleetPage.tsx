import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { FleetMap } from '../../components/FleetMap';
import {
  Navigation,
  MapPin,
  Clock,
  Gauge,
  Layers,
  Search,
  Filter,
  Shield,
  Activity,
  Maximize2
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  TextInput,
  DataTable,
  Column,
  EmptyState,
  cn
} from '../../shared/ui';

/**
 * GPS & Fleet Management — Flotas, vehículos, trayectorias y geocercas
 * Inspiración visual Fligo / Wialon
 */
export const FleetPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions, isConnected } = useRealtimeStore();

  const [activeTab, setActiveTab] = useState<'map' | 'vehicles' | 'geofences'>('map');
  const [searchQuery, setSearchQuery] = useState('');

  // Dispositivos con capacidades GPS o de seguimiento
  const gpsDevices = devices.filter((d) =>
    (d.capabilities || []).some((c) =>
      c.toLowerCase().includes('gps') ||
      c.toLowerCase().includes('location') ||
      c.toLowerCase().includes('accident')
    )
  );

  const filtered = gpsDevices.filter(
    (d) =>
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.chipId.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const columns: Column<any>[] = [
    {
      key: 'name',
      header: 'Vehículo / Unidad',
      render: (d) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{d.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{d.chipId}</span>
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado Operativo',
      render: (d) => (
        <Badge
          tone={
            d.operationalStatus === 'Moving'
              ? 'accent'
              : d.operationalStatus === 'Online'
              ? 'success'
              : 'neutral'
          }
        >
          {d.operationalStatus === 'Moving'
            ? 'En Movimiento'
            : d.operationalStatus === 'Online'
            ? 'Detenido con Ignición'
            : 'Desconectado'}
        </Badge>
      )
    },
    {
      key: 'speed',
      header: 'Velocidad',
      render: (d) => {
        const pos = positions[d.id];
        return (
          <span className="iot-mono font-medium">
            {pos?.speed !== undefined ? `${pos.speed} km/h` : '0 km/h'}
          </span>
        );
      }
    },
    {
      key: 'lastComm',
      header: 'Última Transmisión',
      render: (d) => {
        const date = d.lastCommunicationAt ? new Date(d.lastCommunicationAt).toLocaleTimeString() : '—';
        return <span className="text-xs text-[var(--iot-text-secondary)]">{date}</span>;
      }
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="GPS & Gestión de Flotas"
        subtitle="Rastreo satelital en tiempo real, telemetría vehicular avanzada y control de flotas."
        icon={Navigation}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
              <button
                onClick={() => setActiveTab('map')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'map'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Mapa en Vivo
              </button>
              <button
                onClick={() => setActiveTab('vehicles')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'vehicles'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Unidades ({gpsDevices.length})
              </button>
            </div>
          </div>
        }
      />

      {activeTab === 'map' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <div className="lg:col-span-3">
            <Panel padded={false} className="overflow-hidden">
              <div className="relative h-[640px] w-full bg-[var(--iot-surface-secondary)]">
                <FleetMap
                  devices={gpsDevices}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={selectDevice}
                />
              </div>
            </Panel>
          </div>

          <div className="space-y-4">
            <Panel title="Activos de la Flota">
              <TextInput
                placeholder="Filtrar por unidad o IMEI..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                icon={Search}
                className="mb-3"
              />
              <div className="max-h-[500px] space-y-2 overflow-y-auto">
                {filtered.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--iot-text-secondary)]">
                    No se encontraron activos GPS
                  </div>
                ) : (
                  filtered.map((d) => {
                    const isSelected = d.id === selectedDeviceId;
                    const pos = positions[d.id];
                    return (
                      <div
                        key={d.id}
                        onClick={() => selectDevice(d.id)}
                        className={cn(
                          'cursor-pointer rounded-lg border p-3 transition-colors',
                          isSelected
                            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50'
                            : 'border-[var(--iot-border)] bg-[var(--iot-surface)] hover:bg-[var(--iot-surface-secondary)]'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--iot-text-primary)]">
                            {d.name}
                          </span>
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full',
                              d.operationalStatus === 'Moving'
                                ? 'bg-[var(--iot-primary)]'
                                : d.operationalStatus === 'Online'
                                ? 'bg-[var(--iot-success)]'
                                : 'bg-[var(--iot-text-tertiary)]'
                            )}
                          />
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                          <span className="iot-mono">{d.chipId}</span>
                          <span className="iot-mono font-medium">
                            {pos?.speed !== undefined ? `${pos.speed} km/h` : '0 km/h'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>
          </div>
        </div>
      ) : (
        <Panel title="Inventario de Activos Vehiculares">
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            empty={
              <EmptyState
                icon={Navigation}
                title="Sin dispositivos GPS registrados"
                description="No existen rastreadores configurados en este tenant. Usa el asistente de registro para añadir uno."
              />
            }
          />
        </Panel>
      )}
    </div>
  );
};
