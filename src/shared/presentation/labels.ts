/**
 * Capa de Traducción de Presentación (Compartida conceptualmente con la App Móvil).
 *
 * Separa estrictamente los identificadores técnicos internos (protocolos, modos de transporte,
 * UUIDs, puertos, códigos de error) de las etiquetas comerciales visibles para el usuario final.
 */

export type InternalProvisioningMethod =
  | 'BLE_GATT_DIRECT'
  | 'WIFI_SOFT_AP'
  | 'SMART_CONFIG'
  | 'LOCAL_NETWORK'
  | 'USB_SERIAL'
  | 'CELLULAR_IMEI';

export type OnboardingVisualStage =
  | 'idle'
  | 'searching'
  | 'deviceFound'
  | 'connecting'
  | 'configuringWifi'
  | 'sendingCredentials'
  | 'awaitingConnection'
  | 'registeringDevice'
  | 'deviceAdded'
  | 'pairingError'
  | 'timeout'
  | 'alreadyBound';

export interface ProvisioningMethodPresentation {
  id: InternalProvisioningMethod;
  shortLabel: string;
  title: string;
  subtitle: string;
  helperHint: string;
}

export const PROVISIONING_METHOD_PRESENTATION: Record<
  InternalProvisioningMethod,
  ProvisioningMethodPresentation
> = {
  BLE_GATT_DIRECT: {
    id: 'BLE_GATT_DIRECT',
    shortLabel: 'Bluetooth',
    title: 'Emparejamiento Bluetooth',
    subtitle: 'Detecta automáticamente dispositivos cercanos listos para vincularse.',
    helperHint: 'Mantenga presionado el botón del dispositivo durante 5 segundos hasta que el indicador parpadee.'
  },
  WIFI_SOFT_AP: {
    id: 'WIFI_SOFT_AP',
    shortLabel: 'Configuración mediante Wi-Fi',
    title: 'Configuración mediante Wi-Fi',
    subtitle: 'Conecte el equipo usando su red temporal cuando no disponga de Bluetooth.',
    helperHint: 'Active el modo de red temporal en el dispositivo con una segunda pulsación prolongada de 5 segundos.'
  },
  SMART_CONFIG: {
    id: 'SMART_CONFIG',
    shortLabel: 'Configuración automática',
    title: 'Configuración automática',
    subtitle: 'Envía los datos de su red Wi-Fi de 2.4 GHz a equipos en modo de espera.',
    helperHint: 'Asegúrese de estar conectado a una red Wi-Fi de 2.4 GHz.'
  },
  LOCAL_NETWORK: {
    id: 'LOCAL_NETWORK',
    shortLabel: 'Red local',
    title: 'Red local',
    subtitle: 'Incorpora dispositivos que ya se encuentran conectados a su misma red Wi-Fi.',
    helperHint: 'El equipo debe estar encendido y conectado al mismo router de su hogar u oficina.'
  },
  USB_SERIAL: {
    id: 'USB_SERIAL',
    shortLabel: 'Conexión por cable',
    title: 'Conexión por cable',
    subtitle: 'Configura el dispositivo directamente desde su computadora mediante cable USB.',
    helperHint: 'Conecte el dispositivo a un puerto USB disponible de este equipo.'
  },
  CELLULAR_IMEI: {
    id: 'CELLULAR_IMEI',
    shortLabel: 'Código de equipo',
    title: 'Registro por código de equipo',
    subtitle: 'Vincula localizadores vehiculares y equipos celulares mediante su número de serie.',
    helperHint: 'Ingrese el código impreso en la etiqueta del equipo para asociarlo a su cuenta.'
  }
};

export const ONBOARDING_STAGE_LABELS: Record<
  OnboardingVisualStage,
  { title: string; description: string; isTerminalError?: boolean; isSuccess?: boolean }
> = {
  idle: {
    title: 'Agregar dispositivo',
    description: 'Seleccione cómo desea incorporar su dispositivo.'
  },
  searching: {
    title: 'Buscando dispositivos',
    description: 'Explorando equipos cercanos en modo de vinculación...'
  },
  deviceFound: {
    title: 'Dispositivo encontrado',
    description: 'Equipo detectado y listo para continuar con la configuración.'
  },
  connecting: {
    title: 'Conectando',
    description: 'Estableciendo comunicación segura con el dispositivo...'
  },
  configuringWifi: {
    title: 'Configurando Wi-Fi',
    description: 'Preparando los parámetros de acceso a su red inalámbrica...'
  },
  sendingCredentials: {
    title: 'Enviando credenciales',
    description: 'Transfiriendo la configuración al dispositivo...'
  },
  registeringDevice: {
    title: 'Registrando dispositivo',
    description: 'Asociando el dispositivo de forma segura a su cuenta...'
  },
  awaitingConnection: {
    title: 'Esperando conexión',
    description: 'Aguardando a que el dispositivo se conecte y confirme su estado en línea...'
  },
  deviceAdded: {
    title: 'Dispositivo agregado',
    description: 'El dispositivo quedó vinculado a su cuenta y está listo para usarse.',
    isSuccess: true
  },
  pairingError: {
    title: 'Error de emparejamiento',
    description: 'No fue posible completar la configuración. Verifique el equipo e inténtelo nuevamente.',
    isTerminalError: true
  },
  timeout: {
    title: 'Tiempo de espera agotado',
    description: 'El dispositivo tardó demasiado en responder. Compruebe la clave Wi-Fi y la señal.',
    isTerminalError: true
  },
  alreadyBound: {
    title: 'Dispositivo ya vinculado',
    description: 'Este equipo ya se encuentra asociado a otra cuenta.',
    isTerminalError: true
  }
};

export type DeviceCategoryKey = 'switch' | 'gps' | 'sensor' | 'access' | 'other';

export function resolveDeviceCategory(capabilities?: readonly string[], model?: string): DeviceCategoryKey {
  const caps = (capabilities ?? []).map((c) => c.toLowerCase());
  const normalizedModel = (model ?? '').toLowerCase();

  if (caps.includes('gps') || normalizedModel.includes('gps') || normalizedModel.includes('gv50')) {
    return 'gps';
  }
  if (
    caps.includes('leveltelemetry') ||
    caps.includes('pressure') ||
    caps.includes('temperature') ||
    normalizedModel.includes('glp')
  ) {
    return 'sensor';
  }
  if (caps.includes('switch') || normalizedModel.includes('relay') || normalizedModel.includes('vesis')) {
    return 'switch';
  }
  if (caps.includes('nfcticket') || caps.includes('accesscontrol')) {
    return 'access';
  }
  return 'other';
}

export function formatDeviceCategoryLabel(capabilities?: readonly string[], model?: string): string {
  const category = resolveDeviceCategory(capabilities, model);
  switch (category) {
    case 'switch':
      return 'Interruptor inteligente';
    case 'gps':
      return 'Localizador GPS';
    case 'sensor':
      return 'Sensor de telemetría';
    case 'access':
      return 'Terminal inteligente';
    default:
      return 'Dispositivo conectado';
  }
}

export function formatOperationalStatusLabel(status?: string | null): string {
  switch ((status ?? '').toLowerCase()) {
    case 'online':
      return 'En línea';
    case 'degraded':
      return 'Señal inestable';
    case 'error':
      return 'Con alerta';
    case 'offline':
    default:
      return 'Sin conexión';
  }
}

export function formatRelativeUpdate(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return 'Sin reportes recientes';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Sin reportes recientes';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 15) return 'Actualizado hace instantes';
  if (diffSeconds < 60) return `Hace ${diffSeconds} s`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} d`;
}

/**
 * Convierte errores de red o servidor en mensajes comprensibles para el usuario final,
 * suprimiendo rutas internas, códigos de transporte, puertos o direcciones IP.
 */
export function sanitizeUserFacingError(error: unknown, fallback = 'No se pudo completar la operación.'): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : fallback;

  const lower = raw.toLowerCase();

  if (lower.includes('pertenece a otra') || lower.includes('otro tenant') || lower.includes('already claimed')) {
    return 'Este dispositivo ya se encuentra vinculado a otra cuenta.';
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return 'Tiempo de espera agotado al comunicarse con el dispositivo.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network error') || lower.includes('err_network')) {
    return 'No fue posible establecer conexión. Verifique que el equipo esté encendido y cercano.';
  }
  if (lower.includes('user cancelled') || lower.includes('chooser')) {
    return 'Selección de dispositivo cancelada.';
  }
  if (lower.includes('bluetooth')) {
    return 'Bluetooth no está disponible o el permiso fue denegado en este navegador.';
  }

  // Elimina referencias accidentales a IPs, puertos o protocolos si vinieran en un mensaje crudo
  const cleaned = raw
    .replace(/https?:\/\/[^\s]+/gi, '')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '')
    .replace(/\b(mqtt|gatt|zeroconf|tcp|http)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return cleaned.length >= 6 ? cleaned : fallback;
}

