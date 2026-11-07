export interface LivePosition {
  deviceId: string;
  chipId: string;
  name?: string;
  latitude: number;
  longitude: number;
  speed?: number | null;
  speedKph?: number | null;
  heading?: number | null;
  altitudeM?: number | null;
  satellites?: number | null;
  recordedAt: string;
  receivedAt?: string;
}

export interface UserProfile {
  id?: string;
  username?: string;
  email: string;
  fullName?: string;
  role?: string;
  tenantId?: string;
}

/**
 * Usuario del listado de administración (GET /api/v1/users). `customerId`/`customerName`
 * (E8.6b, aditivos) indican el cliente/organización al que pertenece la cuenta; pueden faltar
 * para cuentas sin nodo asignado o cuyo nodo no esté en el árbol visible de la sesión.
 */
export interface TenantUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockoutEndUtc?: string | null;
  createdAt: string;
  customerId?: string | null;
  customerName?: string | null;
}

/**
 * Alta de usuario (POST /api/v1/users, E8.6a). `targetCustomerId` opcional: si se omite, el
 * backend asigna el usuario al nodo del propio invitador (o al raíz del tenant). El rol debe ser
 * uno de los asignables que el backend acepta (Admin/Operator/Viewer).
 */
export interface CreateUserRequest {
  username: string;
  email: string;
  fullName: string;
  roleName: string;
  targetCustomerId?: string;
}

/**
 * Respuesta del alta: la contraseña TEMPORAL (`temporaryPassword`) viaja en claro UNA sola vez.
 * No se persiste nunca en el cliente; sólo vive en memoria mientras se muestra el aviso de un
 * solo uso y se descarta al cerrarlo.
 */
export interface CreateUserResponse {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roleName: string;
  customerId: string;
  mustChangePassword: boolean;
  temporaryPassword: string;
  notice: string;
  invitationLink?: string;
}

export interface Device {
  id: string;
  tenantId: string;
  chipId: string;
  macAddress: string;
  name: string;
  model: string;
  manufacturer: string;
  adminStatus: string;
  operationalStatus: 'Online' | 'Offline' | 'Moving' | 'Idle' | 'InAlert' | 'Maintenance' | 'Error' | 'Degraded';
  lastSeenAt?: string | null;
  lastCommunication?: string | null;
  createdAt: string;
  capabilities: string[];
  groupName?: string;
  latestPosition?: LivePosition | null;
  latestMetrics?: Record<string, number | boolean> | null;
  firmwareVersion?: string | null;
  channelCount?: number | null;
  wifiSsid?: string | null;
  localIp?: string | null;
  room?: string | null;
  displayAs?: string | null;
  lanControlEnabled?: boolean;
  pushNoticeEnabled?: boolean;
  offlineAlertEnabled?: boolean;
  tempUnit?: 'C' | 'F' | string | null;
  fwName?: string | null;
  deviceSettings?: Record<string, string> | null;
}

export interface Tenant {
  id: string;
  name: string;
  code: string;
  description: string;
}

/**
 * Cliente / organización dentro de la jerarquía de la cuenta (GET /api/v1/customers).
 * Es un concepto de NEGOCIO: un nombre comercial dentro del árbol de clientes. El
 * backend acota automáticamente lo que cada usuario puede ver; el frontend sólo pinta
 * nombres y nunca expone el detalle interno de cómo se almacena esa jerarquía.
 */
export interface Customer {
  id: string;
  /** Cliente padre dentro del árbol. Vacío/nulo cuando es el nodo superior visible. */
  parentCustomerId?: string | null;
  name: string;
  /** Código corto opcional para identificar al cliente (p.ej. en reportes). */
  code?: string | null;
  /** Profundidad dentro del árbol (0 = nodo superior visible). Sólo para presentación. */
  level: number;
  isActive: boolean;
}

/**
 * Un atributo de dispositivo (clave/valor) con la marca del último cambio (P1b).
 * `value` es siempre texto libre tal como lo guarda el backend; `lastUpdatedAt` es
 * ISO-8601 y sirve para mostrar la frescura del dato.
 */
export interface DeviceAttributeItem {
  key: string;
  value: string;
  lastUpdatedAt: string;
}

/**
 * Atributos de un dispositivo agrupados por ámbito (GET /devices/{id}/attributes).
 * En la UI los ámbitos se traducen a lenguaje de negocio y NUNCA se exponen como
 * jerga técnica:
 *  - `client`: lo reporta el equipo (sólo lectura para el operador).
 *  - `server`: metadato de negocio que fija el operador (editable).
 *  - `shared`: configuración/estado deseado que fija el operador (editable). El ENVÍO
 *    al equipo todavía NO está disponible; en P1b el valor sólo se almacena.
 */
export interface DeviceAttributes {
  deviceId: string;
  client: DeviceAttributeItem[];
  shared: DeviceAttributeItem[];
  server: DeviceAttributeItem[];
}

/** Ámbitos editables por el operador (el equipo es quien reporta `client`). */
export type EditableAttributeScope = 'server' | 'shared';

export interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  altitudeM?: number | null;
  satellites?: number | null;
  isValid: boolean;
  source?: string;
  messageId?: string | null;
}

export interface HistoricalTelemetry {
  recordedAt: string;
  metrics: Record<string, number | boolean>;
  rawPayload?: string;
  source?: string;
  messageId?: string | null;
}

export interface EventItem {
  id: string;
  deviceId?: string | null;
  deviceName?: string | null;
  chipId?: string | null;
  eventType: 'alert' | 'command' | 'audit' | 'system' | string;
  severity: 'critical' | 'warning' | 'info' | string;
  title: string;
  message: string;
  dataJson?: string | null;
  timestampUtc: string;
}


/**
 * Perfil de protocolo del backend (GET /api/v1/profiles): lo que la plataforma sabe
 * decodificar. Es la única fuente de verdad del catálogo de dispositivos.
 */
export interface ProtocolProfile {
  profileId: string;
  manufacturer: string;
  model: string;
  displayName: string;
  /** Etiqueta para mostrar, p.ej. "TCP (GT06)". NO sirve para deducir el puerto. */
  primaryTransport: string;
  /**
   * Familia del handler TCP que decodifica a este equipo, con el mismo nombre que la clave
   * del listener. Es null para MQTT nativo y para modelos sin canal (el GL300 es SMS).
   */
  tcpFamily: string | null;
  supportedCapabilities: string[];
  telemetryTopicPatterns: string[];
  commandTopicPattern: string;
  adapterTypeName: string;
}

/** Puerto abierto por el gateway para una familia de protocolo. */
export interface TcpListenerEndpoint {
  protocol: string;
  port: number;
}

/** Punto de conexión MQTT del broker embebido. */
export interface MqttEndpoint {
  host: string;
  port: number;
  tls: boolean;
  requiresApiKey: boolean;
}

/**
 * Puntos de conexión reales (GET /api/v1/gateways). Se usan para decirle al operador a
 * dónde apuntar el dispositivo, en vez de cablear puertos en el cliente.
 */
export interface GatewayEndpoints {
  host: string;
  tcpEnabled: boolean;
  tcpListeners: TcpListenerEndpoint[];
  mqtt: MqttEndpoint;
}
