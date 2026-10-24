import React, { useState, useMemo } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  Activity,
  Power,
  RotateCcw,
  Sliders,
  Zap,
  Radio,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Navigation,
  Gauge,
  Thermometer,
  Layers,
  Search,
  Filter,
  Flame,
  Droplets,
  Timer,
  LayoutGrid,
  Building,
  Plus
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  EmptyState,
  TextInput,
  Switch,
  cn
} from '../../shared/ui';
import type { Device } from '../../types';
import { SonoffSwitchCard } from '../../components/SonoffSwitchCard';
import { mapSwitchChannels } from '../../shared/mappers/switchChannelMapper';

/**
 * G1. Live Monitoring & Control Panel — Experiencia Sonoff / eWeLink / iHost (UI.md §5 G1)
 *
 * Incluye:
 * - Automapper de canales (1 canal vs 2 o más como Sonoff Dual/4CH o Vera Smart)
 * - Vista compacta con switch toggle directo en la tarjeta cuando no está seleccionada
 * - Vista táctil al seleccionar con botón físico redondeado grande (index.html)
 * - Agrupación por Zonas/Salas (Quadro Elettrico, Esterno, Cucina, Salotto, etc.)
 */
export const MonitoringPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { isConnected } = useRealtimeStore();

  const [search, setSearch] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'relays' | 'sensors' | 'gps'>('all');

  // Group devices by rooms/zones (iHost inspired)
  const roomGroups = useMemo(() => {
    const map: Record<string, Device[]> = {
      'Quadro Elettrico (Principal)': [],
      'Zona Operativa & Control': [],
      'Almacenamiento GLP & Gas': [],
      'Flota & GPS': []
    };

    devices.forEach((d) => {
      const caps = (d.capabilities || []).map((c) => c.toLowerCase());
      const group = d.groupName || '';

      if (group) {
        if (!map[group]) map[group] = [];
        map[group].push(d);
      } else if (caps.some((c) => c.includes('relay') || c.includes('switch'))) {
        map['Quadro Elettrico (Principal)'].push(d);
      } else if (caps.some((c) => c.includes('pressure') || c.includes('level'))) {
        map['Almacenamiento GLP & Gas'].push(d);
      } else if (caps.some((c) => c.includes('gps') || c.includes('vehicle'))) {
        map['Flota & GPS'].push(d);
      } else {
        map['Zona Operativa & Control'].push(d);
      }
    });

    return map;
  }, [devices]);

  // Filter devices reactively
  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.chipId.toLowerCase().includes(q) ||
        d.model.toLowerCase().includes(q);

      const caps = (d.capabilities || []).map((c) => c.toLowerCase());
      const isRelay = caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('actuator'));
      const isSensor = caps.some((c) => c.includes('level') || c.includes('pressure') || c.includes('telemetry'));
      const isGps = caps.some((c) => c.includes('gps') || c.includes('accident'));

      if (selectedCategory === 'relays' && !isRelay) return false;
      if (selectedCategory === 'sensors' && !isSensor) return false;
      if (selectedCategory === 'gps' && !isGps) return false;

      if (selectedRoom !== 'ALL') {
        const belongsToRoom = roomGroups[selectedRoom]?.some((rd) => rd.id === d.id);
        if (!belongsToRoom) return false;
      }

      return matchesQ;
    });
  }, [devices, search, selectedCategory, selectedRoom, roomGroups]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Monitoring & Control Remoto"
        subtitle="Supervisión en tiempo real organizada por Salas y Zonas. Conmutadores táctiles estilo Sonoff / eWeLink con automapper de canales (1 vs 2+ canales) y conmutación con 1 clic."
        icon={Activity}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={isConnected ? 'success' : 'warning'}>
              {isConnected ? 'SignalR: En Vivo' : 'Reconectando...'}
            </Badge>
          </div>
        }
      />

      {/* Control Bar: Búsqueda, Filtro de Categoría y Salas */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 shadow-xs">
        <div className="flex flex-1 items-center gap-2 min-w-[220px]">
          <TextInput
            icon={Search}
            placeholder="Buscar dispositivo o relé..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Room / Zone Pills (iHost style) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSelectedRoom('ALL')}
            className={cn(
              'rounded-lg px-2.5 py-1 text-xs font-semibold transition-all',
              selectedRoom === 'ALL'
                ? 'bg-[var(--iot-primary)] text-white shadow-xs'
                : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
            )}
          >
            Todas las Salas ({devices.length})
          </button>
          {Object.entries(roomGroups).map(([room, list]) => {
            if (list.length === 0) return null;
            return (
              <button
                key={room}
                onClick={() => setSelectedRoom(room)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                  selectedRoom === room
                    ? 'bg-[var(--iot-primary)] text-white shadow-xs'
                    : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                {room.split(' ')[0]} ({list.length})
              </button>
            );
          })}
        </div>
      </div>

      {filteredDevices.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Activity}
            title="Sin dispositivos en esta categoría o sala"
            description="No hay equipos registrados que coincidan con los filtros seleccionados."
          />
        </Panel>
      ) : (
        /* Render Devices grouped or filtered */
        <div className="space-y-6">
          {selectedRoom === 'ALL' ? (
            Object.entries(roomGroups).map(([roomName, roomDevices]) => {
              const visibleInRoom = roomDevices.filter((d) =>
                filteredDevices.some((fd) => fd.id === d.id)
              );
              if (visibleInRoom.length === 0) return null;

              return (
                <div key={roomName} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--iot-border)]/60 pb-2">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-[var(--iot-primary)]" />
                      <h3 className="text-sm font-bold text-[var(--iot-text-primary)]">
                        {roomName}
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--iot-text-secondary)]">
                      {visibleInRoom.length} dispositivo(s)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {visibleInRoom.map((device) => (
                      <SonoffSwitchCard
                        key={device.id}
                        device={device}
                        isSelected={selectedDeviceId === device.id}
                        onSelect={selectDevice}
                      />
                    ))}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredDevices.map((device) => (
                <SonoffSwitchCard
                  key={device.id}
                  device={device}
                  isSelected={selectedDeviceId === device.id}
                  onSelect={selectDevice}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
