import React from 'react';
import { Device } from '../types';
import { MapboxComponent } from './MapboxComponent';
import { MapComponent } from './MapComponent';

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined) ?? '';

interface FleetMapProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  trailPoints?: [number, number][];
}

/**
 * Selector de proveedor de mapa.
 *
 *  - Si hay `VITE_MAPBOX_TOKEN` configurado → Mapbox GL (estilos premium).
 *  - Si NO hay token → Leaflet + OpenStreetMap como fallback sin credenciales,
 *    de modo que el mapa SIEMPRE funciona out-of-the-box (no se renderiza un
 *    recuadro en blanco ni se dispara el 401 de Mapbox por token vacío).
 */
export const FleetMap: React.FC<FleetMapProps> = (props) => {
  if (MAPBOX_TOKEN) {
    return <MapboxComponent {...props} />;
  }
  return <MapComponent {...props} />;
};
