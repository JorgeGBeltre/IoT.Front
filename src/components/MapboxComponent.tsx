import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Device, HistoricalPosition } from '../types';
import { useTheme } from '../shared/theme';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import {
  formatDeviceCategoryLabel,
  formatOperationalStatusLabel,
  formatRelativeUpdate
} from '../shared/presentation/labels';
import { cn } from '../shared/ui';
import {
  Play,
  Pause,
  RotateCcw,
  Layers,
  Crosshair,
  Navigation,
  Clock,
  X,
  Maximize2
} from 'lucide-react';
import { getActiveMapboxToken } from './FleetMap';
import type { GeofenceItem, PlaybackPosition, RouteStop, SignalGap } from './MapComponent';

export const MAP_STYLES: Record<string, { url: string; label: string }> = {
  streets: {
    url: 'mapbox://styles/mapbox/streets-v12',
    label: 'Calles (Estándar)'
  },
  dark: {
    url: 'mapbox://styles/mapbox/dark-v11',
    label: 'Modo oscuro'
  },
  satellite: {
    url: 'mapbox://styles/mapbox/satellite-streets-v12',
    label: 'Satélite HD'
  },
  outdoors: {
    url: 'mapbox://styles/mapbox/outdoors-v12',
    label: 'Relieve'
  },
  light: {
    url: 'mapbox://styles/mapbox/light-v11',
    label: 'Modo claro suave'
  }
};

interface MapboxComponentProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
  geofences?: GeofenceItem[];
  stops?: RouteStop[];
  signalGaps?: SignalGap[];
  playbackPosition?: PlaybackPosition | null;
  isPlaybackActive?: boolean;
  historicalPositions?: HistoricalPosition[];
  onClosePlayback?: () => void;
}

const DEFAULT_CENTER: [number, number] = [-69.9312, 18.4861];

function isLivePosition(device: Device, recordedAt?: string | null): boolean {
  const isOnline =
    device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
  if (!isOnline) return false;
  if (!recordedAt) return true;
  const ageMs = Date.now() - new Date(recordedAt).getTime();
  return Number.isNaN(ageMs) || ageMs <= 5 * 60 * 1000;
}

export const MapboxComponent: React.FC<MapboxComponentProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  trailPoints = [],
  geofences = [],
  playbackPosition = null,
  isPlaybackActive = false,
  historicalPositions = [],
  onClosePlayback
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const playbackMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const hasAutoFittedRef = useRef<boolean>(false);

  const { resolvedTheme } = useTheme();
  const livePositions = useRealtimeStore((s) => s.positions);

  const [selectedStyleKey, setSelectedStyleKey] = useState<string>(() => {
    const stored =
      typeof window !== 'undefined' ? localStorage.getItem('preferred_map_style') : null;
    if (stored && MAP_STYLES[stored]) return stored;
    return resolvedTheme === 'light' ? 'streets' : 'dark';
  });
  const [isFollowMode, setIsFollowMode] = useState<boolean>(false);
  const [inspectorDismissedForId, setInspectorDismissedForId] = useState<string | null>(null);

  // Internal playback state when historicalPositions is passed directly
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackIndex, setPlaybackIndex] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  // Merge live SignalR positions with persisted device.latestPosition
  const resolvedDevices = useMemo(() => {
    return devices
      .map((device) => {
        const live = livePositions[device.id];
        const persisted = device.latestPosition;
        const latitude = live?.latitude ?? persisted?.latitude;
        const longitude = live?.longitude ?? persisted?.longitude;
        if (typeof latitude !== 'number' || typeof longitude !== 'number') {
          return null;
        }
        const speedKph = live?.speedKph ?? live?.speed ?? persisted?.speedKph ?? persisted?.speed ?? 0;
        const heading = live?.heading ?? persisted?.heading ?? 0;
        const recordedAt =
          live?.recordedAt ?? live?.receivedAt ?? persisted?.recordedAt ?? device.lastCommunication ?? null;
        const liveFix = isLivePosition(device, recordedAt);

        return {
          device,
          latitude,
          longitude,
          speedKph: Math.round(speedKph),
          heading: Math.round(heading),
          recordedAt,
          liveFix
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [devices, livePositions]);

  const buildFleetGeoJson = useCallback((): GeoJSON.FeatureCollection<GeoJSON.Point> => {
    return {
      type: 'FeatureCollection',
      features: resolvedDevices.map((entry) => {
        const isOnline =
          entry.device.operationalStatus === 'Online' ||
          entry.device.operationalStatus === 'Moving';
        const isSelected = entry.device.id === selectedDeviceId;
        const statusTone = isSelected
          ? '#498fff'
          : entry.device.operationalStatus === 'Error'
            ? '#f1524b'
            : isOnline
              ? '#61b334'
              : '#94a3b8';

        return {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [entry.longitude, entry.latitude]
          },
          properties: {
            deviceId: entry.device.id,
            name: entry.device.name,
            speedLabel: entry.speedKph > 0 ? `${entry.speedKph} km/h` : entry.device.name,
            statusColor: statusTone,
            isSelected: isSelected ? 1 : 0,
            isLive: entry.liveFix ? 1 : 0
          }
        };
      })
    };
  }, [resolvedDevices, selectedDeviceId]);

  const buildGeofencesGeoJson = useCallback((): GeoJSON.FeatureCollection => {
    const features: GeoJSON.Feature[] = [];
    geofences.forEach((geo) => {
      if (!geo.active) return;
      if (geo.type === 'polygon' && geo.coordinates && geo.coordinates.length >= 3) {
        const ring = geo.coordinates.map(([lat, lng]) => [lng, lat]);
        ring.push([geo.coordinates[0][1], geo.coordinates[0][0]]);
        features.push({
          type: 'Feature',
          properties: { color: geo.color || '#498fff', name: geo.name },
          geometry: { type: 'Polygon', coordinates: [ring] }
        });
      } else if (geo.type === 'circle' && geo.center && geo.radius) {
        // Approximate circle with 48 vertices in degrees
        const [lat, lng] = geo.center;
        const steps = 48;
        const coords: [number, number][] = [];
        const dLat = geo.radius / 111320;
        const dLng = geo.radius / (111320 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
        for (let i = 0; i <= steps; i++) {
          const angle = (i / steps) * Math.PI * 2;
          coords.push([lng + Math.cos(angle) * dLng, lat + Math.sin(angle) * dLat]);
        }
        features.push({
          type: 'Feature',
          properties: { color: geo.color || '#498fff', name: geo.name },
          geometry: { type: 'Polygon', coordinates: [coords] }
        });
      }
    });
    return { type: 'FeatureCollection', features };
  }, [geofences]);

  const setupMapSourcesAndLayers = useCallback(
    (map: mapboxgl.Map) => {
      // 1. Route Trail Layer
      if (!map.getSource('route-trail')) {
        map.addSource('route-trail', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: [] }
          }
        });

        map.addLayer({
          id: 'route-trail-glow',
          type: 'line',
          source: 'route-trail',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#498fff',
            'line-width': 7,
            'line-opacity': 0.35,
            'line-blur': 3
          }
        });

        map.addLayer({
          id: 'route-trail-line',
          type: 'line',
          source: 'route-trail',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#2dadfe',
            'line-width': 3.5,
            'line-opacity': 0.95
          }
        });
      }

      // 2. Geofences Layer
      if (!map.getSource('fleet-geofences')) {
        map.addSource('fleet-geofences', {
          type: 'geojson',
          data: buildGeofencesGeoJson()
        });

        map.addLayer({
          id: 'fleet-geofences-fill',
          type: 'fill',
          source: 'fleet-geofences',
          paint: {
            'fill-color': ['coalesce', ['get', 'color'], '#498fff'],
            'fill-opacity': 0.14
          }
        });

        map.addLayer({
          id: 'fleet-geofences-outline',
          type: 'line',
          source: 'fleet-geofences',
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#498fff'],
            'line-width': 2,
            'line-dasharray': [2, 2]
          }
        });
      }

      // 3. Clustered Devices Source & Layers
      if (!map.getSource('fleet-devices')) {
        map.addSource('fleet-devices', {
          type: 'geojson',
          data: buildFleetGeoJson(),
          cluster: true,
          clusterMaxZoom: 14,
          clusterRadius: 48
        });

        map.addLayer({
          id: 'fleet-clusters-halo',
          type: 'circle',
          source: 'fleet-devices',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': '#498fff',
            'circle-opacity': 0.22,
            'circle-radius': ['step', ['get', 'point_count'], 24, 10, 30, 30, 36]
          }
        });

        map.addLayer({
          id: 'fleet-clusters',
          type: 'circle',
          source: 'fleet-devices',
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': ['step', ['get', 'point_count'], '#498fff', 10, '#2dadfe', 30, '#1d6fe8'],
            'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 30, 27],
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#ffffff'
          }
        });

        map.addLayer({
          id: 'fleet-cluster-count',
          type: 'symbol',
          source: 'fleet-devices',
          filter: ['has', 'point_count'],
          layout: {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
            'text-size': 12
          },
          paint: {
            'text-color': '#ffffff'
          }
        });

        map.addLayer({
          id: 'fleet-unclustered-halo',
          type: 'circle',
          source: 'fleet-devices',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': ['get', 'statusColor'],
            'circle-opacity': ['case', ['==', ['get', 'isSelected'], 1], 0.32, 0.18],
            'circle-radius': ['case', ['==', ['get', 'isSelected'], 1], 20, 14]
          }
        });

        map.addLayer({
          id: 'fleet-unclustered-point',
          type: 'circle',
          source: 'fleet-devices',
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': ['get', 'statusColor'],
            'circle-radius': ['case', ['==', ['get', 'isSelected'], 1], 10, 8],
            'circle-stroke-width': ['case', ['==', ['get', 'isSelected'], 1], 3, 2],
            'circle-stroke-color': '#ffffff'
          }
        });

        map.addLayer({
          id: 'fleet-unclustered-label',
          type: 'symbol',
          source: 'fleet-devices',
          filter: ['!', ['has', 'point_count']],
          layout: {
            'text-field': ['get', 'name'],
            'text-font': ['DIN Offc Pro Medium', 'Arial Unicode MS Bold'],
            'text-size': 11,
            'text-offset': [0, 1.5],
            'text-anchor': 'top',
            'text-optional': true
          },
          paint: {
            'text-color': resolvedTheme === 'dark' ? '#f8fafc' : '#1e293b',
            'text-halo-color': resolvedTheme === 'dark' ? '#0d0d0d' : '#ffffff',
            'text-halo-width': 1.5
          }
        });
      }
    },
    [buildFleetGeoJson, buildGeofencesGeoJson, resolvedTheme]
  );

  // Initialize Map Instance once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const token = getActiveMapboxToken();
    if (!token) return;
    mapboxgl.accessToken = token;

    const initialStyleUrl = MAP_STYLES[selectedStyleKey]?.url || MAP_STYLES.streets.url;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: initialStyleUrl,
      center: DEFAULT_CENTER,
      zoom: 12.2,
      pitch: 20,
      bearing: 0,
      antialias: true,
      attributionControl: false
    });

    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(new mapboxgl.FullscreenControl(), 'top-right');

    map.on('load', () => {
      setupMapSourcesAndLayers(map);
    });

    map.on('style.load', () => {
      setupMapSourcesAndLayers(map);
    });

    map.on('click', 'fleet-clusters', (e) => {
      const features = map.queryRenderedFeatures(e.point, { layers: ['fleet-clusters'] });
      const clusterId = features[0]?.properties?.cluster_id;
      const source = map.getSource('fleet-devices') as mapboxgl.GeoJSONSource | undefined;
      if (!source || clusterId === undefined) return;

      source.getClusterExpansionZoom(clusterId, (err, zoom) => {
        if (err || zoom == null) return;
        const geom = features[0].geometry as GeoJSON.Point;
        map.easeTo({
          center: geom.coordinates as [number, number],
          zoom
        });
      });
    });

    map.on('click', 'fleet-unclustered-point', (e) => {
      const feature = e.features?.[0];
      const deviceId = feature?.properties?.deviceId;
      if (typeof deviceId === 'string') {
        setInspectorDismissedForId(null);
        onSelectDevice(deviceId);
      }
    });

    map.on('mouseenter', 'fleet-clusters', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'fleet-clusters', () => {
      map.getCanvas().style.cursor = '';
    });
    map.on('mouseenter', 'fleet-unclustered-point', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'fleet-unclustered-point', () => {
      map.getCanvas().style.cursor = '';
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [onSelectDevice, setupMapSourcesAndLayers]);

  // Synchronize light/dark theme automatically when using standard themes
  useEffect(() => {
    if (selectedStyleKey === 'streets' || selectedStyleKey === 'dark' || selectedStyleKey === 'light') {
      const nextKey = resolvedTheme === 'light' ? 'streets' : 'dark';
      if (selectedStyleKey !== nextKey) {
        setSelectedStyleKey(nextKey);
        if (mapRef.current) {
          mapRef.current.setStyle(MAP_STYLES[nextKey].url);
        }
      }
    }
  }, [resolvedTheme, selectedStyleKey]);

  const handleStyleChange = (key: string) => {
    setSelectedStyleKey(key);
    if (mapRef.current && MAP_STYLES[key]) {
      mapRef.current.setStyle(MAP_STYLES[key].url);
    }
  };

  // Push GeoJSON updates for devices & geofences without re-creating the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const deviceSource = map.getSource('fleet-devices') as mapboxgl.GeoJSONSource | undefined;
    if (deviceSource) {
      deviceSource.setData(buildFleetGeoJson());
    }

    const geoSource = map.getSource('fleet-geofences') as mapboxgl.GeoJSONSource | undefined;
    if (geoSource) {
      geoSource.setData(buildGeofencesGeoJson());
    }

    // Auto-fit once when devices with coordinates first arrive
    if (!hasAutoFittedRef.current && resolvedDevices.length > 0 && !selectedDeviceId) {
      hasAutoFittedRef.current = true;
      if (resolvedDevices.length === 1) {
        map.easeTo({
          center: [resolvedDevices[0].longitude, resolvedDevices[0].latitude],
          zoom: 14,
          duration: 700
        });
      } else {
        const first: [number, number] = [resolvedDevices[0].longitude, resolvedDevices[0].latitude];
        const bounds = resolvedDevices.reduce(
          (b, d) => b.extend([d.longitude, d.latitude]),
          new mapboxgl.LngLatBounds(first, first)
        );
        map.fitBounds(bounds, { padding: 72, maxZoom: 15, duration: 800 });
      }
    }
  }, [buildFleetGeoJson, buildGeofencesGeoJson, resolvedDevices, selectedDeviceId]);

  const selectedEntry = useMemo(
    () => resolvedDevices.find((d) => d.device.id === selectedDeviceId) ?? null,
    [resolvedDevices, selectedDeviceId]
  );

  // Center on selected device (and follow live updates if follow mode is active)
  const prevSelectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedEntry || !mapRef.current) return;
    const selectionChanged = prevSelectedIdRef.current !== selectedEntry.device.id;
    prevSelectedIdRef.current = selectedEntry.device.id;

    if (selectionChanged) {
      setInspectorDismissedForId(null);
    }

    if (selectionChanged || isFollowMode) {
      mapRef.current.easeTo({
        center: [selectedEntry.longitude, selectedEntry.latitude],
        zoom: Math.max(mapRef.current.getZoom(), 14.5),
        duration: 650
      });
    }
  }, [selectedEntry, isFollowMode]);

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map || resolvedDevices.length === 0) return;
    if (resolvedDevices.length === 1) {
      map.easeTo({
        center: [resolvedDevices[0].longitude, resolvedDevices[0].latitude],
        zoom: 14.5,
        duration: 700
      });
      return;
    }
    const first: [number, number] = [resolvedDevices[0].longitude, resolvedDevices[0].latitude];
    const bounds = resolvedDevices.reduce(
      (b, d) => b.extend([d.longitude, d.latitude]),
      new mapboxgl.LngLatBounds(first, first)
    );
    map.fitBounds(bounds, { padding: 72, maxZoom: 15, duration: 750 });
  };

  // Update historical route trail
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const source = map.getSource('route-trail') as mapboxgl.GeoJSONSource | undefined;
    if (!source) return;

    if (trailPoints.length > 0) {
      const coordinates = trailPoints.map((pt) => [pt[1], pt[0]]);
      source.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates }
      });

      const firstPt = coordinates[0] as [number, number];
      const bounds = coordinates.reduce(
        (b, coord) => b.extend(coord as [number, number]),
        new mapboxgl.LngLatBounds(firstPt, firstPt)
      );
      map.fitBounds(bounds, { padding: 80, maxZoom: 16 });
    } else {
      source.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] }
      });
    }
  }, [trailPoints]);

  // External or internal playback marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activePos =
      playbackPosition ??
      (isPlaybackActive && historicalPositions.length > 0
        ? historicalPositions[playbackIndex]
        : null);

    if (!activePos) {
      if (playbackMarkerRef.current) {
        playbackMarkerRef.current.remove();
        playbackMarkerRef.current = null;
      }
      return;
    }

    if (!playbackMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'fleet-playback-marker';
      el.innerHTML = `
        <div class="playback-vehicle-circle">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <polygon points="12 2 19 21 12 17 5 21" fill="#498fff" stroke="#ffffff" stroke-width="2"/>
          </svg>
        </div>
      `;
      playbackMarkerRef.current = new mapboxgl.Marker({
        element: el,
        anchor: 'center'
      }).addTo(map);
    }

    playbackMarkerRef.current.setLngLat([activePos.longitude, activePos.latitude]);
    const arrowEl = playbackMarkerRef.current
      .getElement()
      .querySelector('.playback-vehicle-circle');
    if (arrowEl) {
      (arrowEl as HTMLElement).style.transform = `rotate(${activePos.heading || 0}deg)`;
    }

    map.easeTo({
      center: [activePos.longitude, activePos.latitude],
      duration: 220
    });

    if (isPlaybackActive && isPlaying && historicalPositions.length > 0) {
      const timer = setTimeout(() => {
        setPlaybackIndex((prev) => {
          if (prev >= historicalPositions.length - 1) {
            setIsPlaying(false);
            return 0;
          }
          return prev + 1;
        });
      }, 500 / playbackSpeed);

      return () => clearTimeout(timer);
    }
  }, [
    playbackPosition,
    isPlaybackActive,
    isPlaying,
    playbackIndex,
    playbackSpeed,
    historicalPositions
  ]);

  const currentPlaybackPos = historicalPositions[playbackIndex];
  const showSelectedCard =
    selectedEntry !== null && inspectorDismissedForId !== selectedEntry.device.id;

  return (
    <div className="map-view-wrapper relative h-full w-full">
      <div
        id="iot-vector-map"
        ref={mapContainerRef}
        style={{ width: '100%', height: '100%' }}
      />

      {/* Top-left floating map controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 px-2.5 py-1.5 backdrop-blur-md shadow-sm">
          <Layers className="h-3.5 w-3.5 text-[var(--iot-primary)] shrink-0" />
          <select
            value={selectedStyleKey}
            onChange={(e) => handleStyleChange(e.target.value)}
            aria-label="Apariencia del mapa"
            className="text-xs bg-transparent text-[var(--iot-ink-primary)] font-medium focus:outline-none cursor-pointer pr-1"
          >
            {Object.entries(MAP_STYLES).map(([key, style]) => (
              <option
                key={key}
                value={key}
                className="bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)]"
              >
                {style.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setIsFollowMode(!isFollowMode)}
          title="Centrar automáticamente en el dispositivo seleccionado"
          className={cn(
            'flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors shadow-sm cursor-pointer',
            isFollowMode
              ? 'border-[color:var(--iot-primary)]/40 bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
              : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
          )}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{isFollowMode ? 'Seguimiento activo' : 'Seguir equipo'}</span>
        </button>

        {resolvedDevices.length > 0 && (
          <button
            type="button"
            onClick={handleFitAll}
            title="Encuadrar todos los dispositivos visibles"
            className="flex items-center gap-1.5 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 px-2.5 py-1.5 text-xs font-medium text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)] backdrop-blur-md shadow-sm cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Encuadrar todos ({resolvedDevices.length})</span>
          </button>
        )}
      </div>

      {/* Interactive Device Info Card (Bottom-Left) */}
      {showSelectedCard && selectedEntry && (
        <div className="absolute bottom-4 left-4 z-10 w-80 max-w-[calc(100%-2rem)] rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 p-4 shadow-xl backdrop-blur-md text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'h-2.5 w-2.5 rounded-full shrink-0',
                    selectedEntry.device.operationalStatus === 'Online' ||
                      selectedEntry.device.operationalStatus === 'Moving'
                      ? 'bg-[var(--iot-success)]'
                      : 'bg-[var(--iot-ink-tertiary)]'
                  )}
                />
                <h4 className="truncate text-sm font-semibold text-[var(--iot-ink-primary)]">
                  {selectedEntry.device.name}
                </h4>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--iot-ink-secondary)]">
                {formatDeviceCategoryLabel(
                  selectedEntry.device.capabilities,
                  selectedEntry.device.model
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInspectorDismissedForId(selectedEntry.device.id)}
              aria-label="Cerrar tarjeta de dispositivo"
              className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold',
                selectedEntry.liveFix
                  ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                  : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
              )}
            >
              {selectedEntry.liveFix ? 'Posición en tiempo real' : 'Última ubicación conocida'}
            </span>
            <span className="inline-flex items-center rounded-full bg-[var(--iot-primary-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--iot-primary)]">
              {selectedEntry.device.operationalStatus === 'Moving'
                ? 'En movimiento'
                : formatOperationalStatusLabel(selectedEntry.device.operationalStatus)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[var(--iot-surface-2)] p-2.5">
            <div>
              <span className="block text-[10px] text-[var(--iot-ink-tertiary)]">Velocidad</span>
              <span className="iot-tabnum font-semibold text-[var(--iot-ink-primary)]">
                {selectedEntry.speedKph} km/h
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-[var(--iot-ink-tertiary)]">Rumbo</span>
              <span className="iot-tabnum inline-flex items-center gap-1 font-semibold text-[var(--iot-ink-primary)]">
                <Navigation
                  className="h-3 w-3 text-[var(--iot-primary)]"
                  style={{ transform: `rotate(${selectedEntry.heading}deg)` }}
                />
                {selectedEntry.heading}°
              </span>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--iot-ink-secondary)]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-[var(--iot-ink-tertiary)]" />
              {formatRelativeUpdate(selectedEntry.recordedAt)}
            </span>
            <span className="iot-tabnum text-[10px] text-[var(--iot-ink-tertiary)]">
              {selectedEntry.latitude.toFixed(5)}, {selectedEntry.longitude.toFixed(5)}
            </span>
          </div>
        </div>
      )}

      {/* Historical Playback Bar */}
      {isPlaybackActive && historicalPositions.length > 0 && (
        <div className="fleet-playback-bar">
          <div className="playback-controls">
            <button
              type="button"
              className="player-btn primary"
              onClick={() => setIsPlaying(!isPlaying)}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>

            <button
              type="button"
              className="player-btn"
              onClick={() => {
                setIsPlaying(false);
                setPlaybackIndex(0);
              }}
              title="Reiniciar recorrido"
            >
              <RotateCcw size={15} />
            </button>

            <div className="speed-toggles">
              {[1, 2, 5, 10].map((s) => (
                <button
                  type="button"
                  key={s}
                  className={`speed-pill ${playbackSpeed === s ? 'active' : ''}`}
                  onClick={() => setPlaybackSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <div className="timeline-container">
            <input
              type="range"
              min="0"
              max={historicalPositions.length - 1}
              value={playbackIndex}
              onChange={(e) => {
                setIsPlaying(false);
                setPlaybackIndex(Number(e.target.value));
              }}
              className="timeline-slider"
            />
            <div className="timeline-labels">
              <span className="iot-tabnum">
                {new Date(historicalPositions[0]?.recordedAt || '').toLocaleTimeString()}
              </span>
              <span className="current-playback-time">
                {currentPlaybackPos && (
                  <>
                    <span className="iot-tabnum">
                      {new Date(currentPlaybackPos.recordedAt).toLocaleTimeString()}
                    </span>
                    <span className="playback-speed iot-tabnum">
                      {Math.round(currentPlaybackPos.speedKph || 0)} km/h
                    </span>
                  </>
                )}
              </span>
              <span className="iot-tabnum">
                {new Date(
                  historicalPositions[historicalPositions.length - 1]?.recordedAt || ''
                ).toLocaleTimeString()}
              </span>
            </div>
          </div>

          {onClosePlayback && (
            <button type="button" className="player-close-btn" onClick={onClosePlayback}>
              ✕
            </button>
          )}
        </div>
      )}

      <style>{`
        .fleet-playback-marker {
          pointer-events: none;
        }
        .playback-vehicle-circle {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--iot-surface-1);
          border: 2px solid var(--iot-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 16px rgba(73, 143, 255, 0.45);
          transition: transform 0.2s ease;
        }
        .fleet-playback-bar {
          position: absolute;
          bottom: 20px;
          left: 50%;
          transform: translateX(-50%);
          width: 620px;
          max-width: 90vw;
          background: var(--iot-surface-1);
          backdrop-filter: blur(16px);
          border: 1px solid var(--iot-surface-border);
          border-radius: 16px;
          padding: 12px 18px;
          display: flex;
          align-items: center;
          gap: 14px;
          z-index: 10;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.15);
        }
        .playback-controls {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .player-btn {
          width: 32px;
          height: 32px;
          border-radius: 10px;
          border: 1px solid var(--iot-surface-border);
          background: var(--iot-surface-2);
          color: var(--iot-ink-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 0.15s ease;
        }
        .player-btn.primary {
          background: var(--iot-primary);
          color: #ffffff;
          border: none;
        }
        .speed-toggles {
          display: flex;
          gap: 3px;
          margin-left: 4px;
        }
        .speed-pill {
          background: var(--iot-surface-2);
          border: 1px solid var(--iot-surface-border);
          color: var(--iot-ink-secondary);
          font-size: 0.7rem;
          font-weight: 600;
          padding: 3px 6px;
          border-radius: 6px;
          cursor: pointer;
        }
        .speed-pill.active {
          background: var(--iot-primary);
          color: #ffffff;
          border-color: var(--iot-primary);
        }
        .timeline-container {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .timeline-slider {
          width: 100%;
          accent-color: var(--iot-primary);
          cursor: pointer;
        }
        .timeline-labels {
          display: flex;
          justify-content: space-between;
          font-size: 0.7rem;
          color: var(--iot-ink-secondary);
        }
        .current-playback-time {
          display: inline-flex;
          align-items: center;
          color: var(--iot-primary);
          font-weight: 600;
        }
        .playback-speed {
          margin-left: 8px;
          padding-left: 8px;
          border-left: 1px solid var(--iot-surface-border);
        }
        .player-close-btn {
          background: none;
          border: none;
          color: var(--iot-ink-tertiary);
          cursor: pointer;
          font-size: 14px;
        }
      `}</style>
    </div>
  );
};

export default MapboxComponent;
