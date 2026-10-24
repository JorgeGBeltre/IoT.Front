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

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? '';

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
 * Selector de proveedor de mapa.
 *
 *  - Si hay `VITE_MAPBOX_TOKEN` configurado → Mapbox GL (estilos vectoriales).
 *  - Si NO hay token → Leaflet + OpenStreetMap como fallback sin credenciales,
 *    de modo que el mapa SIEMPRE funciona out-of-the-box con capas GIS y rutas.
 */
export const FleetMap: React.FC<FleetMapProps> = (props) => {
  if (MAPBOX_TOKEN) {
    return <MapboxComponent {...props} />;
  }
  return <MapComponent {...props} />;
};

export type { GeofenceItem, RouteStop, SignalGap, PlaybackPosition };
