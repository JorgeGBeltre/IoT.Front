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
  StatCard,
  Switch,
  cn
} from '../../shared/ui';
import { Device, HistoricalPosition } from '../../types';
import { apiClient } from '../../shared/api/client';

export const FleetPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions } = useRealtimeStore();

  const [activeTab, setActiveTab] = useState<'live' | 'playback' | 'geofences' | 'fleet'>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Moving' | 'Online' | 'Offline'>('ALL');

  // Geofences state
  const [geofences, setGeofences] = useState<GeofenceItem[]>([]);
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
        `/devices/${targetId}/positions`,
        {
          params: {
            from: fromDate.toISOString(),
            to: toDate.toISOString(),
            limit: 500
          }
        }
      );

      const list = res.data?.positions || [];
      setHistoricalData(list);
      analyzeTrajectoryFeatures(list);
    } catch {
      setHistoricalData([]);
      analyzeTrajectoryFeatures([]);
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
                  placeholder="Buscar unidad, serie o placa..."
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
                        ? 'En ruta'
                        : filter === 'Online'
                        ? 'Detenido'
                        : 'Sin conexión'}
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
                                ? 'En ruta'
                                : d.operationalStatus === 'Online'
                                ? 'En línea'
                                : 'Sin conexión'}
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)]">
                            <span className="iot-mono">{d.chipId}</span>
                            <span className="iot-tabnum font-bold text-[var(--iot-text-primary)]">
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
                      <Gauge className="h-5 w-5 flex-shrink-0 text-[var(--iot-ink-tertiary)]" />
                      <div>
                        <span className="block text-[11px] text-[var(--iot-text-secondary)]">
                          Velocidad Actual
                        </span>
                        <span className="iot-tabnum text-lg font-bold text-[var(--iot-text-primary)]">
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
                      <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
                        {Math.round(
                          positions[selectedDevice.id]?.heading ??
                            selectedDevice.latestPosition?.heading ??
                            0
                        )}°
                      </span>
                    </div>
                  </div>

                  {/* Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Estado</span>
                      <span className="font-semibold text-[var(--iot-success)]">
                        {selectedDevice.operationalStatus !== 'Offline' ? 'Conectado' : 'Sin conexión'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Batería Principal</span>
                      <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
                        {selectedDevice.latestMetrics?.battery_voltage != null
                          ? `${Number(selectedDevice.latestMetrics.battery_voltage).toFixed(1)} V`
                          : selectedDevice.latestMetrics?.vbat != null
                            ? `${Number(selectedDevice.latestMetrics.vbat).toFixed(1)} V`
                            : 'Sin lectura'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Satélites GPS</span>
                      <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
                        {selectedDevice.latestPosition?.satellites != null
                          ? `${selectedDevice.latestPosition.satellites}`
                          : 'Sin lectura'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[var(--iot-border)] p-2.5">
                      <span className="block text-[10px] text-[var(--iot-text-secondary)]">Odómetro Reportado</span>
                      <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
                        {selectedDevice.latestMetrics?.odometer_km != null
                          ? `${Number(selectedDevice.latestMetrics.odometer_km).toLocaleString()} km`
                          : 'Sin lectura'}
                      </span>
                    </div>
                  </div>

                  {/* Coordinates & Location */}
                  <div className="rounded-lg bg-[var(--iot-surface-secondary)] p-2.5 text-[11px]">
                    <span className="block font-medium text-[var(--iot-text-secondary)]">Coordenadas:</span>
                    <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
                      {positions[selectedDevice.id]
                        ? `${positions[selectedDevice.id].latitude.toFixed(6)}, ${positions[selectedDevice.id].longitude.toFixed(6)}`
                        : selectedDevice.latestPosition
                          ? `${selectedDevice.latestPosition.latitude.toFixed(6)}, ${selectedDevice.latestPosition.longitude.toFixed(6)}`
                          : 'Sin coordenadas reportadas'}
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
                        {d.name} — {d.chipId}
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
                    <span className="text-[var(--iot-text-tertiary)]">–</span>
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

          {/* Route Metrics Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Distancia Total" value={routeMetrics.totalKm} unit="km" />
            <StatCard label="Tiempo del Trayecto" value={routeMetrics.durationHours} unit="h" />
            <StatCard label="Velocidad Máxima" value={routeMetrics.maxSpeed} unit="km/h" tone="danger" />
            <StatCard label="Velocidad Promedio" value={routeMetrics.avgSpeed} unit="km/h" />
            <StatCard label="Paradas Realizadas" value={routeStops.length} tone="warning" />
            <StatCard label="Cortes de Señal" value={routeGaps.length} />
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
                  <span className="iot-tabnum text-xs text-[var(--iot-text-secondary)]">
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
                  <span className="iot-tabnum text-xs text-[var(--iot-text-secondary)]">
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
                    <span className="iot-tabnum text-xs font-semibold text-[var(--iot-text-primary)]">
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
            {geofences.length === 0 && (
              <EmptyState
                title="Sin geocercas definidas"
                description="Crea una geocerca para delimitar zonas de control territorial."
              />
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {geofences.map((geo) => (
                <div
                  key={geo.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4"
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
                        <div>Radio de cobertura: <strong className="iot-tabnum text-[var(--iot-text-primary)]">{geo.radius} metros</strong></div>
                      )}
                      {geo.type === 'polygon' && (
                        <div>Vértices: <strong className="iot-tabnum text-[var(--iot-text-primary)]">{geo.coordinates?.length || 4} coordenadas</strong></div>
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
              <EmptyState
                icon={User}
                title="Sin conductores registrados"
                description="La gestión de conductores se habilitará cuando el backend exponga el módulo de flota."
              />
            </Panel>

            {/* Preventative Maintenance Panel */}
            <Panel title="Mantenimiento Preventivo" subtitle="Alertas de odómetro y vencimientos legales">
              <EmptyState
                icon={Wrench}
                title="Sin tareas de mantenimiento"
                description="El mantenimiento preventivo se habilitará cuando el backend exponga el módulo de flota."
              />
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
