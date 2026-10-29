import React, { useEffect, useRef, useState, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Device, HistoricalPosition } from '../types';
import { useTheme } from '../shared/theme';
import { cn } from '../shared/ui';
import {
  Play,
  Pause,
  RotateCcw,
  Layers,
  Crosshair
} from 'lucide-react';

import { getActiveMapboxToken } from './FleetMap';

/**
 * Catálogo oficial de estilos vectoriales Mapbox
 * Componente de mapa de flota basado en Mapbox GL.
 */
export const MAP_STYLES: Record<string, { url: string; label: string }> = {
  streets: {
    url: 'mapbox://styles/mapbox/streets-v12',
    label: 'Calles (Estándar)',
  },
  dark: {
    url: 'mapbox://styles/mapbox/dark-v11',
    label: 'Modo Oscuro',
  },
  satellite: {
    url: 'mapbox://styles/mapbox/satellite-streets-v12',
    label: 'Satélite Calles HD',
  },
  outdoors: {
    url: 'mapbox://styles/mapbox/outdoors-v12',
    label: 'Relieve / Topográfico',
  },
  light: {
    url: 'mapbox://styles/mapbox/light-v11',
    label: 'Modo Claro (Gris Suave)',
  },
  navigation: {
    url: 'mapbox://styles/mapbox/navigation-day-v1',
    label: 'Navegación Tráfico',
  },
};

interface MapboxComponentProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
  isPlaybackActive?: boolean;
  historicalPositions?: HistoricalPosition[];
  onClosePlayback?: () => void;
}

export const MapboxComponent: React.FC<MapboxComponentProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  trailPoints = [],
  isPlaybackActive = false,
  historicalPositions = [],
  onClosePlayback,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Record<string, mapboxgl.Marker>>({});
  const playbackMarkerRef = useRef<mapboxgl.Marker | null>(null);

  const { resolvedTheme } = useTheme();

  // En modo claro el mapa por defecto es "streets-v12" (colorido y de alto contraste)
  // En modo oscuro el mapa por defecto es "dark-v11"
  const [selectedStyleKey, setSelectedStyleKey] = useState<string>(() =>
    resolvedTheme === 'light' ? 'streets' : 'dark'
  );
  const [isFollowMode, setIsFollowMode] = useState<boolean>(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackIndex, setPlaybackIndex] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);

  // Función para re-agregar fuentes y capas de trazado cuando el estilo de mapa cambia
  const setupTrailLayers = useCallback((map: mapboxgl.Map) => {
    if (!map.getSource('route-trail')) {
      map.addSource('route-trail', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [],
          },
        },
      });

      map.addLayer({
        id: 'route-trail-glow',
        type: 'line',
        source: 'route-trail',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#3157D5',
          'line-width': 7,
          'line-opacity': 0.45,
          'line-blur': 3,
        },
      });

      map.addLayer({
        id: 'route-trail-line',
        type: 'line',
        source: 'route-trail',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#0284C7',
          'line-width': 3.5,
          'line-opacity': 0.95,
        },
      });
    }
  }, []);

  // Inicialización de Mapbox
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const token = getActiveMapboxToken();
    if (!token) return;
    mapboxgl.accessToken = token;

    const initialStyleUrl =
      MAP_STYLES[selectedStyleKey]?.url || MAP_STYLES.streets.url;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: initialStyleUrl,
      center: [-69.9312, 18.4861], // Santo Domingo, República Dominicana
      zoom: 12.5,
      pitch: 25,
      bearing: 0,
      antialias: true,
    });

    map.addControl(
      new mapboxgl.NavigationControl({ visualizePitch: true }),
      'top-right'
    );
    map.addControl(new mapboxgl.FullscreenControl(), 'top-right');

    map.on('load', () => {
      setupTrailLayers(map);
    });

    // Cuando se cambia el estilo dinámicamente con setStyle, Mapbox resetea las capas:
    map.on('style.load', () => {
      setupTrailLayers(map);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [setupTrailLayers]);

  // Sincronización automática de estilo al cambiar tema Claro <-> Oscuro
  useEffect(() => {
    if (
      selectedStyleKey === 'streets' ||
      selectedStyleKey === 'dark' ||
      selectedStyleKey === 'light'
    ) {
      const nextKey = resolvedTheme === 'light' ? 'streets' : 'dark';
      if (selectedStyleKey !== nextKey) {
        setSelectedStyleKey(nextKey);
        if (mapRef.current) {
          mapRef.current.setStyle(MAP_STYLES[nextKey].url);
        }
      }
    }
  }, [resolvedTheme]);

  // Cambio manual de estilo mediante el selector
  const handleStyleChange = (key: string) => {
    setSelectedStyleKey(key);
    if (mapRef.current && MAP_STYLES[key]) {
      mapRef.current.setStyle(MAP_STYLES[key].url);
    }
  };

  // Marcadores de vehículos en vivo
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentMarkers = markersRef.current;
    const currentDeviceIds = new Set<string>();

    devices.forEach((device) => {
      const pos = device.latestPosition;
      if (
        !pos ||
        typeof pos.latitude !== 'number' ||
        typeof pos.longitude !== 'number'
      )
        return;

      currentDeviceIds.add(device.id);
      const isSelected = device.id === selectedDeviceId;
      const heading = pos.heading || 0;
      const speed = Math.round(pos.speedKph || pos.speed || 0);
      const isMoving = speed > 2;
      const ignitionOn = isMoving || device.operationalStatus === 'Moving';

      let el = currentMarkers[device.id]?.getElement();
      if (!el) {
        el = document.createElement('div');
        el.className = 'fleet-marker-wrapper';

        const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
          .setLngLat([pos.longitude, pos.latitude])
          .addTo(map);

        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectDevice(device.id);
        });

        currentMarkers[device.id] = marker;
      }

      currentMarkers[device.id].setLngLat([pos.longitude, pos.latitude]);

      // Color adaptativo según estado
      const pinColor = isSelected
        ? '#0284C7'
        : isMoving
        ? '#16A34A'
        : '#475569';

      el.innerHTML = `
        <div class="fleet-marker ${isSelected ? 'selected' : ''} ${isMoving ? 'moving' : 'idle'}">
          ${isMoving ? '<div class="radar-ping"></div>' : ''}
          <div class="vehicle-arrow" style="transform: rotate(${heading}deg);">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <polygon points="12 2 20 21 12 16.5 4 21" fill="${pinColor}" stroke="#ffffff" stroke-width="2"/>
            </svg>
          </div>
          <div class="marker-info-bar">
            <span class="key-indicator ${ignitionOn ? 'on' : 'off'}">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>
              </svg>
            </span>
            <span class="speed-text">${speed} km/h</span>
          </div>
        </div>
      `;
    });

    // Limpiar marcadores de dispositivos eliminados
    Object.keys(currentMarkers).forEach((id) => {
      if (!currentDeviceIds.has(id)) {
        currentMarkers[id].remove();
        delete currentMarkers[id];
      }
    });
  }, [devices, selectedDeviceId, onSelectDevice]);

  // Centrar cámara en el dispositivo seleccionado
  useEffect(() => {
    if (!selectedDeviceId || !mapRef.current) return;
    const selected = devices.find((d) => d.id === selectedDeviceId);
    if (selected?.latestPosition) {
      mapRef.current.easeTo({
        center: [
          selected.latestPosition.longitude,
          selected.latestPosition.latitude,
        ],
        zoom: Math.max(mapRef.current.getZoom(), 14),
        duration: 800,
      });
    }
  }, [selectedDeviceId, devices]);

  // Actualizar trazo de recorrido
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const source = map.getSource('route-trail') as
      | mapboxgl.GeoJSONSource
      | undefined;
    if (!source) return;

    if (trailPoints.length > 0) {
      const coordinates = trailPoints.map((pt) => [pt[1], pt[0]]);
      source.setData({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates,
        },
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
        geometry: {
          type: 'LineString',
          coordinates: [],
        },
      });
    }
  }, [trailPoints]);

  // Simulación de recorrido y animación
  useEffect(() => {
    if (
      !isPlaybackActive ||
      !historicalPositions ||
      historicalPositions.length === 0
    ) {
      if (playbackMarkerRef.current) {
        playbackMarkerRef.current.remove();
        playbackMarkerRef.current = null;
      }
      return;
    }

    const map = mapRef.current;
    if (!map) return;

    if (!playbackMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'fleet-playback-marker';
      el.innerHTML = `
        <div class="playback-vehicle-circle">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <polygon points="12 2 19 21 12 17 5 21" fill="#0284C7" stroke="#ffffff" stroke-width="2"/>
          </svg>
        </div>
      `;
      playbackMarkerRef.current = new mapboxgl.Marker({
        element: el,
        anchor: 'center',
      }).addTo(map);
    }

    const currentPos = historicalPositions[playbackIndex];
    if (currentPos && playbackMarkerRef.current) {
      playbackMarkerRef.current.setLngLat([
        currentPos.longitude,
        currentPos.latitude,
      ]);
      const arrowEl = playbackMarkerRef.current
        .getElement()
        .querySelector('.playback-vehicle-circle');
      if (arrowEl) {
        (arrowEl as HTMLElement).style.transform = `rotate(${
          currentPos.heading || 0
        }deg)`;
      }

      map.easeTo({
        center: [currentPos.longitude, currentPos.latitude],
        duration: 200,
      });
    }

    if (isPlaying) {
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
    isPlaybackActive,
    isPlaying,
    playbackIndex,
    playbackSpeed,
    historicalPositions,
  ]);

  const currentPlaybackPos = historicalPositions[playbackIndex];

  return (
    <div className="map-view-wrapper">
      {/* Contenedor DOM para el Canvas de Mapbox */}
      <div
        id="mapbox-map"
        ref={mapContainerRef}
        style={{ width: '100%', height: '100%' }}
      />

      {/* Controles flotantes superiores adaptativos */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        {/* Selector de Estilo Mapbox */}
        <div className="flex items-center gap-1.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 px-2.5 py-1.5 backdrop-blur-md shadow-sm transition-colors">
          <Layers className="h-3.5 w-3.5 text-[var(--iot-accent-500)] shrink-0" />
          <select
            value={selectedStyleKey}
            onChange={(e) => handleStyleChange(e.target.value)}
            aria-label="Estilo del mapa"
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

        {/* Botón de Seguimiento de Cámara */}
        <button
          onClick={() => setIsFollowMode(!isFollowMode)}
          title="Seguir unidad activa automáticamente"
          className={cn(
            'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors shadow-sm cursor-pointer',
            isFollowMode
              ? 'border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/15 text-[var(--iot-success)]'
              : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]/95 text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
          )}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{isFollowMode ? 'Siguiendo Unidad' : 'Bloquear Cámara'}</span>
        </button>
      </div>

      {/* Barra de Reproducción Histórica (Inferior) */}
      {isPlaybackActive && historicalPositions.length > 0 && (
        <div className="fleet-playback-bar">
          <div className="playback-controls">
            <button
              className="player-btn primary"
              onClick={() => setIsPlaying(!isPlaying)}
            >
              {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            </button>

            <button
              className="player-btn"
              onClick={() => {
                setIsPlaying(false);
                setPlaybackIndex(0);
              }}
              title="Reiniciar Recorrido"
            >
              <RotateCcw size={15} />
            </button>

            <div className="speed-toggles">
              {[1, 2, 5, 10].map((s) => (
                <button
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
                {new Date(
                  historicalPositions[0]?.recordedAt || ''
                ).toLocaleTimeString()}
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
                  historicalPositions[
                    historicalPositions.length - 1
                  ]?.recordedAt || ''
                ).toLocaleTimeString()}
              </span>
            </div>
          </div>

          {onClosePlayback && (
            <button className="player-close-btn" onClick={onClosePlayback}>
              ✕
            </button>
          )}
        </div>
      )}

      {/* Estilos CSS Dinámicos con Variables de Tema (Light & Dark) */}
      <style>{`
        .fleet-marker-wrapper {
          cursor: pointer;
        }

        .fleet-marker {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          filter: drop-shadow(0 2px 6px rgba(0,0,0,0.25));
        }

        .radar-ping {
          position: absolute;
          top: 4px;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: rgba(2, 132, 199, 0.35);
          animation: radar-pulse 2s infinite ease-out;
        }

        @keyframes radar-pulse {
          0% { transform: scale(0.6); opacity: 0.9; }
          100% { transform: scale(2.6); opacity: 0; }
        }

        .vehicle-arrow {
          transition: transform 0.35s cubic-bezier(0.4, 0, 0.2, 1);
        }

        .marker-info-bar {
          background: var(--iot-surface-1);
          border: 1px solid var(--iot-surface-border);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
          border-radius: 6px;
          padding: 2px 6px;
          display: flex;
          align-items: center;
          gap: 4px;
          margin-top: -3px;
          white-space: nowrap;
          transition: background-color 0.2s, border-color 0.2s;
        }

        .key-indicator.on {
          color: #16A34A;
        }

        .key-indicator.off {
          color: var(--iot-ink-tertiary);
        }

        .speed-text {
          font-size: 10px;
          font-weight: 700;
          color: var(--iot-ink-primary);
        }

        /* Marcador de Playback */
        .fleet-playback-marker {
          pointer-events: none;
        }

        .playback-vehicle-circle {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--iot-surface-1);
          border: 2px solid var(--iot-accent-500);
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 16px rgba(2, 132, 199, 0.4);
          transition: transform 0.2s ease;
        }

        /* Barra de Playback Inferior */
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
          border-radius: 12px;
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
          border-radius: 8px;
          border: 1px solid var(--iot-surface-border);
          background: var(--iot-surface-2);
          color: var(--iot-ink-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 0.15s ease;
        }

        .player-btn:hover {
          background: var(--iot-surface-3);
        }

        .player-btn.primary {
          background: var(--iot-accent-500);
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
          border-radius: 4px;
          cursor: pointer;
          transition: background-color 0.15s ease;
        }

        .speed-pill.active {
          background: var(--iot-accent-500);
          color: #ffffff;
          border-color: var(--iot-accent-500);
        }

        .timeline-container {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .timeline-slider {
          width: 100%;
          accent-color: var(--iot-accent-500);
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
          color: var(--iot-accent-500);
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

        .player-close-btn:hover {
          color: var(--iot-ink-primary);
        }
      `}</style>
    </div>
  );
};

export default MapboxComponent;
