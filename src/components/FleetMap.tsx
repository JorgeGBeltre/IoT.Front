import React from 'react';
import { Device } from '../types';
import type {
  GeofenceItem,
  RouteStop,
  SignalGap,
  PlaybackPosition
} from './MapComponent';

const MapboxComponent = React.lazy(() =>
  import('./MapboxComponent').then((m) => ({ default: m.MapboxComponent }))
);

const MapComponent = React.lazy(() =>
  import('./MapComponent').then((m) => ({ default: m.MapComponent }))
);

/**
 * Obtiene el token de Mapbox desde variables de entorno de Vite o desde localStorage
 * si el operador lo configuró en la UI de Ajustes.
 */
export const getActiveMapboxToken = (): string => {
  if (typeof window !== 'undefined') {
    const override = localStorage.getItem('VITE_MAPBOX_TOKEN') || localStorage.getItem('mapbox_token');
    if (override && override.trim().length > 0) return override.trim();
  }
  const envToken = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? '';
  return envToken.trim();
};

/**
 * Obtiene el proveedor de mapa preferido ('mapbox' o 'leaflet').
 */
export const getPreferredMapProvider = (): 'mapbox' | 'leaflet' => {
  if (typeof window !== 'undefined') {
    const pref = localStorage.getItem('map_provider');
    if (pref === 'leaflet' || pref === 'mapbox') return pref;
  }
  return getActiveMapboxToken() ? 'mapbox' : 'leaflet';
};

export interface FleetMapProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
  geofences?: GeofenceItem[];
  stops?: RouteStop[];
  signalGaps?: SignalGap[];
  playbackPosition?: PlaybackPosition | null;
  isPlaybackActive?: boolean;
}

/**
 * Selector dinámico de proveedor de mapa con Code-Splitting asíncrono (Item 24).
 *
 *  - Si hay token de Mapbox y el proveedor es 'mapbox' → Carga Mapbox GL asíncronamente en su propio chunk.
 *  - Si el proveedor es 'leaflet' o no hay token → Carga Leaflet + OpenStreetMap sin descargar Mapbox (ahorro de ~1.9 MB).
 */
export const FleetMap: React.FC<FleetMapProps> = (props) => {
  const token = getActiveMapboxToken();
  const provider = getPreferredMapProvider();

  return (
    <React.Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center bg-[var(--iot-surface-subtle)] text-xs text-[var(--iot-ink-tertiary)]">
          Cargando visualización del mapa...
        </div>
      }
    >
      {provider === 'mapbox' && token ? (
        <MapboxComponent {...props} />
      ) : (
        <MapComponent {...props} />
      )}
    </React.Suspense>
  );
};

export type { GeofenceItem, RouteStop, SignalGap, PlaybackPosition };
