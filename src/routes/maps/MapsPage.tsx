import React, { useState, useMemo } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { FleetMap } from '../../components/FleetMap';
import {
  resolveDeviceCategory,
  formatDeviceCategoryLabel,
  formatOperationalStatusLabel,
  formatRelativeUpdate,
  type DeviceCategoryKey
} from '../../shared/presentation/labels';
import { Map, Search, Clock } from 'lucide-react';
import { PageHeader, Badge, TextInput, LiveDot, cn } from '../../shared/ui';

type CategoryFilterOption = 'ALL' | DeviceCategoryKey;

export const MapsPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Moving' | 'Online' | 'Offline'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterOption>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Devices with GPS capability or known geographic coordinates
  const locatableDevices = useMemo(() => {
    return devices.filter((d) => {
      const hasLivePos = Boolean(positions[d.id]);
      const hasStoredPos = Boolean(
        d.latestPosition &&
          typeof d.latestPosition.latitude === 'number' &&
          typeof d.latestPosition.longitude === 'number'
      );
      const isGpsCapable = resolveDeviceCategory(d.capabilities, d.model) === 'gps';
      return isGpsCapable || hasLivePos || hasStoredPos;
    });
  }, [devices, positions]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locatableDevices.filter((d) => {
      const matchesSearch =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.chipId.toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (categoryFilter !== 'ALL') {
        const cat = resolveDeviceCategory(d.capabilities, d.model);
        if (cat !== categoryFilter) return false;
      }

      if (statusFilter === 'Moving') return d.operationalStatus === 'Moving';
      if (statusFilter === 'Online') return d.operationalStatus === 'Online';
      if (statusFilter === 'Offline') return d.operationalStatus === 'Offline';
      return true;
    });
  }, [locatableDevices, searchQuery, categoryFilter, statusFilter]);

  const movingCount = locatableDevices.filter((d) => d.operationalStatus === 'Moving').length;
  const onlineCount = locatableDevices.filter((d) => d.operationalStatus === 'Online').length;
  const offlineCount = locatableDevices.filter((d) => d.operationalStatus === 'Offline').length;

  const selectedDevice = filteredDevices.find((d) => d.id === selectedDeviceId) ?? null;
  const selectedLivePos = selectedDevice ? positions[selectedDevice.id] : undefined;
  const selectedPersistedPos = selectedDevice?.latestPosition;
  const selectedTimestamp =
    selectedLivePos?.recordedAt ??
    selectedLivePos?.receivedAt ??
    selectedPersistedPos?.recordedAt ??
    selectedDevice?.lastCommunication ??
    null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Mapa de dispositivos"
        subtitle="Ubicación en tiempo real y última posición conocida de sus equipos conectados."
        icon={Map}
      />

      {/* Filter Bar: Search + Category + Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <TextInput
            placeholder="Buscar por nombre o serie..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            icon={Search}
            className="w-60"
          />

          {/* Category Filter */}
          <div className="flex rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
            {(
              [
                { id: 'ALL', label: 'Todas las categorías' },
                { id: 'gps', label: 'Localizadores' },
                { id: 'sensor', label: 'Sensores' },
                { id: 'switch', label: 'Interruptores' }
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  'rounded-lg px-2.5 py-1 font-medium transition-colors',
                  categoryFilter === cat.id
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Connection / Motion Status Filter */}
          <div className="flex rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
            {(['ALL', 'Moving', 'Online', 'Offline'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={cn(
                  'rounded-lg px-2.5 py-1 font-medium transition-colors',
                  statusFilter === filter
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {filter === 'ALL'
                  ? `Todos (${locatableDevices.length})`
                  : filter === 'Moving'
                    ? `En movimiento (${movingCount})`
                    : filter === 'Online'
                      ? `En línea (${onlineCount})`
                      : `Sin conexión (${offlineCount})`}
              </button>
            ))}
          </div>
        </div>

        {/* Live Summary */}
        <div className="hidden xl:flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <LiveDot />
            <span className="text-[var(--iot-text-secondary)]">
              En movimiento:{' '}
              <strong className="iot-tabnum text-[var(--iot-text-primary)]">{movingCount}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--iot-success)]" />
            <span className="text-[var(--iot-text-secondary)]">
              En línea:{' '}
              <strong className="iot-tabnum text-[var(--iot-text-primary)]">{onlineCount}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Map Canvas */}
      <div className="relative overflow-hidden rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface-elevated)] shadow-sm">
        <div className="h-[680px] w-full">
          <FleetMap
            devices={filteredDevices}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectDevice}
            geofences={[]}
          />
        </div>

        {/* Top-Right Summary Card */}
        {selectedDevice && (
          <div className="hidden md:block absolute top-4 right-14 z-20 w-76 rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)]/95 p-4 shadow-xl backdrop-blur-md text-xs">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--iot-border)]">
              <div className="min-w-0">
                <h4 className="truncate font-semibold text-[var(--iot-text-primary)]">
                  {selectedDevice.name}
                </h4>
                <span className="text-[11px] text-[var(--iot-text-secondary)]">
                  {formatDeviceCategoryLabel(selectedDevice.capabilities, selectedDevice.model)}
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
                {selectedDevice.operationalStatus === 'Moving'
                  ? 'En movimiento'
                  : formatOperationalStatusLabel(selectedDevice.operationalStatus)}
              </Badge>
            </div>

            <div className="mt-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Velocidad:</span>
                <span className="iot-tabnum font-bold text-[var(--iot-primary)]">
                  {Math.round(
                    selectedLivePos?.speedKph ??
                      selectedLivePos?.speed ??
                      selectedPersistedPos?.speedKph ??
                      0
                  )}{' '}
                  km/h
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Rumbo:</span>
                <span className="iot-tabnum font-medium text-[var(--iot-text-primary)]">
                  {Math.round(selectedLivePos?.heading ?? selectedPersistedPos?.heading ?? 0)}°
                </span>
              </div>
              {selectedPersistedPos?.satellites != null && (
                <div className="flex justify-between">
                  <span className="text-[var(--iot-text-secondary)]">Satélites:</span>
                  <span className="iot-tabnum text-[var(--iot-text-primary)]">
                    {selectedPersistedPos.satellites}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--iot-text-secondary)]">Coordenadas:</span>
                <span className="iot-tabnum text-[10px] text-[var(--iot-text-secondary)]">
                  {selectedLivePos
                    ? `${selectedLivePos.latitude.toFixed(5)}, ${selectedLivePos.longitude.toFixed(5)}`
                    : selectedPersistedPos
                      ? `${selectedPersistedPos.latitude.toFixed(5)}, ${selectedPersistedPos.longitude.toFixed(5)}`
                      : 'Sin coordenadas reportadas'}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-[var(--iot-border)] text-[11px] text-[var(--iot-text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Actualización:
                </span>
                <span>{formatRelativeUpdate(selectedTimestamp)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
