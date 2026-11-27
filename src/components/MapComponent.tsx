import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Device } from '../types';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import {
  formatDeviceCategoryLabel,
  formatOperationalStatusLabel,
  formatRelativeUpdate
} from '../shared/presentation/labels';
import { Clock, Maximize2, Navigation, X } from 'lucide-react';
import { cn } from '../shared/ui';

export interface GeofenceItem {
  id: string;
  name: string;
  type: 'circle' | 'polygon';
  center?: [number, number]; // [lat, lng]
  radius?: number; // meters
  coordinates?: [number, number][]; // [[lat, lng], ...]
  color?: string;
  active?: boolean;
}

export interface RouteStop {
  id: string;
  latitude: number;
  longitude: number;
  durationMinutes: number;
  arrivedAt: string;
  departedAt: string;
}

export interface SignalGap {
  id: string;
  from: [number, number];
  to: [number, number];
  durationMinutes: number;
}

export interface PlaybackPosition {
  latitude: number;
  longitude: number;
  heading?: number | null;
  speedKph?: number | null;
  recordedAt?: string;
}

interface MapComponentProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
  geofences?: GeofenceItem[];
  stops?: RouteStop[];
  signalGaps?: SignalGap[];
  playbackPosition?: PlaybackPosition | null;
}

export const MapComponent: React.FC<MapComponentProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  trailPoints = [],
  geofences = [],
  stops = [],
  signalGaps = [],
  playbackPosition = null
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const geofenceLayersRef = useRef<L.Layer[]>([]);
  const stopMarkersRef = useRef<L.CircleMarker[]>([]);
  const gapPolylinesRef = useRef<L.Polyline[]>([]);
  const playbackMarkerRef = useRef<L.Marker | null>(null);

  const livePositions = useRealtimeStore((s) => s.positions);
  const [zoomLevel, setZoomLevel] = useState<number>(13);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  const resolvedDevices = useMemo(() => {
    return devices
      .map((device) => {
        const live = livePositions[device.id];
        const persisted = device.latestPosition;
        const latitude = live?.latitude ?? persisted?.latitude;
        const longitude = live?.longitude ?? persisted?.longitude;
        if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;

        const speedKph = Math.round(
          live?.speedKph ?? live?.speed ?? persisted?.speedKph ?? persisted?.speed ?? 0
        );
        const heading = Math.round(live?.heading ?? persisted?.heading ?? 0);
        const recordedAt =
          live?.recordedAt ?? live?.receivedAt ?? persisted?.recordedAt ?? device.lastCommunication ?? null;
        const isOnline =
          device.operationalStatus === 'Online' || device.operationalStatus === 'Moving';
        const ageMs = recordedAt ? Date.now() - new Date(recordedAt).getTime() : 0;
        const liveFix = isOnline && (Number.isNaN(ageMs) || ageMs <= 5 * 60 * 1000);

        return {
          device,
          latitude,
          longitude,
          speedKph,
          heading,
          recordedAt,
          liveFix
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [devices, livePositions]);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [18.4861, -69.9312],
      zoom: 13,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    markersLayerRef.current = group;

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Spatial clustering + individual markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Cluster nearby points when zoom <= 14
    const shouldCluster = zoomLevel <= 14 && resolvedDevices.length > 1;
    const cellDeg = shouldCluster ? 360 / Math.pow(2, zoomLevel + 2.4) : 0;

    type Bucket = {
      items: typeof resolvedDevices;
      sumLat: number;
      sumLng: number;
    };
    const buckets = new Map<string, Bucket>();

    resolvedDevices.forEach((entry) => {
      const key = shouldCluster
        ? `${Math.floor(entry.latitude / cellDeg)}:${Math.floor(entry.longitude / cellDeg)}`
        : entry.device.id;
      const existing = buckets.get(key);
      if (existing) {
        existing.items.push(entry);
        existing.sumLat += entry.latitude;
        existing.sumLng += entry.longitude;
      } else {
        buckets.set(key, {
          items: [entry],
          sumLat: entry.latitude,
          sumLng: entry.longitude
        });
      }
    });

    buckets.forEach((bucket) => {
      if (bucket.items.length > 1) {
        const centerLat = bucket.sumLat / bucket.items.length;
        const centerLng = bucket.sumLng / bucket.items.length;
        const clusterIcon = L.divIcon({
          className: 'custom-leaflet-cluster',
          html: `<div class="iot-cluster-pin"><span>${bucket.items.length}</span></div>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20]
        });

        L.marker([centerLat, centerLng], { icon: clusterIcon })
          .addTo(group)
          .on('click', () => {
            map.flyTo([centerLat, centerLng], Math.min(18, zoomLevel + 2), { duration: 0.6 });
          });
        return;
      }

      const item = bucket.items[0];
      const isSelected = item.device.id === selectedDeviceId;
      const isOnline =
        item.device.operationalStatus === 'Online' ||
        item.device.operationalStatus === 'Moving';
      const fill = isSelected ? '#498fff' : isOnline ? '#61b334' : '#64748b';

      const escapeHtml = (raw: string): string =>
        String(raw ?? '').replace(/[&<>"']/g, (ch) => {
          switch (ch) {
            case '&':
              return '&amp;';
            case '<':
              return '&lt;';
            case '>':
              return '&gt;';
            case '"':
              return '&quot;';
            case "'":
              return '&#39;';
            default:
              return ch;
          }
        });

      const safeDeviceName = escapeHtml(item.device.name);
      const safeHeading = Number.isFinite(item.heading) ? item.heading : 0;
      const safeSpeed = Number.isFinite(item.speedKph) ? item.speedKph : 0;

      const markerHtml = `
        <div class="custom-marker-wrapper ${isSelected ? 'selected' : ''}">
          ${item.liveFix ? '<div class="marker-pulse"></div>' : ''}
          <div class="marker-arrow" style="transform: rotate(${safeHeading}deg);">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <polygon points="12 2 19 21 12 17 5 21" fill="${fill}" stroke="#ffffff" stroke-width="2"/>
            </svg>
          </div>
          <div class="marker-badge">${safeSpeed > 0 ? `${safeSpeed} km/h` : safeDeviceName}</div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: markerHtml,
        iconSize: [44, 44],
        iconAnchor: [22, 22]
      });

      const marker = L.marker([item.latitude, item.longitude], { icon: customIcon })
        .addTo(group)
        .on('click', () => {
          setDismissedId(null);
          onSelectDevice(item.device.id);
        });

      const statusText = escapeHtml(formatOperationalStatusLabel(item.device.operationalStatus));
      marker.bindTooltip(`<strong>${safeDeviceName}</strong><br/>${statusText}`, {
        direction: 'top',
        className: 'marker-dark-tooltip'
      });
    });
  }, [resolvedDevices, selectedDeviceId, onSelectDevice, zoomLevel]);

  const selectedEntry = useMemo(
    () => resolvedDevices.find((d) => d.device.id === selectedDeviceId) ?? null,
    [resolvedDevices, selectedDeviceId]
  );

  // Center on selected device
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedEntry) return;
    setDismissedId(null);
    map.flyTo([selectedEntry.latitude, selectedEntry.longitude], Math.max(map.getZoom(), 15), {
      duration: 0.8
    });
  }, [selectedEntry?.device.id]);

  const handleFitAll = () => {
    const map = mapInstanceRef.current;
    if (!map || resolvedDevices.length === 0) return;
    const coords = resolvedDevices.map((d) => [d.latitude, d.longitude] as [number, number]);
    if (coords.length === 1) {
      map.flyTo(coords[0], 15, { duration: 0.7 });
      return;
    }
    map.fitBounds(L.latLngBounds(coords), { padding: [56, 56], maxZoom: 15 });
  };

  // Render Trail Polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    if (trailPoints.length > 1) {
      polylineRef.current = L.polyline(trailPoints, {
        color: '#498fff',
        weight: 4,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      try {
        const bounds = L.latLngBounds(trailPoints);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      } catch {
        // ignore bounds error
      }
    }
  }, [trailPoints]);

  // Render Signal Gaps
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    gapPolylinesRef.current.forEach((l) => l.remove());
    gapPolylinesRef.current = [];

    signalGaps.forEach((gap) => {
      const gapLine = L.polyline([gap.from, gap.to], {
        color: '#ef961d',
        weight: 3,
        opacity: 0.9,
        dashArray: '6, 8',
        lineCap: 'round'
      }).addTo(map);

      gapLine.bindTooltip(`<strong>Sin señal:</strong> ${gap.durationMinutes} min`, {
        direction: 'center',
        className: 'marker-dark-tooltip'
      });

      gapPolylinesRef.current.push(gapLine);
    });
  }, [signalGaps]);

  // Render Stop Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    stopMarkersRef.current.forEach((m) => m.remove());
    stopMarkersRef.current = [];

    stops.forEach((stop) => {
      const stopMarker = L.circleMarker([stop.latitude, stop.longitude], {
        radius: 8,
        color: '#f1524b',
        fillColor: '#f1524b',
        fillOpacity: 0.9,
        weight: 2
      }).addTo(map);

      stopMarker.bindTooltip(
        `<strong>Parada detectada</strong><br/>Duración: ${stop.durationMinutes} min<br/>Hora: ${new Date(
          stop.arrivedAt
        ).toLocaleTimeString()}`,
        { direction: 'top', className: 'marker-dark-tooltip' }
      );

      stopMarkersRef.current.push(stopMarker);
    });
  }, [stops]);

  // Render Geofences
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    geofenceLayersRef.current.forEach((l) => l.remove());
    geofenceLayersRef.current = [];

    geofences.forEach((geo) => {
      if (!geo.active) return;
      const color = geo.color || '#498fff';

      let layer: L.Layer | null = null;
      if (geo.type === 'circle' && geo.center && geo.radius) {
        layer = L.circle(geo.center, {
          radius: geo.radius,
          color,
          fillColor: color,
          fillOpacity: 0.15,
          weight: 2,
          dashArray: '4, 4'
        }).addTo(map);
      } else if (geo.type === 'polygon' && geo.coordinates && geo.coordinates.length > 2) {
        layer = L.polygon(geo.coordinates, {
          color,
          fillColor: color,
          fillOpacity: 0.15,
          weight: 2
        }).addTo(map);
      }

      if (layer) {
        const safeGeoName = String(geo.name ?? '').replace(/[&<>"']/g, (ch) =>
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch)
        );
        layer.bindTooltip(`<strong>Zona:</strong> ${safeGeoName}`, {
          direction: 'center',
          className: 'marker-dark-tooltip'
        });
        geofenceLayersRef.current.push(layer);
      }
    });
  }, [geofences]);

  // Render Playback Marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (!playbackPosition) {
      if (playbackMarkerRef.current) {
        playbackMarkerRef.current.remove();
        playbackMarkerRef.current = null;
      }
      return;
    }

    const heading = playbackPosition.heading || 0;
    const speed = Math.round(playbackPosition.speedKph || 0);

    const playbackHtml = `
      <div class="custom-marker-wrapper selected">
        <div class="marker-pulse"></div>
        <div class="marker-arrow" style="transform: rotate(${heading}deg);">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
            <polygon points="12 2 19 21 12 17 5 21" fill="#498fff" stroke="#ffffff" stroke-width="2"/>
          </svg>
        </div>
        <div class="marker-badge">${speed} km/h</div>
      </div>
    `;

    const playbackIcon = L.divIcon({
      className: 'custom-leaflet-marker',
      html: playbackHtml,
      iconSize: [44, 44],
      iconAnchor: [22, 22]
    });

    if (playbackMarkerRef.current) {
      playbackMarkerRef.current.setLatLng([playbackPosition.latitude, playbackPosition.longitude]);
      playbackMarkerRef.current.setIcon(playbackIcon);
    } else {
      playbackMarkerRef.current = L.marker(
        [playbackPosition.latitude, playbackPosition.longitude],
        { icon: playbackIcon }
      ).addTo(map);
    }
  }, [playbackPosition]);

  const showCard = selectedEntry !== null && dismissedId !== selectedEntry.device.id;

  return (
    <div className="map-view-wrapper relative h-full w-full">
      <div id="map" ref={mapContainerRef} className="h-full w-full z-0" />

      {resolvedDevices.length > 0 && (
        <div className="absolute top-3 left-3 z-[400] flex items-center gap-2">
          <button
            type="button"
            onClick={handleFitAll}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 px-3 py-1.5 text-xs font-medium text-[var(--iot-ink-primary)] shadow-sm backdrop-blur-md cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
            <span>Encuadrar todos ({resolvedDevices.length})</span>
          </button>
        </div>
      )}

      {showCard && selectedEntry && (
        <div className="absolute bottom-4 left-4 z-[400] w-80 max-w-[calc(100%-2rem)] rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 p-4 shadow-xl backdrop-blur-md text-xs">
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
              onClick={() => setDismissedId(selectedEntry.device.id)}
              aria-label="Cerrar tarjeta"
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

      <style>{`
        .custom-marker-wrapper {
          position: relative;
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .iot-cluster-pin {
          width: 40px;
          height: 40px;
          border-radius: 9999px;
          background: linear-gradient(135deg, #498fff 0%, #2dadfe 100%);
          border: 2.5px solid #ffffff;
          box-shadow: 0 6px 16px rgba(73, 143, 255, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
        }
        .marker-arrow {
          transition: transform 0.3s ease;
          filter: drop-shadow(0 2px 6px rgba(15, 23, 42, 0.35));
        }
        .marker-pulse {
          position: absolute;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: rgba(73, 143, 255, 0.35);
          animation: marker-glow 2s infinite ease-out;
        }
        @keyframes marker-glow {
          0% { transform: scale(0.6); opacity: 0.9; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        .marker-badge {
          position: absolute;
          bottom: -10px;
          background: var(--iot-surface-1);
          border: 1px solid var(--iot-surface-border);
          color: var(--iot-ink-primary);
          font-size: 10px;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 6px;
          white-space: nowrap;
          max-width: 110px;
          overflow: hidden;
          text-overflow: ellipsis;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
        }
        .marker-dark-tooltip {
          background: var(--iot-surface-1) !important;
          border: 1px solid var(--iot-surface-border) !important;
          color: var(--iot-ink-primary) !important;
          border-radius: 10px !important;
          box-shadow: 0 6px 18px rgba(0,0,0,0.16) !important;
          font-size: 11px !important;
          padding: 6px 10px !important;
        }
      `}</style>
    </div>
  );
};
