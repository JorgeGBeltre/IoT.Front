import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Device } from '../types';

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
  const markersRef = useRef<Record<string, L.Marker>>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const geofenceLayersRef = useRef<L.Layer[]>([]);
  const stopMarkersRef = useRef<L.CircleMarker[]>([]);
  const gapPolylinesRef = useRef<L.Polyline[]>([]);
  const playbackMarkerRef = useRef<L.Marker | null>(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Center in Dominican Republic / Caribbean where sample devices are
    const map = L.map(mapContainerRef.current, {
      center: [18.4861, -69.9312],
      zoom: 13,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    // OpenStreetMap standard tiles (100% libres y sin API key requerida)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const currentMarkers = markersRef.current;
    const currentDeviceIds = new Set<string>();

    devices.forEach((device) => {
      const pos = device.latestPosition;
      if (!pos || typeof pos.latitude !== 'number' || typeof pos.longitude !== 'number') return;

      currentDeviceIds.add(device.id);
      const isSelected = device.id === selectedDeviceId;
      const heading = pos.heading || 0;
      const speed = Math.round(pos.speedKph || 0);

      const markerHtml = `
        <div class="custom-marker-wrapper ${isSelected ? 'selected' : ''}">
          <div class="marker-pulse"></div>
          <div class="marker-arrow" style="transform: rotate(${heading}deg);">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <polygon points="12 2 19 21 12 17 5 21" fill="${isSelected ? '#3157d5' : '#475569'}" stroke="#ffffff" stroke-width="2"/>
            </svg>
          </div>
          <div class="marker-badge">${speed} km/h</div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: markerHtml,
        iconSize: [40, 40],
        iconAnchor: [20, 20]
      });

      if (currentMarkers[device.id]) {
        currentMarkers[device.id].setLatLng([pos.latitude, pos.longitude]);
        currentMarkers[device.id].setIcon(customIcon);
      } else {
        const marker = L.marker([pos.latitude, pos.longitude], { icon: customIcon })
          .addTo(map)
          .on('click', () => onSelectDevice(device.id));

        marker.bindTooltip(`<strong>${device.name}</strong><br/>${speed} km/h • ${device.chipId}`, {
          direction: 'top',
          className: 'marker-dark-tooltip'
        });

        currentMarkers[device.id] = marker;
      }
    });

    // Remove old markers
    Object.keys(currentMarkers).forEach((id) => {
      if (!currentDeviceIds.has(id)) {
        currentMarkers[id].remove();
        delete currentMarkers[id];
      }
    });
  }, [devices, selectedDeviceId, onSelectDevice]);

  // Center on selected device
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedDeviceId) return;

    const selected = devices.find((d) => d.id === selectedDeviceId);
    if (selected?.latestPosition) {
      map.flyTo([selected.latestPosition.latitude, selected.latestPosition.longitude], 15, {
        duration: 1.2
      });
    }
  }, [selectedDeviceId, devices]);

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
        color: '#3157d5',
        weight: 4,
        opacity: 0.85,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      // Fit bounds to trail if available
      try {
        const bounds = L.latLngBounds(trailPoints);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      } catch {
        // bounds error safeguard
      }
    }
  }, [trailPoints]);

  // Render Signal Gaps (dashed orange/red polyline)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    gapPolylinesRef.current.forEach((l) => l.remove());
    gapPolylinesRef.current = [];

    signalGaps.forEach((gap) => {
      const gapLine = L.polyline([gap.from, gap.to], {
        color: '#f59e0b',
        weight: 3,
        opacity: 0.9,
        dashArray: '6, 8',
        lineCap: 'round'
      }).addTo(map);

      gapLine.bindTooltip(`<strong>Sin señal GPS:</strong> ${gap.durationMinutes} min`, {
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
        color: '#ef4444',
        fillColor: '#ef4444',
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
      const color = geo.color || '#3157d5';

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
        layer.bindTooltip(`<strong>Geocerca:</strong> ${geo.name}`, {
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
        <div class="marker-pulse" style="background: rgba(49, 87, 213, 0.4);"></div>
        <div class="marker-arrow" style="transform: rotate(${heading}deg);">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
            <polygon points="12 2 19 21 12 17 5 21" fill="#3157d5" stroke="#ffffff" stroke-width="2"/>
          </svg>
        </div>
        <div class="marker-badge" style="border-color: #3157d5; background: #17233d;">${speed} km/h</div>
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

  return (
    <div className="map-view-wrapper h-full w-full">
      <div id="map" ref={mapContainerRef} className="h-full w-full" />

      {/* Map Marker Styles */}
      <style>{`
        .custom-marker-wrapper {
          position: relative;
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .marker-arrow {
          transition: transform 0.3s ease;
          filter: drop-shadow(0 0 6px rgba(49, 87, 213, 0.7));
        }
        .marker-pulse {
          position: absolute;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: rgba(49, 87, 213, 0.35);
          animation: marker-glow 2s infinite ease-out;
        }
        @keyframes marker-glow {
          0% { transform: scale(0.6); opacity: 0.9; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        .marker-badge {
          position: absolute;
          bottom: -10px;
          background: rgba(23, 35, 61, 0.95);
          border: 1px solid rgba(49, 87, 213, 0.5);
          color: #F8FAFC;
          font-size: 10px;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          white-space: nowrap;
        }
        .marker-dark-tooltip {
          background: rgba(23, 35, 61, 0.95) !important;
          border: 1px solid rgba(49, 87, 213, 0.4) !important;
          color: #F8FAFC !important;
          border-radius: 8px !important;
          box-shadow: 0 4px 14px rgba(0,0,0,0.5) !important;
          font-size: 11px !important;
          padding: 6px 10px !important;
        }
      `}</style>
    </div>
  );
};
