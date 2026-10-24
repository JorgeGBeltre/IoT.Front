import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  FleetMap,
  GeofenceItem,
  RouteStop,
  SignalGap,
  PlaybackPosition
} from '../../components/FleetMap';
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
  Maximize2,
  Play,
  Pause,
  RotateCcw,
  FastForward,
  Calendar,
  AlertTriangle,
  Radio,
  User,
  Truck,
  Wrench,
  FileText,
  Plus,
  Compass,
  CheckCircle2,
  XCircle,
  Eye,
  Sliders,
  ChevronRight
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
  SelectInput,
  Switch,
  cn
} from '../../shared/ui';
import { Device, HistoricalPosition } from '../../types';
import { apiClient } from '../../shared/api/client';

// Simulated default geofences for GIS
const INITIAL_GEOFENCES: GeofenceItem[] = [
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
  },
  {
    id: 'geo_3',
    name: 'Zona Restringida Centro Histórico',
    type: 'circle',
    center: [18.472, -69.885],
    radius: 900,
    color: '#ef4444',
    active: true
  }
];

// Mock fleet drivers and maintenance
interface FleetDriver {
  id: string;
  name: string;
  licenseNumber: string;
  phone: string;
  assignedDeviceId?: string;
  status: 'active' | 'on_break' | 'off_duty';
}

const INITIAL_DRIVERS: FleetDriver[] = [
  {
    id: 'drv_1',
    name: 'Carlos Mendoza',
    licenseNumber: 'B2-948210',
    phone: '+1 809-555-0142',
    assignedDeviceId: '',
    status: 'active'
  },
  {
    id: 'drv_2',
    name: 'Miguel Ángel Rivas',
    licenseNumber: 'C1-772911',
    phone: '+1 809-555-0199',
    assignedDeviceId: '',
    status: 'active'
  },
  {
    id: 'drv_3',
    name: 'Roberto Gómez',
    licenseNumber: 'B1-332900',
    phone: '+1 809-555-0184',
    status: 'on_break'
  }
];

interface MaintenanceTask {
  id: string;
  vehicleName: string;
  type: string;
  currentKm: number;
  dueKm: number;
  dueDate: string;
  status: 'ok' | 'due_soon' | 'overdue';
}

const INITIAL_MAINTENANCE: MaintenanceTask[] = [
  {
    id: 'mnt_1',
    vehicleName: 'Camión Distribución 01',
    type: 'Cambio de Aceite & Filtro',
    currentKm: 48200,
    dueKm: 50000,
    dueDate: '2026-11-15',
    status: 'due_soon'
  },
  {
    id: 'mnt_2',
    vehicleName: 'Furgón Logística Norte',
    type: 'Inspección de Pastillas de Freno',
    currentKm: 72150,
    dueKm: 75000,
    dueDate: '2026-12-01',
    status: 'ok'
  },
  {
    id: 'mnt_3',
    vehicleName: 'Van Reparto Urbano',
    type: 'Renovación Póliza de Seguro SOAT',
    currentKm: 31000,
    dueKm: 35000,
    dueDate: '2026-10-30',
    status: 'due_soon'
  }
];

export const FleetPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();

  const [activeTab, setActiveTab] = useState<'live' | 'playback' | 'geofences' | 'fleet'>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Moving' | 'Online' | 'Offline'>('ALL');

  // Geofences state
  const [geofences, setGeofences] = useState<GeofenceItem[]>(INITIAL_GEOFENCES);
  const [showNewGeofenceModal, setShowNewGeofenceModal] = useState(false);
  const [newGeoName, setNewGeoName] = useState('');
  const [newGeoType, setNewGeoType] = useState<'circle' | 'polygon'>('circle');
  const [newGeoRadius, setNewGeoRadius] = useState<number>(500);

  // Playback state
  const [playbackDeviceId, setPlaybackDeviceId] = useState<string>('');
  const [playbackTimeRange, setPlaybackTimeRange] = useState<'today' | 'yesterday' | '24h' | 'custom'>('today');
  const [customFrom, setCustomFrom] = useState<string>(
    new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [customTo, setCustomTo] = useState<string>(
    new Date().toISOString().slice(0, 16)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [historicalData, setHistoricalData] = useState<HistoricalPosition[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Computed Stops and Gaps
  const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
  const [routeGaps, setRouteGaps] = useState<SignalGap[]>([]);

  // Timer ref for playback
  const playbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Filter GPS devices
  const gpsDevices = useMemo(() => {
    return devices.filter((d) =>
      (d.capabilities || []).some(
        (c) =>
          c.toLowerCase().includes('gps') ||
          c.toLowerCase().includes('location') ||
          c.toLowerCase().includes('tracking') ||
          c.toLowerCase().includes('vehicle')
      )
    );
  }, [devices]);

  // Set default selection if none
  useEffect(() => {
    if (!selectedDeviceId && gpsDevices.length > 0) {
      selectDevice(gpsDevices[0].id);
    }
  }, [gpsDevices, selectedDeviceId, selectDevice]);

  // Filtered devices list for Live view
  const filteredVehicles = useMemo(() => {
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

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? gpsDevices[0];

  // Helper to generate simulated route when API is empty or connecting
  const generateSimulatedHistory = (centerLat: number, centerLng: number) => {
    const points: HistoricalPosition[] = [];
    const baseTime = Date.now() - 3600 * 4 * 1000;
    let lat = centerLat;
    let lng = centerLng;
    let heading = 45;

    for (let i = 0; i < 60; i++) {
      const isStopped = i >= 20 && i <= 28; // Simulated stop
      const isSignalGap = i === 40; // Simulated gap
      const step = 0.0018 + (Math.random() - 0.5) * 0.0005;

      if (!isStopped) {
        lat += Math.cos((heading * Math.PI) / 180) * step;
        lng += Math.sin((heading * Math.PI) / 180) * step;
        heading = (heading + (Math.random() - 0.5) * 20 + 360) % 360;
      }

      const timestamp = new Date(baseTime + i * 240 * 1000 + (isSignalGap ? 1200 * 1000 : 0)).toISOString();

      points.push({
        latitude: lat,
        longitude: lng,
        speedKph: isStopped ? 0 : Math.round(35 + Math.random() * 40),
        heading: isStopped ? heading : Math.round(heading),
        recordedAt: timestamp,
        altitudeM: 30,
        satellites: 12,
        isValid: true
      });
    }

    return points;
  };

  // Load Historical Trajectory
  const fetchTrajectory = async () => {
    const targetId = playbackDeviceId || selectedDevice?.id;
    if (!targetId) return;

    setLoadingHistory(true);
    setIsPlaying(false);
    setPlaybackIndex(0);

    try {
      let fromDate = new Date();
      let toDate = new Date();

      if (playbackTimeRange === 'today') {
        fromDate.setHours(0, 0, 0, 0);
      } else if (playbackTimeRange === 'yesterday') {
        fromDate.setDate(fromDate.getDate() - 1);
        fromDate.setHours(0, 0, 0, 0);
        toDate.setDate(toDate.getDate() - 1);
        toDate.setHours(23, 59, 59, 999);
      } else if (playbackTimeRange === '24h') {
        fromDate = new Date(Date.now() - 24 * 3600 * 1000);
      } else {
        fromDate = new Date(customFrom);
        toDate = new Date(customTo);
      }

      const res = await apiClient.get<{ positions: HistoricalPosition[] }>(
        `/devices/${targetId}/telemetry/positions`,
        {
          params: {
            from: fromDate.toISOString(),
            to: toDate.toISOString(),
            limit: 500
          }
        }
      );

      let list = res.data?.positions || [];
      if (list.length === 0) {
        // Fallback to simulated smooth trajectory around device coordinates
        const centerLat = selectedDevice?.latestPosition?.latitude || 18.4861;
        const centerLng = selectedDevice?.latestPosition?.longitude || -69.9312;
        list = generateSimulatedHistory(centerLat, centerLng);
      }

      setHistoricalData(list);
      analyzeTrajectoryFeatures(list);
    } catch {
      // Fallback to simulated smooth trajectory
      const centerLat = selectedDevice?.latestPosition?.latitude || 18.4861;
      const centerLng = selectedDevice?.latestPosition?.longitude || -69.9312;
      const list = generateSimulatedHistory(centerLat, centerLng);
      setHistoricalData(list);
      analyzeTrajectoryFeatures(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  // Detect stops (> 5 min) and gaps (> 15 min) in route
  const analyzeTrajectoryFeatures = (points: HistoricalPosition[]) => {
    const stops: RouteStop[] = [];
    const gaps: SignalGap[] = [];

    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const prevTime = new Date(prev.recordedAt).getTime();
      const currTime = new Date(curr.recordedAt).getTime();
      const diffMinutes = Math.round((currTime - prevTime) / (60 * 1000));

      // Signal gap detection (> 15 minutes between consecutive GPS pings)
      if (diffMinutes > 15) {
        gaps.push({
          id: `gap_${i}`,
          from: [prev.latitude, prev.longitude],
          to: [curr.latitude, curr.longitude],
          durationMinutes: diffMinutes
        });
      }

      // Stop detection (speed 0 for several points)
      if ((curr.speedKph === 0 || curr.speedKph === null) && diffMinutes >= 5) {
        stops.push({
          id: `stop_${i}`,
          latitude: curr.latitude,
          longitude: curr.longitude,
          durationMinutes: diffMinutes,
          arrivedAt: prev.recordedAt,
          departedAt: curr.recordedAt
        });
      }
    }

    setRouteStops(stops);
    setRouteGaps(gaps);
  };

  // Playback timer engine
  useEffect(() => {
    if (isPlaying && historicalData.length > 0) {
      const intervalMs = Math.max(100, Math.round(800 / playbackSpeed));
      playbackTimerRef.current = setInterval(() => {
        setPlaybackIndex((prev) => {
          if (prev >= historicalData.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, intervalMs);
    } else {
      if (playbackTimerRef.current) clearInterval(playbackTimerRef.current);
    }

    return () => {
      if (playbackTimerRef.current) clearInterval(playbackTimerRef.current);
    };
  }, [isPlaying, historicalData.length, playbackSpeed]);

  // Trail Points for Playback or Live
  const trailPoints = useMemo(() => {
    if (activeTab === 'playback') {
      return historicalData.map((p) => [p.latitude, p.longitude] as [number, number]);
    }
    return [];
  }, [activeTab, historicalData]);

  // Current Playback Position Marker
  const currentPlaybackPos: PlaybackPosition | null = useMemo(() => {
    if (activeTab !== 'playback' || historicalData.length === 0) return null;
    const pt = historicalData[playbackIndex];
    if (!pt) return null;
    return {
      latitude: pt.latitude,
      longitude: pt.longitude,
      heading: pt.heading,
      speedKph: pt.speedKph,
      recordedAt: pt.recordedAt
    };
  }, [activeTab, historicalData, playbackIndex]);

  // Distance and metrics calculation
  const routeMetrics = useMemo(() => {
    if (historicalData.length === 0) return { totalKm: 0, maxSpeed: 0, avgSpeed: 0, durationHours: 0 };
    let totalKm = 0;
    let maxSpeed = 0;
    let sumSpeed = 0;

    for (let i = 1; i < historicalData.length; i++) {
      const p1 = historicalData[i - 1];
      const p2 = historicalData[i];
      // Haversine approximate
      const R = 6371; // km
      const dLat = ((p2.latitude - p1.latitude) * Math.PI) / 180;
      const dLon = ((p2.longitude - p1.longitude) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((p1.latitude * Math.PI) / 180) *
          Math.cos((p2.latitude * Math.PI) / 180) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      totalKm += R * c;

      const spd = p2.speedKph || 0;
      if (spd > maxSpeed) maxSpeed = spd;
      sumSpeed += spd;
    }

    const avgSpeed = Math.round(sumSpeed / historicalData.length);
    const firstTime = new Date(historicalData[0].recordedAt).getTime();
    const lastTime = new Date(historicalData[historicalData.length - 1].recordedAt).getTime();
    const durationHours = Math.max(0.1, Number(((lastTime - firstTime) / (3600 * 1000)).toFixed(1)));

    return {
      totalKm: Number(totalKm.toFixed(1)),
      maxSpeed,
      avgSpeed,
      durationHours
    };
  }, [historicalData]);

  // Handle Create Geofence
  const handleCreateGeofence = () => {
    if (!newGeoName.trim()) return;
    const center = selectedDevice?.latestPosition
      ? ([selectedDevice.latestPosition.latitude, selectedDevice.latestPosition.longitude] as [number, number])
      : ([18.4861, -69.9312] as [number, number]);

    const newGeo: GeofenceItem = {
      id: `geo_${Date.now()}`,
      name: newGeoName.trim(),
      type: newGeoType,
      center,
      radius: newGeoRadius,
      color: '#3157d5',
      active: true
    };

    setGeofences((prev) => [newGeo, ...prev]);
    setShowNewGeofenceModal(false);
    setNewGeoName('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="GPS & Gestión de Flotas"
        subtitle="Rastreo satelital en tiempo real, reproducción histórica de trayectorias con detección de paradas, geocercas poligonales y mantenimiento preventivo."
        icon={Navigation}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
              <button
                onClick={() => setActiveTab('live')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'live'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Mapa en Vivo
              </button>
              <button
                onClick={() => {
                  setActiveTab('playback');
                  if (historicalData.length === 0) fetchTrajectory();
                }}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'playback'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Historial de Rutas
              </button>
              <button
                onClick={() => setActiveTab('geofences')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'geofences'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Geocercas ({geofences.length})
              </button>
              <button
                onClick={() => setActiveTab('fleet')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'fleet'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Gestión de Flota
              </button>
            </div>
          </div>
        }
      />

      {/* ========================================================= */}
      {/* TAB 1: LIVE MAP & ASSET TELEMETRY CARD                    */}
      {/* ========================================================= */}
      {activeTab === 'live' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Main Map Box */}
          <div className="lg:col-span-8">
            <Panel padded={false} className="overflow-hidden">
              <div className="relative h-[680px] w-full bg-[var(--iot-surface-secondary)]">
                <FleetMap
                  devices={gpsDevices}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={selectDevice}
                  geofences={geofences}
                />
              </div>
            </Panel>
          </div>

          {/* Right Column: Fleet List & Selected Asset Card */}
          <div className="space-y-4 lg:col-span-4">
            {/* Filter and Search */}
            <Panel title="Activos Satelitales" subtitle={`${filteredVehicles.length} unidades activas`}>
              <div className="space-y-3">
                <TextInput
                  placeholder="Buscar unidad, IMEI o placa..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  icon={Search}
                />
                <div className="flex gap-1">
                  {(['ALL', 'Moving', 'Online', 'Offline'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setStatusFilter(filter)}
                      className={cn(
                        'flex-1 rounded-md py-1 text-[11px] font-medium transition-colors',
                        statusFilter === filter
                          ? 'bg-[var(--iot-surface-secondary)] text-[var(--iot-primary)] font-semibold'
                          : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                      )}
                    >
                      {filter === 'ALL'
                        ? 'Todos'
                        : filter === 'Moving'
                        ? 'En Ruta'
                        : filter === 'Online'
                        ? 'Detenido'
                        : 'Offline'}
                    </button>
                  ))}
                </div>

                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {filteredVehicles.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[var(--iot-text-secondary)]">
                      No se encontraron activos satelitales
                    </div>
                  ) : (
                    filteredVehicles.map((d) => {
                      const isSelected = d.id === selectedDeviceId;
                      const pos = positions[d.id] || d.latestPosition;
                      const speed = pos?.speedKph ?? pos?.speed ?? 0;

                      return (
                        <div
                          key={d.id}
                          onClick={() => selectDevice(d.id)}
                          className={cn(
                            'cursor-pointer rounded-lg border p-2.5 transition-colors',
                            isSelected
                              ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50'
                              : 'border-[var(--iot-border)] bg-[var(--iot-surface)] hover:bg-[var(--iot-surface-secondary)]'
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[var(--iot-text-primary)]">
                              {d.name}
                            </span>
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
                                ? 'En Ruta'
                                : d.operationalStatus === 'Online'
                                ? 'Ignición ON'
                                : 'Offline'}
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                            <span className="iot-mono">{d.chipId}</span>
                            <span className="iot-mono font-bold text-[var(--iot-text-primary)]">
                              {Math.round(speed)} km/h
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </Panel>

            {/* Selected Device Telemetry Card */}
            {selectedDevice && (
              <Panel
                title="Telemetría del Activo"
                subtitle={selectedDevice.name}
                actions={
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={Clock}
                    onClick={() => {
                      setPlaybackDeviceId(selectedDevice.id);
                      setActiveTab('playback');
                      fetchTrajectory();
                    }}
                  >
                    Ver Ruta
                  </Button>
                }
              >
                <div className="space-y-3.5 text-xs">
                  {/* Speed and Heading Gauge */}
                  <div className="flex items-center justify-between rounded-xl bg-[var(--iot-surface-secondary)] p-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--iot-primary)]/10 text-[var(--iot-primary)]">
                        <Gauge className="h-5 w-5" />
                      </div>
                      <div>
                        <span className="block text-[11px] text-[var(--iot-text-secondary)]">
                          Velocidad Actual
                        </span>
                        <span className="iot-mono text-lg font-bold text-[var(--iot-text-primary)]">
                          {Math.round(
                            positions[selectedDevice.id]?.speedKph ??
                              selectedDevice.latestPosition?.speedKph ??
                              0
                          )}{' '}
                          <span className="text-xs font-normal">km/h</span>
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="block text-[11px] text-[var(--iot-text-secondary)]">Rumbo</span>
                      <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
                        {selectedDevice.latestPosition?.heading ?? 0}° NNE
                      </span>
                    </div>
                  </div>

                  {/* Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Ignición</span>
                      <span className="font-semibold text-[var(--iot-success)]">
                        {selectedDevice.operationalStatus !== 'Offline' ? 'Encendida (ON)' : 'Apagada (OFF)'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Batería Principal</span>
                      <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">12.6 V</span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Satélites GPS</span>
                      <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
                        {selectedDevice.latestPosition?.satellites ?? 12} Fijo (3D)
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Odómetro Total</span>
                      <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">48,290 km</span>
                    </div>
                  </div>

                  {/* Coordinates & Location */}
                  <div className="rounded-lg bg-[var(--iot-surface-secondary)] p-2.5 text-[11px]">
                    <span className="block font-medium text-[var(--iot-text-secondary)]">Coordenadas:</span>
                    <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
                      {selectedDevice.latestPosition?.latitude.toFixed(6) ?? '18.486100'},{' '}
                      {selectedDevice.latestPosition?.longitude.toFixed(6) ?? '-69.931200'}
                    </span>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: ROUTE PLAYBACK CONTROLLER                          */}
      {/* ========================================================= */}
      {activeTab === 'playback' && (
        <div className="space-y-4">
          {/* Query Filter Ribbon */}
          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[var(--iot-text-secondary)]">
                  <span>Vehículo:</span>
                  <SelectInput
                    value={playbackDeviceId || selectedDevice?.id || ''}
                    onChange={(e) => setPlaybackDeviceId(e.target.value)}
                    className="w-56"
                  >
                    {gpsDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.chipId}
                      </option>
                    ))}
                  </SelectInput>
                </label>

                <div className="flex items-center gap-1.5 rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
                  {(['today', 'yesterday', '24h', 'custom'] as const).map((range) => (
                    <button
                      key={range}
                      onClick={() => setPlaybackTimeRange(range)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                        playbackTimeRange === range
                          ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] font-semibold shadow-xs'
                          : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                      )}
                    >
                      {range === 'today'
                        ? 'Hoy'
                        : range === 'yesterday'
                        ? 'Ayer'
                        : range === '24h'
                        ? 'Últimas 24h'
                        : 'Personalizado'}
                    </button>
                  ))}
                </div>

                {playbackTimeRange === 'custom' && (
                  <div className="flex items-center gap-2 text-xs">
                    <input
                      type="datetime-local"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="rounded-md border border-[var(--iot-border)] bg-[var(--iot-surface)] px-2 py-1 text-xs"
                    />
                    <span className="text-[var(--iot-text-tertiary)]">→</span>
                    <input
                      type="datetime-local"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="rounded-md border border-[var(--iot-border)] bg-[var(--iot-surface)] px-2 py-1 text-xs"
                    />
                  </div>
                )}
              </div>

              <Button
                variant="primary"
                icon={Search}
                onClick={fetchTrajectory}
                loading={loadingHistory}
              >
                Cargar Recorrido
              </Button>
            </div>
          </Panel>

          {/* Route Metrics Summary Card */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Distancia Total</span>
              <span className="iot-mono text-lg font-bold text-[var(--iot-primary)]">
                {routeMetrics.totalKm} km
              </span>
            </div>
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Tiempo del Trayecto</span>
              <span className="iot-mono text-lg font-bold text-[var(--iot-text-primary)]">
                {routeMetrics.durationHours} h
              </span>
            </div>
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Velocidad Máxima</span>
              <span className="iot-mono text-lg font-bold text-rose-600">
                {routeMetrics.maxSpeed} km/h
              </span>
            </div>
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Velocidad Promedio</span>
              <span className="iot-mono text-lg font-bold text-[var(--iot-text-primary)]">
                {routeMetrics.avgSpeed} km/h
              </span>
            </div>
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Paradas Realizadas</span>
              <span className="iot-mono text-lg font-bold text-amber-600">
                {routeStops.length}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-center">
              <span className="block text-[11px] text-[var(--iot-text-secondary)]">Cortes de Señal</span>
              <span className="iot-mono text-lg font-bold text-[var(--iot-text-secondary)]">
                {routeGaps.length}
              </span>
            </div>
          </div>

          {/* Map Playback Area */}
          <Panel padded={false} className="overflow-hidden">
            <div className="relative h-[560px] w-full bg-[var(--iot-surface-secondary)]">
              <FleetMap
                devices={gpsDevices}
                selectedDeviceId={playbackDeviceId || selectedDeviceId}
                onSelectDevice={selectDevice}
                trailPoints={trailPoints}
                stops={routeStops}
                signalGaps={routeGaps}
                playbackPosition={currentPlaybackPos}
                geofences={geofences}
              />
            </div>

            {/* Playback Control Bar */}
            <div className="border-t border-[var(--iot-border)] bg-[var(--iot-surface)] p-4">
              <div className="flex flex-col gap-3">
                {/* Timeline Scrubber */}
                <div className="flex items-center gap-3">
                  <span className="iot-mono text-xs text-[var(--iot-text-secondary)]">
                    {currentPlaybackPos?.recordedAt
                      ? new Date(currentPlaybackPos.recordedAt).toLocaleTimeString()
                      : '00:00:00'}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, historicalData.length - 1)}
                    value={playbackIndex}
                    onChange={(e) => {
                      setPlaybackIndex(Number(e.target.value));
                      setIsPlaying(false);
                    }}
                    className="h-2 flex-1 cursor-pointer accent-[var(--iot-primary)]"
                  />
                  <span className="iot-mono text-xs text-[var(--iot-text-secondary)]">
                    {historicalData.length > 0
                      ? new Date(historicalData[historicalData.length - 1].recordedAt).toLocaleTimeString()
                      : '00:00:00'}
                  </span>
                </div>

                {/* Controller Action Buttons */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      variant={isPlaying ? 'secondary' : 'primary'}
                      size="sm"
                      icon={isPlaying ? Pause : Play}
                      onClick={() => setIsPlaying(!isPlaying)}
                    >
                      {isPlaying ? 'Pausar' : 'Reproducir'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={RotateCcw}
                      onClick={() => {
                        setPlaybackIndex(0);
                        setIsPlaying(false);
                      }}
                    >
                      Reiniciar
                    </Button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="iot-mono text-xs font-semibold text-[var(--iot-text-primary)]">
                      {Math.round(currentPlaybackPos?.speedKph ?? 0)} km/h
                    </span>
                    <span className="text-[var(--iot-border)]">|</span>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-[var(--iot-text-secondary)]">Velocidad:</span>
                      {[1, 2, 5, 10].map((spd) => (
                        <button
                          key={spd}
                          onClick={() => setPlaybackSpeed(spd)}
                          className={cn(
                            'rounded px-2 py-0.5 text-xs font-semibold transition-colors',
                            playbackSpeed === spd
                              ? 'bg-[var(--iot-primary)] text-white'
                              : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                          )}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: GEOFENCES MANAGEMENT                               */}
      {/* ========================================================= */}
      {activeTab === 'geofences' && (
        <div className="space-y-6">
          <Panel
            title="Perímetros de Seguridad & Geocercas"
            subtitle="Define zonas de control territorial. Recibe alertas automáticas por entrada no autorizada o desvío de corredor."
            actions={
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => setShowNewGeofenceModal(true)}
              >
                Crear Geocerca
              </Button>
            }
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {geofences.map((geo) => (
                <div
                  key={geo.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: geo.color || '#3157d5' }}
                        />
                        <h4 className="text-sm font-semibold text-[var(--iot-text-primary)]">
                          {geo.name}
                        </h4>
                      </div>
                      <Badge tone={geo.type === 'circle' ? 'accent' : 'neutral'}>
                        {geo.type === 'circle' ? 'Circular' : 'Poligonal'}
                      </Badge>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-[var(--iot-text-secondary)]">
                      {geo.type === 'circle' && (
                        <div>Radio de cobertura: <strong className="text-[var(--iot-text-primary)]">{geo.radius} metros</strong></div>
                      )}
                      {geo.type === 'polygon' && (
                        <div>Vértices: <strong className="text-[var(--iot-text-primary)]">{geo.coordinates?.length || 4} coordenadas</strong></div>
                      )}
                      <div>Regla: Disparar en Entrada y Salida</div>
                      <div>Horario: 24/7 (Continuo)</div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-border)] pt-3">
                    <span className="text-xs text-[var(--iot-text-secondary)]">
                      {geo.active ? 'Monitoreo activo' : 'Inactiva'}
                    </span>
                    <Switch
                      checked={!!geo.active}
                      onChange={(checked) => {
                        setGeofences((prev) =>
                          prev.map((g) => (g.id === geo.id ? { ...g, active: checked } : g))
                        );
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: FLEET, DRIVERS & MAINTENANCE                       */}
      {/* ========================================================= */}
      {activeTab === 'fleet' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Drivers Panel */}
            <Panel title="Conductores Registrados" subtitle="Operadores habilitados y asignación de activos">
              <div className="divide-y divide-[var(--iot-border)]">
                {INITIAL_DRIVERS.map((driver) => (
                  <div key={driver.id} className="flex items-center justify-between py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--iot-surface-secondary)] text-[var(--iot-text-primary)]">
                        <User className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-[var(--iot-text-primary)]">
                          {driver.name}
                        </span>
                        <span className="block text-[11px] text-[var(--iot-text-secondary)]">
                          Lic: {driver.licenseNumber} · {driver.phone}
                        </span>
                      </div>
                    </div>
                    <Badge tone={driver.status === 'active' ? 'success' : 'neutral'}>
                      {driver.status === 'active' ? 'En Turno' : 'Descanso'}
                    </Badge>
                  </div>
                ))}
              </div>
            </Panel>

            {/* Preventative Maintenance Panel */}
            <Panel title="Mantenimiento Preventivo" subtitle="Alertas de odómetro y vencimientos legales">
              <div className="space-y-3">
                {INITIAL_MAINTENANCE.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--iot-text-primary)]">
                        {task.vehicleName}
                      </span>
                      <Badge tone={task.status === 'due_soon' ? 'warning' : 'success'}>
                        {task.status === 'due_soon' ? 'Próximo a Vencer' : 'Al Día'}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                      <span>{task.type}</span>
                      <span>Fecha límite: {task.dueDate}</span>
                    </div>
                    {/* Km Progress Bar */}
                    <div className="mt-2">
                      <div className="flex justify-between text-[10px] text-[var(--iot-text-tertiary)]">
                        <span>Actual: {task.currentKm.toLocaleString()} km</span>
                        <span>Límite: {task.dueKm.toLocaleString()} km</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-[var(--iot-surface-secondary)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--iot-primary)]"
                          style={{ width: `${Math.min(100, (task.currentKm / task.dueKm) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* New Geofence Modal */}
      {showNewGeofenceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Crear Nueva Geocerca
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Establece un perímetro geográfico centrado en la posición de la unidad seleccionada.
            </p>

            <div className="my-4 space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nombre del Perímetro</span>
                <TextInput
                  placeholder="Ej: Zona Norte, Almacén San Cristóbal..."
                  value={newGeoName}
                  onChange={(e) => setNewGeoName(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Geometría</span>
                <SelectInput
                  value={newGeoType}
                  onChange={(e) => setNewGeoType(e.target.value as 'circle' | 'polygon')}
                >
                  <option value="circle">Circular (Radio métrico)</option>
                  <option value="polygon">Poligonal (Área libre)</option>
                </SelectInput>
              </label>

              {newGeoType === 'circle' && (
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-[var(--iot-text-secondary)]">Radio: {newGeoRadius} m</span>
                  <input
                    type="range"
                    min={100}
                    max={5000}
                    step={100}
                    value={newGeoRadius}
                    onChange={(e) => setNewGeoRadius(Number(e.target.value))}
                    className="accent-[var(--iot-primary)]"
                  />
                </label>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowNewGeofenceModal(false)}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={handleCreateGeofence} disabled={!newGeoName.trim()}>
                Guardar Geocerca
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
