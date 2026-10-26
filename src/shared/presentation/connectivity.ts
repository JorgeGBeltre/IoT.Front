/**
 * Capa de PRESENTACIÓN de conectividad.
 *
 * Traduce los identificadores técnicos de transporte/protocolo que viajan en los
 * DTO de infraestructura (p.ej. "MQTT 5.0", "TCP Binary GT06", "http_rest",
 * "mqtt_311", familias GPS como "Queclink"/"Coban") a etiquetas FUNCIONALES
 * orientadas a lo que el usuario entiende: qué hace el equipo y en qué estado está.
 *
 * La infraestructura real NO cambia: los brokers, puertos, gateways y adaptadores
 * siguen existiendo en la arquitectura y en las herramientas internas de operación.
 * Aquí sólo decidimos CÓMO se nombra esa capacidad en la experiencia ordinaria.
 */

export type ConnectivityTone = 'realtime' | 'gps' | 'web' | 'standard';

export interface ConnectivityPresentation {
  /** Etiqueta corta funcional, p.ej. "En tiempo real". */
  label: string;
  /** Descripción de una línea de la capacidad, sin jerga técnica. */
  description: string;
  /** Clasificación para colorear badges/puntos de estado. */
  tone: ConnectivityTone;
}

const REALTIME: ConnectivityPresentation = {
  label: 'En tiempo real',
  description: 'Datos recibidos de forma continua desde el equipo',
  tone: 'realtime'
};

const GPS: ConnectivityPresentation = {
  label: 'Rastreo GPS',
  description: 'Ubicación y estado del activo en vivo',
  tone: 'gps'
};

const WEB: ConnectivityPresentation = {
  label: 'Integración web',
  description: 'Recepción de datos mediante integraciones web',
  tone: 'web'
};

const STANDARD: ConnectivityPresentation = {
  label: 'Conectado',
  description: 'Equipo vinculado a la plataforma',
  tone: 'standard'
};

/** Familias de rastreadores GPS que llegan por canal binario/serie. */
const GPS_FAMILIES = [
  'gps',
  'gt06',
  'queclink',
  'coban',
  'istartek',
  'jointech',
  'mictrack',
  'seeworld',
  'r12',
  'tcp'
];

/**
 * Describe en términos funcionales el método de conexión de un equipo o canal a
 * partir de su identificador técnico. Es tolerante a mayúsculas, versiones y
 * variantes ("MQTT 5.0", "mqtt_311", "TCP Binary GT06", "http_rest", etc.).
 */
export function describeConnectivity(code?: string | null): ConnectivityPresentation {
  const value = (code ?? '').toLowerCase();
  if (!value) return STANDARD;

  // Las familias GPS se evalúan primero: suelen venir rotuladas como "TCP ..."
  // y lo relevante para el usuario es que es rastreo de ubicación.
  if (GPS_FAMILIES.some((family) => value.includes(family))) return GPS;
  if (value.includes('mqtt')) return REALTIME;
  if (value.includes('http') || value.includes('rest') || value.includes('webhook')) return WEB;

  return STANDARD;
}
