import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Device } from '../types';

interface MapComponentProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
}

export const MapComponent: React.FC<MapComponentProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  trailPoints = []
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Record<string, L.Marker>>({});
  const polylineRef = useRef<L.Polyline | null>(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Default center in Santo Domingo, Dominican Republic (where sample devices are located)
    const map = L.map(mapContainerRef.current, {
      center: [18.4861, -69.9312],
      zoom: 14,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    // CartoDB Dark Matter sleek vector tiles
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://carto.com/">CARTO</a> & OpenStreetMap',
      subdomains: 'abcd',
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

    devices.forEach(device => {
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
              <polygon points="12 2 19 21 12 17 5 21" fill="${isSelected ? '#00F2FE' : '#38BDF8'}" stroke="#070B14" stroke-width="2"/>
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
        // Smoothly animate existing marker
        currentMarkers[device.id].setLatLng([pos.latitude, pos.longitude]);
        currentMarkers[device.id].setIcon(customIcon);
      } else {
        // Create new marker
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
    Object.keys(currentMarkers).forEach(id => {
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

    const selected = devices.find(d => d.id === selectedDeviceId);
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
        color: '#00F2FE',
        weight: 4,
        opacity: 0.8,
        dashArray: '8, 8',
        lineCap: 'round'
      }).addTo(map);
    }
  }, [trailPoints]);

  return (
    <div className="map-view-wrapper">
      <div id="map" ref={mapContainerRef} />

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
          transition: transform 0.4s ease;
          filter: drop-shadow(0 0 6px rgba(0, 242, 254, 0.6));
        }
        .marker-pulse {
          position: absolute;
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: rgba(0, 242, 254, 0.3);
          animation: marker-glow 2s infinite ease-out;
        }
        @keyframes marker-glow {
          0% { transform: scale(0.6); opacity: 0.9; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        .marker-badge {
          position: absolute;
          bottom: -10px;
          background: rgba(11, 17, 32, 0.9);
          border: 1px solid rgba(0, 242, 254, 0.4);
          color: #F8FAFC;
          font-size: 10px;
          font-weight: 700;
          padding: 1px 5px;
          border-radius: 4px;
          white-space: nowrap;
        }
        .marker-dark-tooltip {
          background: rgba(15, 23, 42, 0.95) !important;
          border: 1px solid rgba(0, 242, 254, 0.3) !important;
          color: #F8FAFC !important;
          border-radius: 6px !important;
          box-shadow: 0 4px 12px rgba(0,0,0,0.5) !important;
          font-size: 11px !important;
        }
      `}</style>
    </div>
  );
};
