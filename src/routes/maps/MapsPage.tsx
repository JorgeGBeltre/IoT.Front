import React, { useState, useMemo } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { FleetMap, GeofenceItem } from '../../components/FleetMap';
import {
  Map,
  Layers,
  Radio,
  Compass,
  Eye,
  Filter,
  Search,
  Navigation,
  Activity,
  Gauge,
  Sliders,
  Maximize2
} from 'lucide-react';
import { PageHeader, Panel, Badge, Button, TextInput, cn } from '../../shared/ui';

const SAMPLE_GEOFENCES: GeofenceItem[] = [
  {
    id: 'geo_1',
    name: 'Base Central Logística',
    type: 'circle',
    center: [18.4861, -69.9312],
    radius: 650,
    color: '#3157d5',
    active: true
  },
  {
    id: 'geo_2',
    name: 'Zona Portuaria Caucedo',
    type: 'polygon',
    coordinates: [
      [18.431, -69.64],
      [18.435, -69.625],
      [18.421, -69.62],
      [18.415, -69.638]
    ],
    color: '#10b981',
    active: true
  }
];

/**
 * Maps — Explorador GIS Global
 * Visualización geográfica integral de todos los activos, gateways y perímetros
 */
export const MapsPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();

  const [layerGeofences, setLayerGeofences] = useState(true);
  const [layerTraffic, setLayerTraffic] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Moving' | 'Online' | 'Offline'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // GPS devices only
  const gpsDevices = useMemo(() => {
    return devices.filter((d) =>
      (d.capabilities || []).some(
        (c) =>
          c.toLowerCase().includes('gps') ||
          c.toLowerCase().includes('location') ||
          c.toLowerCase().includes('tracking')
      )
    );
  }, [devices]);

  // Filtered devices based on status and search query
  const filteredDevices = useMemo(() => {
    return gpsDevices.filter((d) => {
      const matchesSearch =
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.chipId.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'Moving') return d.operationalStatus === 'Moving';
      if (statusFilter === 'Online') return d.operationalStatus === 'Online';
      if (statusFilter === 'Offline') return d.operationalStatus === 'Offline';
      return true;
    });
  }, [gpsDevices, searchQuery, statusFilter]);

  const movingCount = gpsDevices.filter((d) => d.operationalStatus === 'Moving').length;
  const onlineCount = gpsDevices.filter((d) => d.operationalStatus === 'Online').length;
  const offlineCount = gpsDevices.filter((d) => d.operationalStatus === 'Offline').length;

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Explorador GIS y Cobertura Territorial"
        subtitle="Monitoreo geográfico integral de todos los activos telemáticos, gateways y perímetros de seguridad."
        icon={Map}
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={layerGeofences ? 'primary' : 'secondary'}
              onClick={() => setLayerGeofences(!layerGeofences)}
              icon={Layers}
            >
              Geocercas demo ({layerGeofences ? 'Visibles' : 'Ocultas'})
            </Button>
          </div>
        }
      />

      {/* Floating GIS Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 shadow-xs">
        <div className="flex items-center gap-2">
          <TextInput
            placeholder="Filtrar unidad o IMEI..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={Search}
            className="w-64"
          />

          <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
            {(['ALL', 'Moving', 'Online', 'Offline'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setStatusFilter(filter)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium transition-colors',
                  statusFilter === filter
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {filter === 'ALL'
                  ? `Todos (${gpsDevices.length})`
                  : filter === 'Moving'
                  ? `En Ruta (${movingCount})`
                  : filter === 'Online'
                  ? `Detenidos (${onlineCount})`
                  : `Offline (${offlineCount})`}
              </button>
            ))}
          </div>
        </div>

        {/* HUD Telemetry KPI */}
        <div className="hidden sm:flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--iot-primary)] animate-pulse" />
            <span className="text-[var(--iot-text-secondary)]">
              En Movimiento: <strong className="text-[var(--iot-text-primary)]">{movingCount}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--iot-success)]" />
            <span className="text-[var(--iot-text-secondary)]">
              Detenidos: <strong className="text-[var(--iot-text-primary)]">{onlineCount}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] shadow-xs">
        <div className="h-[720px] w-full">
          <FleetMap
            devices={filteredDevices}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectDevice}
            geofences={layerGeofences ? SAMPLE_GEOFENCES : []}
          />
        </div>

        {/* Floating Quick Inspector Drawer on Map */}
        {selectedDevice && (
          <div className="absolute top-4 right-4 z-20 w-80 rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)]/95 p-4 shadow-xl backdrop-blur-md text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--iot-border)]">
              <div>
                <h4 className="font-semibold text-[var(--iot-text-primary)]">{selectedDevice.name}</h4>
                <span className="iot-mono text-[10px] text-[var(--iot-text-secondary)]">
                  {selectedDevice.chipId}
                </span>
              </div>
              <Badge
                tone={
                  selectedDevice.operationalStatus === 'Moving'
                    ? 'accent'
                    : selectedDevice.operationalStatus === 'Online'
                    ? 'success'
                    : 'neutral'
                }
              >
                {selectedDevice.operationalStatus}
              </Badge>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Velocidad:</span>
                <span className="iot-mono font-bold text-[var(--iot-primary)]">
                  {Math.round(
                    positions[selectedDevice.id]?.speedKph ??
                      selectedDevice.latestPosition?.speedKph ??
                      0
                  )}{' '}
                  km/h
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Rumbo:</span>
                <span className="iot-mono font-medium text-[var(--iot-text-primary)]">
                  {selectedDevice.latestPosition?.heading ?? 0}°
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Satélites:</span>
                <span className="iot-mono text-[var(--iot-text-primary)]">
                  {selectedDevice.latestPosition?.satellites ?? 12}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Lat / Lng:</span>
                <span className="iot-mono text-[10px] text-[var(--iot-text-secondary)]">
                  {selectedDevice.latestPosition?.latitude.toFixed(4) ?? '18.4861'},{' '}
                  {selectedDevice.latestPosition?.longitude.toFixed(4) ?? '-69.9312'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
