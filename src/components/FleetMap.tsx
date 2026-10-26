import React from 'react';
import { Device } from '../types';
import { MapboxComponent } from './MapboxComponent';
import {
  MapComponent,
  GeofenceItem,
  RouteStop,
  SignalGap,
  PlaybackPosition
} from './MapComponent';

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
 * Selector dinámico de proveedor de mapa.
 *
 *  - Si hay token de Mapbox y el proveedor es 'mapbox' → Mapbox GL (estilos vectoriales HD).
 *  - Si el proveedor es 'leaflet' o no hay token → Leaflet + OpenStreetMap nativo 100% libre sin API key.
 */
export const FleetMap: React.FC<FleetMapProps> = (props) => {
  const token = getActiveMapboxToken();
  const provider = getPreferredMapProvider();

  if (provider === 'mapbox' && token) {
    return <MapboxComponent {...props} />;
  }
  return <MapComponent {...props} />;
};

export type { GeofenceItem, RouteStop, SignalGap, PlaybackPosition };
