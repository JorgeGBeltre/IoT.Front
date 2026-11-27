import { apiClient } from '../api/client';
import {
  InternalProvisioningMethod,
  OnboardingVisualStage,
  PROVISIONING_METHOD_PRESENTATION,
  sanitizeUserFacingError
} from '../presentation/labels';
import type { Device } from '../../types';

/* ========================================================================== */
/* Interfaces internas de hardware (encapsuladas fuera de la capa visual)     */
/* ========================================================================== */

interface BluetoothRemoteGATTCharacteristicLite {
  uuid: string;
  properties: {
    read: boolean;
    write: boolean;
    writeWithoutResponse: boolean;
    notify?: boolean;
  };
  readValue: () => Promise<DataView>;
  writeValue: (data: BufferSource) => Promise<void>;
  startNotifications?: () => Promise<BluetoothRemoteGATTCharacteristicLite>;
  stopNotifications?: () => Promise<BluetoothRemoteGATTCharacteristicLite>;
  addEventListener?: (
    type: string,
    listener: (ev: { target?: { value?: DataView } }) => void
  ) => void;
  removeEventListener?: (
    type: string,
    listener: (ev: { target?: { value?: DataView } }) => void
  ) => void;
}
interface BluetoothRemoteGATTServiceLite {
  uuid?: string;
  getCharacteristic: (uuid: string) => Promise<BluetoothRemoteGATTCharacteristicLite>;
  getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLite[]>;
}
interface BluetoothRemoteGATTServerLite {
  connect: () => Promise<BluetoothRemoteGATTServerLite>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BluetoothRemoteGATTServiceLite>;
}
export interface BluetoothDeviceHandle {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLite;
}

interface SerialPortLite {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array>;
  writable?: WritableStream<Uint8Array>;
}

const BLE_SERVICE_SCHEMA_A = '12345678-1234-1234-1234-123456789abc';
const BLE_CHAR_FRAME_A = 'aaaaaaaa-bbbb-cccc-dddd-000000000014';
const BLE_CHAR_DEVID_A = 'aaaaaaaa-bbbb-cccc-dddd-000000000008';

const BLE_SERVICE_SCHEMA_B = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const BLE_CHAR_RX_B = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const BLE_CHAR_TX_B = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

const BLE_SERVICE_QUICK_SETUP = '0000fff0-0000-1000-8000-00805f9b34fb';

const SOFTAP_CANDIDATE_HOSTS = ['192.168.4.1', '10.10.7.1'] as const;

export interface DiscoveredProvisioningCandidate {
  id: string;
  displayName: string;
  chipId?: string;
  macAddress?: string;
  model?: string;
  firmwareVersion?: string;
  deviceKey?: string;
  method: InternalProvisioningMethod;
  bleHandle?: BluetoothDeviceHandle;
  localHost?: string;
}

export interface ProvisioningExecutionInput {
  candidate?: DiscoveredProvisioningCandidate | null;
  manualIdentifier?: string;
  deviceName: string;
  roomName?: string;
  category: 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other';
  wifiSsid?: string;
  wifiPassword?: string;
  localHost?: string;
  claimSecret?: string;
  deviceParameters?: Record<string, string>;
  signal?: AbortSignal;
  onStageChange: (stage: OnboardingVisualStage, detail?: string) => void;
}

export interface ProvisioningBackendResponse {
  created: boolean;
  credentials: {
    deviceId: string;
    chipId: string;
    mqttClientId: string;
    mqttUsername?: string | null;
    mqttPasswordPlaintext?: string | null;
    brokerHost: string;
    brokerPort: number;
    brokerTls: boolean;
    mqttTopicPrefix: string;
  };
  deviceKey?: string | null;
  bindToken?: string | null;
  bundles?: {
    bleSchemaAJson: string;
    bleSchemaAKeyValue: string;
    bleSchemaBJson: string;
    softApPayloadJson: string;
    lanZeroconfWifiPlainJson: string;
    lanZeroconfConfigPlainJson: string;
    lanZeroconfConfigEncryptedJson: string;
    serialAtCommands: string[];
  } | null;
}

export interface ProvisioningExecutionOutcome {
  deviceId: string;
  chipId: string;
  deviceName: string;
  created: boolean;
  verifiedOnline: boolean;
  softApDeferredPayload?: string;
}

export interface IProvisioningStrategy {
  readonly method: InternalProvisioningMethod;
  readonly label: string;
  isSupported(): boolean;
  discover?(hintHost?: string): Promise<DiscoveredProvisioningCandidate>;
  execute(input: ProvisioningExecutionInput): Promise<ProvisioningExecutionOutcome>;
  cleanup(): Promise<void>;
}

export function normalizeDeviceIdentifier(raw: string): string {
  const trimmed = raw.trim();
  const prefixes = [
    'GLP-CONFIG-',
    'VESIS-',
    'RELAY-',
    'SWITCH-',
    'GPS-',
    'FLIGO-',
    'TOOUR-',
    'GV50CG-',
    'ESP-'
  ];
  for (const prefix of prefixes) {
    if (trimmed.toUpperCase().startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim();
    }
  }
  return trimmed;
}

function parsePrivateIpv4Octets(host: string): [number, number, number, number] | null {
  const m = host.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const b = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as [
    number,
    number,
    number,
    number
  ];
  if (b.some((n) => n < 0 || n > 255)) return null;
  const isRfc1918 =
    b[0] === 10 || (b[0] === 172 && b[1] >= 16 && b[1] <= 31) || (b[0] === 192 && b[1] === 168);
  return isRfc1918 ? b : null;
}

function resolveClientApiHost(): string {
  const base = String(apiClient.defaults.baseURL ?? '').trim();
  if (base.startsWith('http://') || base.startsWith('https://')) {
    try {
      return new URL(base).hostname;
    } catch {
      /* fallback */
    }
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return '';
}

export function resolveEffectiveBrokerHost(configuredHost: string): string {
  const cfg = configuredHost.trim();
  const reqHost = resolveClientApiHost().trim();
  const isLoopback = (h: string) =>
    !h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0' || h === 'auto';

  if (!reqHost || isLoopback(reqHost)) {
    return cfg || 'localhost';
  }
  if (isLoopback(cfg)) {
    return reqHost;
  }
  const cfgIp = parsePrivateIpv4Octets(cfg);
  const reqIp = parsePrivateIpv4Octets(reqHost);
  if (
    cfgIp &&
    reqIp &&
    (cfgIp[0] !== reqIp[0] || cfgIp[1] !== reqIp[1] || cfgIp[2] !== reqIp[2])
  ) {
    return reqHost;
  }
  return cfg;
}

function rewriteBundleBrokerHost(
  rawJson: string | undefined,
  configuredHost: string,
  effectiveHost: string
): string | undefined {
  if (!rawJson || !effectiveHost || configuredHost === effectiveHost) return rawJson;
  try {
    const obj = JSON.parse(rawJson) as Record<string, unknown>;
    for (const k of ['server', 'mqtt_broker', 'mqtt_server', 'mqttHost', 'broker']) {
      if (typeof obj[k] === 'string' && obj[k] === configuredHost) {
        obj[k] = effectiveHost;
      }
    }
    return JSON.stringify(obj);
  } catch {
    return rawJson;
  }
}

async function verifyBackendRegistrationAndConnectivity(
  deviceId: string,
  waitRounds = 4,
  signal?: AbortSignal
): Promise<boolean> {
  for (let i = 0; i < waitRounds; i++) {
    if (signal?.aborted) return false;
    try {
      const { data } = await apiClient.get<Device>(`/devices/${deviceId}`);
      if (data?.operationalStatus === 'Online') {
        return true;
      }
    } catch {
      /* reintento controlado */
    }
    if (i < waitRounds - 1) {
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  return false;
}

/* ========================================================================== */
/* 1. BleProvisioningStrategy                                                 */
/* ========================================================================== */

export class BleProvisioningStrategy implements IProvisioningStrategy {
  readonly method: InternalProvisioningMethod = 'BLE_GATT_DIRECT';
  readonly label = PROVISIONING_METHOD_PRESENTATION.BLE_GATT_DIRECT.shortLabel;
  private activeServer: BluetoothRemoteGATTServerLite | null = null;

  isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      'bluetooth' in navigator &&
      typeof (navigator as Navigator & { bluetooth?: { requestDevice?: unknown } }).bluetooth
        ?.requestDevice === 'function'
    );
  }

  async discover(): Promise<DiscoveredProvisioningCandidate> {
    if (!this.isSupported()) {
      throw new Error('Bluetooth no está disponible en este navegador.');
    }
    const bt = (navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: unknown) => Promise<BluetoothDeviceHandle>;
      };
    }).bluetooth;

    const device = await bt.requestDevice({
      acceptAllDevices: false,
      filters: [
        { services: [BLE_SERVICE_SCHEMA_A] },
        { services: [BLE_SERVICE_SCHEMA_B] },
        { services: [BLE_SERVICE_QUICK_SETUP] },
        { namePrefix: 'RELAY' },
        { namePrefix: 'VESIS' },
        { namePrefix: 'GPS' },
        { namePrefix: 'GLP' },
        { namePrefix: 'FLIGO' },
        { namePrefix: 'TOOUR' },
        { namePrefix: 'GV50CG' },
        { namePrefix: 'ESP' },
        { namePrefix: 'IoT' }
      ],
      optionalServices: [BLE_SERVICE_SCHEMA_A, BLE_SERVICE_SCHEMA_B, BLE_SERVICE_QUICK_SETUP]
    });

    return {
      id: device.id,
      displayName: device.name || 'Dispositivo cercano',
      method: this.method,
      bleHandle: device
    };
  }

  async execute(input: ProvisioningExecutionInput): Promise<ProvisioningExecutionOutcome> {
    const handle = input.candidate?.bleHandle;
    if (!handle?.gatt) {
      throw new Error('Seleccione primero un dispositivo Bluetooth cercano.');
    }

    input.onStageChange('connecting');
    const server = await handle.gatt.connect();
    this.activeServer = server;

    let service: BluetoothRemoteGATTServiceLite | null = null;
    let schema: 'A' | 'B' = 'A';
    try {
      service = await server.getPrimaryService(BLE_SERVICE_SCHEMA_A);
      schema = 'A';
    } catch {
      try {
        service = await server.getPrimaryService(BLE_SERVICE_SCHEMA_B);
        schema = 'B';
      } catch {
        service = await server.getPrimaryService(BLE_SERVICE_QUICK_SETUP);
        schema = 'A';
      }
    }

    const identity = await this.readIdentity(service, schema, handle.name ?? '');
    const chipId = identity.chipId || normalizeDeviceIdentifier(input.manualIdentifier ?? '');
    if (!chipId) {
      throw new Error('No fue posible identificar el dispositivo seleccionado.');
    }

    input.onStageChange('registeringDevice');
    const capabilities = input.category === 'Other' ? null : [input.category];
    const params: Record<string, string> = { ...(input.deviceParameters ?? {}) };
    if (input.roomName?.trim()) {
      params.room = input.roomName.trim();
    }

    const localWifiSsid = input.wifiSsid?.trim() ?? '';
    const localWifiPassword = input.wifiPassword ?? '';

    const { data: prov } = await apiClient.post<ProvisioningBackendResponse>('/devices/provision', {
      chipId,
      macAddress: identity.mac || null,
      name: input.deviceName.trim() || null,
      model: identity.model || null,
      firmwareVersion: identity.fwVersion || null,
      capabilities,
      pairingMode: 'ble',
      deviceKey: identity.deviceKey || null,
      wifiSsid: localWifiSsid,
      wifiPassword: '',
      deviceParameters: params
    });

    input.onStageChange('configuringWifi');
    const effectiveBrokerHost = resolveEffectiveBrokerHost(prov.credentials.brokerHost);
    const injectLocalWifiJson = (rawJson: string | undefined, includePassAlias: boolean): string | null => {
      if (!rawJson) return null;
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        if (localWifiSsid) {
          parsed.ssid = localWifiSsid;
          parsed.password = localWifiPassword;
          if (includePassAlias) parsed.pass = localWifiPassword;
        }
        return JSON.stringify(parsed);
      } catch {
        return rawJson;
      }
    };
    const frameJson =
      schema === 'B'
        ? injectLocalWifiJson(
            rewriteBundleBrokerHost(
              prov.bundles?.bleSchemaBJson,
              prov.credentials.brokerHost,
              effectiveBrokerHost
            ),
            true
          ) ??
          JSON.stringify({
            action: 'provision',
            ssid: localWifiSsid,
            password: localWifiPassword,
            server: effectiveBrokerHost,
            port: prov.credentials.brokerPort,
            account: prov.credentials.mqttUsername ?? '',
            devicekey: prov.deviceKey ?? '',
            bind_token: prov.bindToken ?? '',
            ...params
          })
        : injectLocalWifiJson(
            rewriteBundleBrokerHost(
              prov.bundles?.bleSchemaAJson,
              prov.credentials.brokerHost,
              effectiveBrokerHost
            ),
            true
          ) ??
          JSON.stringify({
            ssid: localWifiSsid,
            pass: localWifiPassword,
            password: localWifiPassword,
            server: effectiveBrokerHost,
            port: prov.credentials.brokerPort,
            account: prov.credentials.mqttUsername ?? '',
            mqtt_pass: prov.credentials.mqttPasswordPlaintext ?? '',
            device_id: prov.credentials.mqttClientId,
            devicekey: prov.deviceKey ?? '',
            bind_token: prov.bindToken ?? '',
            ...params
          });

    const sanitizeKv = (val: string) => val.replace(/[;\r\n]/g, '');
    const rawKv =
      prov.bundles?.bleSchemaAKeyValue && prov.credentials.brokerHost !== effectiveBrokerHost
        ? prov.bundles.bleSchemaAKeyValue.replace(
            `server=${prov.credentials.brokerHost}`,
            `server=${effectiveBrokerHost}`
          )
        : prov.bundles?.bleSchemaAKeyValue;
    const fallbackKv =
      rawKv && localWifiSsid
        ? rawKv.replace(/(^|;)pass=[^;]*/, `$1pass=${sanitizeKv(localWifiPassword)}`)
        : rawKv;

    input.onStageChange('sendingCredentials');
    await this.writeFrame(service, schema, frameJson, fallbackKv);
    await this.cleanup();

    input.onStageChange('awaitingConnection');
    const verifiedOnline = await verifyBackendRegistrationAndConnectivity(
      prov.credentials.deviceId,
      4,
      input.signal
    );

    return {
      deviceId: prov.credentials.deviceId,
      chipId,
      deviceName: input.deviceName.trim() || handle.name || 'Dispositivo inteligente',
      created: prov.created,
      verifiedOnline
    };
  }

  async cleanup(): Promise<void> {
    try {
      this.activeServer?.disconnect();
    } catch {
      /* ignore */
    } finally {
      this.activeServer = null;
    }
  }

  private async readIdentity(
    service: BluetoothRemoteGATTServiceLite,
    schema: 'A' | 'B',
    advertisedName: string
  ) {
    const decoder = new TextDecoder();
    const charUuid = schema === 'B' ? BLE_CHAR_TX_B : BLE_CHAR_FRAME_A;

    try {
      const char = await service.getCharacteristic(charUuid);
      const parsed = JSON.parse(decoder.decode(await char.readValue())) as Record<string, unknown>;
      const id = String(
        parsed.device_id ?? parsed.chip_id ?? parsed.deviceid ?? parsed.id ?? ''
      ).trim();
      if (id) {
        return {
          chipId: id,
          mac: typeof parsed.mac === 'string' ? parsed.mac.trim() : undefined,
          model:
            typeof parsed.device_type === 'string'
              ? parsed.device_type.trim()
              : typeof parsed.device === 'string'
                ? parsed.device.trim()
                : undefined,
          fwVersion: typeof parsed.version === 'string' ? parsed.version.trim() : undefined,
          deviceKey:
            typeof parsed.device_key === 'string'
              ? parsed.device_key.trim()
              : typeof parsed.devicekey === 'string'
                ? parsed.devicekey.trim()
                : undefined
        };
      }
    } catch {
      /* fallback */
    }

    if (schema === 'A') {
      try {
        const devChar = await service.getCharacteristic(BLE_CHAR_DEVID_A);
        const id = decoder.decode(await devChar.readValue()).trim();
        if (id) return { chipId: id };
      } catch {
        /* fallback */
      }
    }

    const dash = advertisedName.indexOf('-');
    return { chipId: dash >= 0 ? advertisedName.slice(dash + 1).trim() : '' };
  }

  private async writeFrame(
    service: BluetoothRemoteGATTServiceLite,
    schema: 'A' | 'B',
    frameJson: string,
    fallbackKv?: string
  ): Promise<void> {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const uuid = schema === 'B' ? BLE_CHAR_RX_B : BLE_CHAR_FRAME_A;
    const notifyUuid = schema === 'B' ? BLE_CHAR_TX_B : BLE_CHAR_FRAME_A;

    let notifyChar: BluetoothRemoteGATTCharacteristicLite | null = null;
    let ackText = '';
    const onNotify = (ev: { target?: { value?: DataView } }) => {
      if (ev.target?.value) {
        ackText = decoder.decode(ev.target.value).trim();
      }
    };

    try {
      const candidateNotify = await service.getCharacteristic(notifyUuid);
      if (candidateNotify.startNotifications && candidateNotify.addEventListener) {
        await candidateNotify.startNotifications();
        candidateNotify.addEventListener('characteristicvaluechanged', onNotify);
        notifyChar = candidateNotify;
      }
    } catch {
      /* notificaciones opcionales según navegador/firmware */
    }

    const writeBytes = async (
      targetChar: BluetoothRemoteGATTCharacteristicLite,
      payload: string
    ): Promise<void> => {
      const fullBytes = encoder.encode(payload);
      try {
        await targetChar.writeValue(fullBytes);
      } catch (err) {
        if (fullBytes.length <= 180) throw err;
        for (let offset = 0; offset < fullBytes.length; offset += 180) {
          const chunk = fullBytes.slice(offset, offset + 180);
          await targetChar.writeValue(chunk);
        }
      }
    };

    try {
      let wrote = false;
      try {
        const char = await service.getCharacteristic(uuid);
        try {
          await writeBytes(char, frameJson);
          wrote = true;
        } catch {
          if (fallbackKv && schema === 'A') {
            await writeBytes(char, fallbackKv);
            wrote = true;
          }
        }
      } catch {
        /* fallback */
      }

      if (!wrote) {
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c) => c.properties.write || c.properties.writeWithoutResponse
        );
        if (!writable) {
          throw new Error('No se pudo transferir la configuración al dispositivo.');
        }
        await writeBytes(writable, frameJson);
      }

      if (notifyChar) {
        const deadline = Date.now() + 900;
        while (!ackText && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 80));
        }
        const lowerAck = ackText.toLowerCase();
        if (
          lowerAck.startsWith('error:') ||
          lowerAck.includes('"error"') ||
          lowerAck.includes('invalid')
        ) {
          throw new Error(`El dispositivo rechazó la trama Bluetooth: ${ackText}`);
        }
      }
    } finally {
      if (notifyChar?.removeEventListener) {
        try {
          notifyChar.removeEventListener('characteristicvaluechanged', onNotify);
          await notifyChar.stopNotifications?.();
        } catch {
          /* ignore */
        }
      }
    }
  }
}

/* ========================================================================== */
/* 2. SoftApProvisioningStrategy                                              */
/* ========================================================================== */

export class SoftApProvisioningStrategy implements IProvisioningStrategy {
  readonly method: InternalProvisioningMethod = 'WIFI_SOFT_AP';
  readonly label = PROVISIONING_METHOD_PRESENTATION.WIFI_SOFT_AP.shortLabel;

  isSupported(): boolean {
    return true;
  }

  async discover(): Promise<DiscoveredProvisioningCandidate> {
    for (const host of SOFTAP_CANDIDATE_HOSTS) {
      try {
        const resp = await fetch(`http://${host}/device`, { method: 'GET' });
        if (resp.ok) {
          const data = (await resp.json()) as Record<string, unknown>;
          const id = String(data.deviceid ?? data.chipid ?? data.device_id ?? '').trim();
          return {
            id: id || host,
            displayName: id ? `Equipo detectado (${id})` : 'Equipo en modo Wi-Fi',
            chipId: id || undefined,
            model:
              typeof data.device_type === 'string'
                ? data.device_type
                : typeof data.model === 'string'
                  ? data.model
                  : typeof data.type === 'string'
                    ? data.type
                    : undefined,
            deviceKey:
              typeof data.apikey === 'string' &&
              data.apikey !== '00000000-0000-0000-0000-000000000000'
                ? data.apikey
                : undefined,
            method: this.method,
            localHost: host
          };
        }
      } catch {
        /* probar siguiente */
      }
    }
    throw new Error(
      'Aún no se detecta la red temporal del dispositivo. Ingrese el código visible en el nombre Wi-Fi del equipo para preparar su vinculación.'
    );
  }

  async execute(input: ProvisioningExecutionInput): Promise<ProvisioningExecutionOutcome> {
    const chipId = normalizeDeviceIdentifier(
      input.candidate?.chipId ?? input.manualIdentifier ?? ''
    );
    if (!chipId) {
      throw new Error('Indique el código identificador del dispositivo para continuar.');
    }
    if (!input.wifiSsid?.trim()) {
      throw new Error('Ingrese el nombre de la red Wi-Fi de su hogar u oficina.');
    }

    input.onStageChange('registeringDevice');
    const capabilities = input.category === 'Other' ? null : [input.category];
    const params: Record<string, string> = { ...(input.deviceParameters ?? {}) };
    if (input.roomName?.trim()) params.room = input.roomName.trim();

    const localSoftApSsid = input.wifiSsid.trim();
    const localSoftApPassword = input.wifiPassword ?? '';

    const { data: prov } = await apiClient.post<ProvisioningBackendResponse>('/devices/provision', {
      chipId,
      name: input.deviceName.trim() || null,
      model: input.candidate?.model || null,
      capabilities,
      pairingMode: 'softap',
      deviceKey: input.candidate?.deviceKey || null,
      wifiSsid: localSoftApSsid,
      wifiPassword: '',
      deviceParameters: params
    });

    const effectiveBrokerHost = resolveEffectiveBrokerHost(prov.credentials.brokerHost);
    const rewrittenSoftAp =
      rewriteBundleBrokerHost(
        prov.bundles?.softApPayloadJson,
        prov.credentials.brokerHost,
        effectiveBrokerHost
      ) ?? '';
    let payloadJson = rewrittenSoftAp;
    if (rewrittenSoftAp) {
      try {
        const parsed = JSON.parse(rewrittenSoftAp) as Record<string, unknown>;
        parsed.ssid = localSoftApSsid;
        parsed.password = localSoftApPassword;
        payloadJson = JSON.stringify(parsed);
      } catch {
        payloadJson = rewrittenSoftAp;
      }
    }
    input.onStageChange('sendingCredentials');

    let delivered = false;
    for (const host of SOFTAP_CANDIDATE_HOSTS) {
      try {
        const resp = await fetch(`http://${host}/ap`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payloadJson
        });
        if (resp.ok) {
          delivered = true;
          break;
        }
      } catch {
        /* intentar por pasarela local */
      }
    }

    if (!delivered) {
      for (const host of SOFTAP_CANDIDATE_HOSTS) {
        try {
          const { data } = await apiClient.post<{ lanPush?: { success: boolean } }>(
            '/devices/lan-provision',
            {
              host,
              port: 80,
              mode: 'softap',
              chipId,
              wifiSsid: input.wifiSsid.trim(),
              wifiPassword: input.wifiPassword ?? '',
              deviceParameters: params
            }
          );
          if (data.lanPush?.success) {
            delivered = true;
            break;
          }
        } catch {
          /* continúa */
        }
      }
    }

    input.onStageChange('awaitingConnection');
    const verifiedOnline = delivered
      ? await verifyBackendRegistrationAndConnectivity(prov.credentials.deviceId, 4, input.signal)
      : false;

    return {
      deviceId: prov.credentials.deviceId,
      chipId,
      deviceName: input.deviceName.trim() || `Dispositivo ${chipId}`,
      created: prov.created,
      verifiedOnline,
      softApDeferredPayload: delivered ? undefined : payloadJson
    };
  }

  async cleanup(): Promise<void> {}
}

/* ========================================================================== */
/* 3. LocalNetworkProvisioningStrategy                                        */
/* ========================================================================== */

export class LocalNetworkProvisioningStrategy implements IProvisioningStrategy {
  readonly method: InternalProvisioningMethod = 'LOCAL_NETWORK';
  readonly label = PROVISIONING_METHOD_PRESENTATION.LOCAL_NETWORK.shortLabel;

  isSupported(): boolean {
    return true;
  }

  async discover(hintHost?: string): Promise<DiscoveredProvisioningCandidate> {
    if (!hintHost?.trim()) {
      throw new Error('Indique la dirección local del equipo o su código de vinculación.');
    }
    const { data } = await apiClient.post<{
      reachable: boolean;
      chipId?: string | null;
      macAddress?: string | null;
      model?: string | null;
      firmwareVersion?: string | null;
      deviceKey?: string | null;
    }>('/devices/lan-probe', {
      host: hintHost.trim(),
      port: 8081,
      mode: 'lan_zeroconf'
    });

    if (!data.reachable || !data.chipId) {
      throw new Error('No se encontró un dispositivo disponible en la red local indicada.');
    }

    return {
      id: data.chipId,
      displayName: data.model ? `${data.model} (${data.chipId})` : `Dispositivo (${data.chipId})`,
      chipId: data.chipId,
      macAddress: data.macAddress ?? undefined,
      model: data.model ?? undefined,
      firmwareVersion: data.firmwareVersion ?? undefined,
      deviceKey: data.deviceKey ?? undefined,
      method: this.method,
      localHost: hintHost.trim()
    };
  }

  async execute(input: ProvisioningExecutionInput): Promise<ProvisioningExecutionOutcome> {
    const chipId = normalizeDeviceIdentifier(
      input.candidate?.chipId ?? input.manualIdentifier ?? ''
    );
    if (!chipId) {
      throw new Error('Ingrese el identificador del dispositivo en red local.');
    }

    const params: Record<string, string> = { ...(input.deviceParameters ?? {}) };
    if (input.roomName?.trim()) params.room = input.roomName.trim();

    if (input.claimSecret?.trim()) {
      input.onStageChange('registeringDevice');
      const { data: claimed } = await apiClient.post<ProvisioningBackendResponse>(
        '/devices/claim',
        {
          chipId,
          claimSecret: input.claimSecret.trim(),
          name: input.deviceName.trim() || null
        }
      );
      input.onStageChange('awaitingConnection');
      const verifiedOnline = await verifyBackendRegistrationAndConnectivity(
        claimed.credentials.deviceId,
        3,
        input.signal
      );
      return {
        deviceId: claimed.credentials.deviceId,
        chipId,
        deviceName: input.deviceName.trim() || `Dispositivo ${chipId}`,
        created: claimed.created,
        verifiedOnline
      };
    }

    input.onStageChange('connecting');
    const capabilities = input.category === 'Other' ? null : [input.category];

    input.onStageChange('sendingCredentials');
    const { data } = await apiClient.post<{
      provisioning: ProvisioningBackendResponse;
    }>('/devices/lan-provision', {
      host: (input.localHost ?? input.candidate?.localHost ?? '').trim(),
      port: 8081,
      mode: 'lan_zeroconf',
      encrypt: Boolean(input.candidate?.deviceKey),
      chipId,
      macAddress: input.candidate?.macAddress ?? null,
      name: input.deviceName.trim() || null,
      model: input.candidate?.model ?? null,
      firmwareVersion: input.candidate?.firmwareVersion ?? null,
      capabilities,
      deviceKey: input.candidate?.deviceKey ?? null,
      wifiSsid: input.wifiSsid?.trim() ?? '',
      wifiPassword: input.wifiPassword ?? '',
      deviceParameters: params
    });

    input.onStageChange('awaitingConnection');
    const verifiedOnline = await verifyBackendRegistrationAndConnectivity(
      data.provisioning.credentials.deviceId,
      4,
      input.signal
    );

    return {
      deviceId: data.provisioning.credentials.deviceId,
      chipId,
      deviceName: input.deviceName.trim() || `Dispositivo ${chipId}`,
      created: data.provisioning.created,
      verifiedOnline
    };
  }

  async cleanup(): Promise<void> {}
}

/* ========================================================================== */
/* 4. UsbSerialProvisioningStrategy                                           */
/* ========================================================================== */

export class UsbSerialProvisioningStrategy implements IProvisioningStrategy {
  readonly method: InternalProvisioningMethod = 'USB_SERIAL';
  readonly label = PROVISIONING_METHOD_PRESENTATION.USB_SERIAL.shortLabel;
  private openPort: SerialPortLite | null = null;

  isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      'serial' in navigator &&
      typeof (navigator as Navigator & { serial?: { requestPort?: unknown } }).serial
        ?.requestPort === 'function'
    );
  }

  async execute(input: ProvisioningExecutionInput): Promise<ProvisioningExecutionOutcome> {
    if (!this.isSupported()) {
      throw new Error('La conexión directa por cable requiere un navegador compatible en escritorio.');
    }

    input.onStageChange('connecting');
    const serial = (navigator as unknown as {
      serial: { requestPort: () => Promise<SerialPortLite> };
    }).serial;

    const port = await serial.requestPort();
    await port.open({ baudRate: 115200 });
    this.openPort = port;

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const exchange = async (line: string, waitMs = 350): Promise<string> => {
      if (!port.writable) return '';
      const writer = port.writable.getWriter();
      try {
        await writer.write(encoder.encode(`${line}\r\n`));
      } finally {
        writer.releaseLock();
      }
      if (!port.readable) return '';
      const reader = port.readable.getReader();
      let buf = '';
      const timer = setTimeout(() => {
        reader.cancel().catch(() => {});
      }, waitMs);
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) buf += decoder.decode(value, { stream: true });
          if (buf.includes('\n')) break;
        }
      } catch {
        /* fin de lectura */
      } finally {
        clearTimeout(timer);
        reader.releaseLock();
      }
      return buf;
    };

    let chipId = normalizeDeviceIdentifier(input.manualIdentifier ?? '');
    if (!chipId) {
      const devOut = await exchange('AT+DEVID?');
      const m1 = devOut.match(/\+DEVID:([A-Za-z0-9_-]+)/i);
      if (m1?.[1]) {
        chipId = m1[1].trim();
      } else {
        const chipOut = await exchange('AT+CHIPID?');
        const m2 = chipOut.match(/\+CHIPID:([A-Za-z0-9_-]+)/i);
        if (m2?.[1]) chipId = m2[1].trim();
      }
    }

    if (!chipId) {
      throw new Error('No se pudo leer el identificador del equipo conectado. Ingréselo manualmente.');
    }

    input.onStageChange('registeringDevice');
    const capabilities = input.category === 'Other' ? null : [input.category];
    const params: Record<string, string> = { ...(input.deviceParameters ?? {}) };
    if (input.roomName?.trim()) params.room = input.roomName.trim();

    const localUsbSsid = input.wifiSsid?.trim() ?? '';
    const localUsbPassword = input.wifiPassword ?? '';

    const { data: prov } = await apiClient.post<ProvisioningBackendResponse>('/devices/provision', {
      chipId,
      name: input.deviceName.trim() || null,
      capabilities,
      pairingMode: 'usb_serial',
      wifiSsid: localUsbSsid,
      wifiPassword: '',
      deviceParameters: params
    });

    const patchJsonWifi = (raw: string, includePassAlias: boolean): string => {
      if (!localUsbSsid) return raw;
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        parsed.ssid = localUsbSsid;
        parsed.password = localUsbPassword;
        if (includePassAlias) parsed.pass = localUsbPassword;
        return JSON.stringify(parsed);
      } catch {
        return raw;
      }
    };

    input.onStageChange('sendingCredentials');
    for (const cmd of prov.bundles?.serialAtCommands ?? []) {
      const patchedCmd = cmd.startsWith('AT+PROV=')
        ? `AT+PROV=${patchJsonWifi(cmd.slice('AT+PROV='.length), false)}`
        : cmd;
      await exchange(patchedCmd, 180);
    }
    if (prov.bundles?.bleSchemaAJson) {
      await exchange(patchJsonWifi(prov.bundles.bleSchemaAJson, true), 250);
    }

    await this.cleanup();
    input.onStageChange('awaitingConnection');
    const verifiedOnline = await verifyBackendRegistrationAndConnectivity(
      prov.credentials.deviceId,
      4,
      input.signal
    );

    return {
      deviceId: prov.credentials.deviceId,
      chipId,
      deviceName: input.deviceName.trim() || `Dispositivo ${chipId}`,
      created: prov.created,
      verifiedOnline
    };
  }

  async cleanup(): Promise<void> {
    try {
      await this.openPort?.close();
    } catch {
      /* ignore */
    } finally {
      this.openPort = null;
    }
  }
}

/* ========================================================================== */
/* Orquestador Central: ProvisioningManager                                   */
/* ========================================================================== */

export class ProvisioningManager {
  private readonly strategies = new Map<InternalProvisioningMethod, IProvisioningStrategy>();

  constructor() {
    const list: IProvisioningStrategy[] = [
      new BleProvisioningStrategy(),
      new SoftApProvisioningStrategy(),
      new LocalNetworkProvisioningStrategy(),
      new UsbSerialProvisioningStrategy()
    ];
    for (const s of list) {
      this.strategies.set(s.method, s);
    }
  }

  getStrategy(method: InternalProvisioningMethod): IProvisioningStrategy {
    const strategy = this.strategies.get(method);
    if (!strategy) {
      throw new Error('Método de incorporación no disponible.');
    }
    return strategy;
  }

  classifyTerminalStage(error: unknown): { stage: OnboardingVisualStage; message: string } {
    const raw =
      (error as { response?: { data?: { error?: string; detail?: string } }; message?: string })
        ?.response?.data?.error ??
      (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
      (error instanceof Error ? error.message : String(error ?? ''));

    const lower = raw.toLowerCase();
    if (
      lower.includes('otro tenant') ||
      lower.includes('otra cuenta') ||
      lower.includes('pertenece a') ||
      lower.includes('already')
    ) {
      return {
        stage: 'alreadyBound',
        message: 'Este dispositivo ya se encuentra vinculado a otra cuenta.'
      };
    }
    if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('tiempo de espera')) {
      return {
        stage: 'timeout',
        message: 'Tiempo de espera agotado. Verifique que el dispositivo esté encendido y cercano.'
      };
    }
    return {
      stage: 'pairingError',
      message: sanitizeUserFacingError(raw, 'No se pudo completar la vinculación del dispositivo.')
    };
  }

  async cleanupAll(): Promise<void> {
    for (const s of this.strategies.values()) {
      await s.cleanup();
    }
  }
}

