import React, { useState } from 'react';
import {
  Bluetooth,
  Wifi,
  Cpu,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Loader2,
  Radio,
  Terminal,
  Copy,
  Check,
  Sliders,
  Key,
  RefreshCw,
  Network
} from 'lucide-react';
import { apiClient } from '../shared/api/client';
import { Badge, Button, FloatingInput, FloatingSelect, cn } from '../shared/ui';

/* ========================================================================== */
/* Tipos mínimos de Web Bluetooth y Web Serial                                */
/* ========================================================================== */
interface BluetoothRemoteGATTCharacteristicLite {
  uuid: string;
  properties: { read: boolean; write: boolean; writeWithoutResponse: boolean };
  readValue: () => Promise<DataView>;
  writeValue: (data: BufferSource) => Promise<void>;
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
interface BluetoothDeviceLite {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLite;
}
interface BluetoothLite {
  requestDevice: (options: {
    acceptAllDevices?: boolean;
    filters?: Array<{ namePrefix?: string; services?: string[] }>;
    optionalServices?: string[];
  }) => Promise<BluetoothDeviceLite>;
}

interface SerialPortLite {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array>;
  writable?: WritableStream<Uint8Array>;
}
interface SerialLite {
  requestPort: () => Promise<SerialPortLite>;
}

declare global {
  interface Navigator {
    bluetooth?: BluetoothLite;
    serial?: SerialLite;
  }
}

interface BleProvisioningModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTenantId: string;
  onDeviceProvisioned: (deviceData: {
    name: string;
    chipId: string;
    category: string;
    groupName: string;
  }) => void;
}

type TransportMode = 'ble' | 'softap' | 'lan' | 'serial';
type Step = 'intro' | 'ble-scan' | 'wifi-config' | 'identity' | 'submitting' | 'done' | 'error';

// Esquema BLE A: Relay_Wifi_Esp32, GPS-ESP32, GLP_Presure
const PROVISIONING_SERVICE_A_UUID = '12345678-1234-1234-1234-123456789abc';
const PROVISIONING_FRAME_CHAR_A_UUID = 'aaaaaaaa-bbbb-cccc-dddd-000000000014';
const PROVISIONING_DEVID_CHAR_A_UUID = 'aaaaaaaa-bbbb-cccc-dddd-000000000008';

// Esquema BLE B: FligoV0.0.1, Toour_IoT, PSC-B67-GL (ESP32)
const PROVISIONING_SERVICE_B_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const PROVISIONING_RX_CHAR_B_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const PROVISIONING_TX_CHAR_B_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

interface DiscoveredBleDevice {
  nativeDevice: BluetoothDeviceLite;
  name: string;
}

interface ProvisioningCredentials {
  deviceId: string;
  chipId: string;
  mqttClientId: string;
  mqttUsername?: string | null;
  mqttPasswordPlaintext?: string | null;
  brokerHost: string;
  brokerPort: number;
  brokerTls: boolean;
  mqttTopicPrefix: string;
}

interface ProvisioningBundles {
  bleSchemaAJson: string;
  bleSchemaAKeyValue: string;
  bleSchemaBJson: string;
  softApPayloadJson: string;
  lanZeroconfWifiPlainJson: string;
  lanZeroconfConfigPlainJson: string;
  lanZeroconfConfigEncryptedJson: string;
  serialAtCommands: string[];
}

interface ProvisioningResult {
  created: boolean;
  credentials: ProvisioningCredentials;
  deviceKey?: string | null;
  bindToken?: string | null;
  pairingMode?: string | null;
  bundles?: ProvisioningBundles | null;
}

interface LanProbeResult {
  reachable: boolean;
  host: string;
  port: number;
  mode: string;
  chipId?: string | null;
  macAddress?: string | null;
  model?: string | null;
  firmwareVersion?: string | null;
  deviceKey?: string | null;
  currentSsid?: string | null;
  switchState?: string | null;
  startupMode?: string | null;
  pulseEnabled?: boolean | null;
  pulseWidthMs?: number | null;
  sledOnline?: boolean | null;
  rssiDbm?: number | null;
  errorMessage?: string | null;
}

export const BleProvisioningModal: React.FC<BleProvisioningModalProps> = ({
  isOpen,
  onClose,
  currentTenantId: _currentTenantId,
  onDeviceProvisioned
}) => {
  const isBluetoothSupported =
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof navigator.bluetooth?.requestDevice === 'function';

  const isSerialSupported =
    typeof navigator !== 'undefined' &&
    'serial' in navigator &&
    typeof navigator.serial?.requestPort === 'function';

  const [mode, setMode] = useState<TransportMode>(isBluetoothSupported ? 'ble' : 'softap');
  const [step, setStep] = useState<Step>('intro');
  const [error, setError] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // BLE state
  const [discovered, setDiscovered] = useState<DiscoveredBleDevice | null>(null);

  // Identidad común y Wi-Fi
  const [manualChipId, setManualChipId] = useState('');
  const [discoveredMac, setDiscoveredMac] = useState('');
  const [discoveredModel, setDiscoveredModel] = useState('');
  const [discoveredFw, setDiscoveredFw] = useState('');
  const [discoveredDeviceKey, setDiscoveredDeviceKey] = useState('');

  const [ssid, setSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [security, setSecurity] = useState<'WPA2' | 'WPA3' | 'Open'>('WPA2');

  const [deviceName, setDeviceName] = useState('');
  const [category, setCategory] = useState<'Switch' | 'Gps' | 'LevelTelemetry' | 'Other'>('Switch');
  const [groupName, setGroupName] = useState('');
  const [showAdvancedParams, setShowAdvancedParams] = useState(false);

  // Parámetros específicos del firmware
  const [startupMode, setStartupMode] = useState<'off' | 'on' | 'stay'>('stay');
  const [pulseEnabled, setPulseEnabled] = useState<'off' | 'on'>('off');
  const [pulseWidthMs, setPulseWidthMs] = useState('1000');
  const [sledOnline, setSledOnline] = useState<'on' | 'off'>('on');

  const [apn, setApn] = useState('');
  const [apnUser, setApnUser] = useState('');
  const [apnPass, setApnPass] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [sensitivity, setSensitivity] = useState('2.5');
  const [rolloverAngle, setRolloverAngle] = useState('45');

  const [tankRadiusCm, setTankRadiusCm] = useState('50');
  const [tankLengthCm, setTankLengthCm] = useState('200');
  const [propaneFraction, setPropaneFraction] = useState('0.6');

  const [transportCode, setTransportCode] = useState('');
  const [driverDni, setDriverDni] = useState('');
  const [placa, setPlaca] = useState('');

  // SoftAP & LAN state
  const [softApIp, setSoftApIp] = useState<'192.168.4.1' | '10.10.7.1'>('192.168.4.1');
  const [lanHost, setLanHost] = useState('192.168.1.50');
  const [lanPort, setLanPort] = useState('8081');
  const [lanEncrypt, setLanEncrypt] = useState(false);
  const [lanSubMode, setLanSubMode] = useState<'zeroconf' | 'claim'>('zeroconf');
  const [claimSecret, setClaimSecret] = useState('');
  const [probingLan, setProbingLan] = useState(false);
  const [injectingSoftAp, setInjectingSoftAp] = useState(false);
  const [softApInjectStatus, setSoftApInjectStatus] = useState<string>('');

  // Resultado aprovisionado
  const [provisionedData, setProvisionedData] = useState<ProvisioningResult | null>(null);
  const [result, setResult] = useState<{ chipId: string; created: boolean } | null>(null);

  const reset = () => {
    setStep('intro');
    setError('');
    setDiscovered(null);
    setResult(null);
    setProvisionedData(null);
    setSoftApInjectStatus('');
    setManualChipId('');
    setDiscoveredMac('');
    setDiscoveredModel('');
    setDiscoveredFw('');
    setDiscoveredDeviceKey('');
    setSsid('');
    setWifiPassword('');
    setDeviceName('');
    setGroupName('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      /* ignore */
    }
  };

  const buildDeviceParameters = (): Record<string, string> => {
    const params: Record<string, string> = {};
    if (apn.trim()) params.apn = apn.trim();
    if (apnUser.trim()) params.apn_user = apnUser.trim();
    if (apnPass.trim()) params.apn_pass = apnPass.trim();

    if (category === 'Switch') {
      params.startup = startupMode;
      params.pulse = pulseEnabled;
      params.pulseWidth = pulseWidthMs;
      params.sledOnline = sledOnline;
    } else if (category === 'Gps') {
      if (emergencyPhone.trim()) params.emergency_phone = emergencyPhone.trim();
      if (sensitivity.trim()) params.sensitivity = sensitivity.trim();
      if (rolloverAngle.trim()) params.rollover_angle = rolloverAngle.trim();
    } else if (category === 'LevelTelemetry') {
      if (tankRadiusCm.trim()) params.tank_radius_cm = tankRadiusCm.trim();
      if (tankLengthCm.trim()) params.tank_length_cm = tankLengthCm.trim();
      if (propaneFraction.trim()) params.propane_fraction = propaneFraction.trim();
    } else if (category === 'Other') {
      if (transportCode.trim()) params.transport_code = transportCode.trim();
      if (driverDni.trim()) params.driver_dni = driverDni.trim();
      if (placa.trim()) params.placa = placa.trim();
    }
    return params;
  };

  const inferCategoryFromNameOrModel = (hint: string) => {
    const upper = hint.toUpperCase();
    if (upper.includes('RELAY') || upper.includes('VESIS') || upper.includes('PSC-B67')) {
      setCategory('Switch');
    } else if (upper.includes('GLP')) {
      setCategory('LevelTelemetry');
    } else if (upper.includes('GPS') || upper.includes('TRACKER')) {
      setCategory('Gps');
    } else if (upper.includes('FLIGO') || upper.includes('TOOUR')) {
      setCategory('Other');
    }
  };

  // =========================================================================
  // MODO 1: BLUETOOTH (BLE GATT Dual Schema A y B)
  // =========================================================================
  const scanBle = async () => {
    setError('');
    if (!isBluetoothSupported) {
      setError('Este navegador o PC no dispone de Web Bluetooth. Usa las pestañas SoftAP Wi-Fi, Red Local LAN o Cable USB.');
      return;
    }
    try {
      const bt = navigator.bluetooth!;
      const device = await bt.requestDevice({
        acceptAllDevices: false,
        filters: [
          { services: [PROVISIONING_SERVICE_A_UUID] },
          { services: [PROVISIONING_SERVICE_B_UUID] },
          { namePrefix: 'RELAY' },
          { namePrefix: 'GPS' },
          { namePrefix: 'GLP' },
          { namePrefix: 'VESIS' },
          { namePrefix: 'FLIGO' },
          { namePrefix: 'TOOUR' },
          { namePrefix: 'ESP' },
          { namePrefix: 'IoT' },
          { namePrefix: 'TRACKER' }
        ],
        optionalServices: [PROVISIONING_SERVICE_A_UUID, PROVISIONING_SERVICE_B_UUID]
      });
      const name = device.name ?? 'Dispositivo IoT';
      setDiscovered({ nativeDevice: device, name });
      setDeviceName(device.name ?? '');
      inferCategoryFromNameOrModel(name);
      setStep('wifi-config');
    } catch (e) {
      const err = e as DOMException;
      if (err.name === 'NotFoundError') {
        setError('No se seleccionó ningún dispositivo. Verifica que esté en Modo Emparejamiento Rápido (pulsación larga de 5s) o usa SoftAP Wi-Fi / LAN / USB.');
      } else {
        setError((e as Error).message || 'No se pudo abrir el selector Bluetooth.');
      }
    }
  };

  const submitBle = async () => {
    if (!discovered) return;
    setStep('submitting');
    setError('');

    let gatt: BluetoothRemoteGATTServerLite | undefined;
    try {
      gatt = await discovered.nativeDevice.gatt?.connect();
      if (!gatt) throw new Error('No se pudo establecer la conexión GATT con el dispositivo.');

      let service: BluetoothRemoteGATTServiceLite | null = null;
      let schema: 'A' | 'B' = 'A';

      try {
        service = await gatt.getPrimaryService(PROVISIONING_SERVICE_A_UUID);
        schema = 'A';
      } catch {
        try {
          service = await gatt.getPrimaryService(PROVISIONING_SERVICE_B_UUID);
          schema = 'B';
        } catch {
          throw new Error(
            'El dispositivo no expone ninguno de los servicios GATT de aprovisionamiento compatibles.'
          );
        }
      }

      const identity = await readBleIdentity(service, schema, discovered.name);
      if (!identity.chipId) {
        throw new Error('El dispositivo no entregó su ChipId por Bluetooth.');
      }

      const capabilities = category === 'Other' ? null : [category];
      const deviceParams = buildDeviceParameters();

      const res = await apiClient.post<ProvisioningResult>('/devices/provision', {
        chipId: identity.chipId,
        macAddress: identity.mac || null,
        name: deviceName.trim() || null,
        model: identity.model || null,
        firmwareVersion: identity.fwVersion || null,
        capabilities,
        pairingMode: 'ble',
        deviceKey: identity.deviceKey || null,
        wifiSsid: ssid.trim(),
        wifiPassword,
        deviceParameters: deviceParams
      });

      const prov = res.data;
      setProvisionedData(prov);

      const frameJson =
        schema === 'B'
          ? prov.bundles?.bleSchemaBJson ??
            JSON.stringify({
              action: 'provision',
              ssid: ssid.trim(),
              password: wifiPassword,
              server: prov.credentials.brokerHost,
              port: prov.credentials.brokerPort,
              account: prov.credentials.mqttUsername ?? '',
              devicekey: prov.deviceKey ?? '',
              bind_token: prov.bindToken ?? '',
              ...deviceParams
            })
          : prov.bundles?.bleSchemaAJson ??
            JSON.stringify({
              ssid: ssid.trim(),
              pass: wifiPassword,
              password: wifiPassword,
              server: prov.credentials.brokerHost,
              port: prov.credentials.brokerPort,
              account: prov.credentials.mqttUsername ?? '',
              mqtt_pass: prov.credentials.mqttPasswordPlaintext ?? '',
              device_id: prov.credentials.mqttClientId,
              devicekey: prov.deviceKey ?? '',
              bind_token: prov.bindToken ?? '',
              ...deviceParams
            });

      await writeBleProvisioningFrame(
        service,
        schema,
        frameJson,
        prov.bundles?.bleSchemaAKeyValue
      );

      setResult({ chipId: identity.chipId, created: prov.created });
      onDeviceProvisioned({
        name: deviceName.trim() || `Dispositivo ${identity.chipId}`,
        chipId: identity.chipId,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (e) {
      const apiErr = e as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Fallo al aprovisionar el dispositivo por Bluetooth.');
      setStep('error');
    } finally {
      try {
        gatt?.disconnect();
      } catch {
        /* ignore */
      }
    }
  };

  // =========================================================================
  // MODO 2: SOFTAP COMPATIBLE (192.168.4.1 / 10.10.7.1 — Sin Bluetooth / ESP8266 / PC)
  // =========================================================================
  const normalizeChipIdInput = (raw: string): string => {
    const trimmed = raw.trim();
    const prefixes = ['GLP-CONFIG-', 'VESIS-', 'RELAY-', 'GPS-', 'FLIGO-', 'TOOUR-', 'ITEAD-', 'ESP-'];
    for (const p of prefixes) {
      if (trimmed.toUpperCase().startsWith(p)) {
        return trimmed.slice(p.length).trim();
      }
    }
    return trimmed;
  };

  const preMintSoftApBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanChipId = normalizeChipIdInput(manualChipId);
    if (!cleanChipId) {
      setError('Ingresa el ChipId o el nombre de la red Wi-Fi del equipo (p.ej. VESIS-A1B2C3 o 1000ae6123).');
      return;
    }
    if (!ssid.trim()) {
      setError('Ingresa el SSID de la red Wi-Fi a la que se conectará el dispositivo.');
      return;
    }

    setStep('submitting');
    try {
      const capabilities = category === 'Other' ? null : [category];
      const deviceParams = buildDeviceParameters();

      const res = await apiClient.post<ProvisioningResult>('/devices/provision', {
        chipId: cleanChipId,
        macAddress: discoveredMac || null,
        name: deviceName.trim() || null,
        model: discoveredModel || null,
        firmwareVersion: discoveredFw || null,
        capabilities,
        pairingMode: 'softap',
        deviceKey: discoveredDeviceKey || null,
        wifiSsid: ssid.trim(),
        wifiPassword,
        deviceParameters: deviceParams
      });

      setProvisionedData(res.data);
      setResult({ chipId: cleanChipId, created: res.data.created });
      onDeviceProvisioned({
        name: deviceName.trim() || `Dispositivo ${cleanChipId}`,
        chipId: cleanChipId,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (err) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'No se pudo generar el paquete SoftAP.');
      setStep('intro');
    }
  };

  const probeSoftApDirect = async () => {
    setError('');
    setSoftApInjectStatus('Consultando http://' + softApIp + '/device ...');
    try {
      const resp = await fetch(`http://${softApIp}/device`, { method: 'GET' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as Record<string, unknown>;
      const id = String(data.deviceid ?? data.chipid ?? data.device_id ?? '').trim();
      if (id) setManualChipId(id);
      if (typeof data.apikey === 'string' && data.apikey !== '00000000-0000-0000-0000-000000000000') {
        setDiscoveredDeviceKey(data.apikey);
      }
      if (typeof data.device_type === 'string' || typeof data.model === 'string') {
        const m = String(data.device_type ?? data.model);
        setDiscoveredModel(m);
        inferCategoryFromNameOrModel(m);
      }
      setSoftApInjectStatus(`Equipo detectado en ${softApIp}: ChipId=${id || 'OK'}`);
    } catch {
      // Fallback: intentar por el conector LAN del backend si corre en la misma máquina
      try {
        const res = await apiClient.post<LanProbeResult>('/devices/lan-probe', {
          host: softApIp,
          port: 80,
          mode: 'softap'
        });
        if (res.data.reachable && res.data.chipId) {
          setManualChipId(res.data.chipId);
          setSoftApInjectStatus(`Equipo detectado vía conector local: ChipId=${res.data.chipId}`);
          return;
        }
      } catch {
        /* ignore */
      }
      setSoftApInjectStatus(
        `No se pudo leer http://${softApIp}/device directamente. Puedes ingresar el ChipId del SSID Wi-Fi (ej. VESIS-<ChipId>) para pre-generar el paquete antes de cambiar de red.`
      );
    }
  };

  const injectToSoftApNow = async () => {
    if (!provisionedData?.bundles?.softApPayloadJson) return;
    setInjectingSoftAp(true);
    setSoftApInjectStatus('');
    try {
      const resp = await fetch(`http://${softApIp}/ap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: provisionedData.bundles.softApPayloadJson
      });
      if (resp.ok) {
        setSoftApInjectStatus('¡Credenciales inyectadas con éxito en http://' + softApIp + '/ap! El dispositivo se está reiniciando para conectarse a tu Wi-Fi.');
        return;
      }
      throw new Error(`HTTP ${resp.status}`);
    } catch {
      try {
        const res = await apiClient.post<{ lanPush?: { success: boolean } }>('/devices/lan-provision', {
          host: softApIp,
          port: 80,
          mode: 'softap',
          chipId: provisionedData.credentials.chipId,
          wifiSsid: ssid.trim(),
          wifiPassword,
          deviceParameters: buildDeviceParameters()
        });
        if (res.data.lanPush?.success) {
          setSoftApInjectStatus('¡Credenciales inyectadas vía conector local! El equipo se está reiniciando.');
          return;
        }
      } catch {
        /* ignore */
      }
      setSoftApInjectStatus(
        'Conéctate al Wi-Fi del dispositivo y vuelve a pulsar "Inyectar en ' +
          softApIp +
          '", o ejecuta el comando PowerShell / cURL copiable de abajo.'
      );
    } finally {
      setInjectingSoftAp(false);
    }
  };

  // =========================================================================
  // MODO 3: RED LOCAL LAN (:8081 /zeroconf/* y Reclamación BindToken)
  // =========================================================================
  const probeLanDevice = async () => {
    setError('');
    setProbingLan(true);
    try {
      const portNum = parseInt(lanPort, 10) || 8081;
      const res = await apiClient.post<LanProbeResult>('/devices/lan-probe', {
        host: lanHost.trim(),
        port: portNum,
        mode: 'lan_zeroconf',
        deviceKey: discoveredDeviceKey.trim() || null
      });
      const info = res.data;
      if (!info.reachable) {
        setError(
          `No se alcanzó ${lanHost}:${portNum} desde el servidor (${info.errorMessage || 'sin respuesta'}). Puedes indicar el ChipId manualmente para generar el paquete LAN.`
        );
        return;
      }
      if (info.chipId) setManualChipId(info.chipId);
      if (info.macAddress) setDiscoveredMac(info.macAddress);
      if (info.model) {
        setDiscoveredModel(info.model);
        inferCategoryFromNameOrModel(info.model);
      }
      if (info.firmwareVersion) setDiscoveredFw(info.firmwareVersion);
      if (info.deviceKey) setDiscoveredDeviceKey(info.deviceKey);
      if (info.currentSsid && !ssid) setSsid(info.currentSsid);
    } catch (err) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Error al sondear el dispositivo en LAN.');
    } finally {
      setProbingLan(false);
    }
  };

  const submitLanOrClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanChipId = normalizeChipIdInput(manualChipId);
    if (!cleanChipId) {
      setError('El ChipId del dispositivo es obligatorio.');
      return;
    }

    setStep('submitting');
    try {
      if (lanSubMode === 'claim') {
        if (!claimSecret.trim() || claimSecret.trim().length < 6) {
          throw new Error('Ingresa el BindToken o DeviceKey (mínimo 6 caracteres) para reclamar el equipo.');
        }
        const res = await apiClient.post<ProvisioningResult>('/devices/claim', {
          chipId: cleanChipId,
          claimSecret: claimSecret.trim(),
          name: deviceName.trim() || null,
          model: discoveredModel || null,
          macAddress: discoveredMac || null
        });
        setProvisionedData(res.data);
        setResult({ chipId: cleanChipId, created: res.data.created });
        onDeviceProvisioned({
          name: deviceName.trim() || `Dispositivo ${cleanChipId}`,
          chipId: cleanChipId,
          category,
          groupName: groupName.trim() || 'Default'
        });
        setStep('done');
        return;
      }

      const portNum = parseInt(lanPort, 10) || 8081;
      const capabilities = category === 'Other' ? null : [category];
      const deviceParams = buildDeviceParameters();

      const res = await apiClient.post<{
        provisioning: ProvisioningResult;
        lanPush?: { success: boolean; errorMessage?: string | null };
      }>('/devices/lan-provision', {
        host: lanHost.trim(),
        port: portNum,
        mode: 'lan_zeroconf',
        encrypt: lanEncrypt,
        chipId: cleanChipId,
        macAddress: discoveredMac || null,
        name: deviceName.trim() || null,
        model: discoveredModel || null,
        firmwareVersion: discoveredFw || null,
        capabilities,
        deviceKey: discoveredDeviceKey.trim() || null,
        wifiSsid: ssid.trim(),
        wifiPassword,
        deviceParameters: deviceParams
      });

      const prov = res.data.provisioning;
      setProvisionedData(prov);
      setResult({ chipId: cleanChipId, created: prov.created });
      onDeviceProvisioned({
        name: deviceName.trim() || `Dispositivo ${cleanChipId}`,
        chipId: cleanChipId,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (err) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Fallo en la adopción por Red Local LAN.');
      setStep('intro');
    }
  };

  // =========================================================================
  // MODO 4: CABLE USB (Web Serial UART 115200 bps — Comandos AT+ y JSON)
  // =========================================================================
  const submitUsbSerial = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isSerialSupported) {
      setError('Tu navegador no soporta Web Serial. Usa Chrome o Edge en escritorio o adopta por SoftAP / LAN.');
      return;
    }

    setStep('submitting');
    let port: SerialPortLite | null = null;
    try {
      port = await navigator.serial!.requestPort();
      await port.open({ baudRate: 115200 });

      const encoder = new TextEncoder();
      const decoder = new TextDecoder();

      const sendAndReadSerial = async (cmd: string, waitMs = 350): Promise<string> => {
        if (!port?.writable) return '';
        const writer = port.writable.getWriter();
        try {
          await writer.write(encoder.encode(cmd + '\r\n'));
        } finally {
          writer.releaseLock();
        }
        if (!port.readable) return '';
        const reader = port.readable.getReader();
        let buffer = '';
        const timeout = setTimeout(() => {
          reader.cancel().catch(() => {});
        }, waitMs);
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) buffer += decoder.decode(value, { stream: true });
            if (buffer.includes('\n')) break;
          }
        } catch {
          /* timeout */
        } finally {
          clearTimeout(timeout);
          reader.releaseLock();
        }
        return buffer;
      };

      let chipId = normalizeChipIdInput(manualChipId);
      let model = discoveredModel;
      let fw = discoveredFw;

      if (!chipId) {
        const devIdOut = await sendAndReadSerial('AT+DEVID?');
        const matchDev = devIdOut.match(/\+DEVID:([A-Za-z0-9_-]+)/i);
        if (matchDev?.[1]) {
          chipId = matchDev[1].trim();
        } else {
          const chipOut = await sendAndReadSerial('AT+CHIPID?');
          const matchChip = chipOut.match(/\+CHIPID:([A-Za-z0-9_-]+)/i);
          if (matchChip?.[1]) chipId = matchChip[1].trim();
        }
      }

      const modelOut = await sendAndReadSerial('AT+DEVMODEL?', 250);
      const matchModel = modelOut.match(/\+DEVMODEL:([^\r\n]+)/i);
      if (matchModel?.[1]) model = matchModel[1].trim();

      const verOut = await sendAndReadSerial('AT+VER', 250);
      const matchVer = verOut.match(/\+VER:([^\r\n]+)/i);
      if (matchVer?.[1]) fw = matchVer[1].trim();

      if (!chipId) {
        throw new Error(
          'No se recibió respuesta AT+DEVID? ni AT+CHIPID? por el puerto USB. Puedes escribir el ChipId manualmente e intentar de nuevo.'
        );
      }

      const capabilities = category === 'Other' ? null : [category];
      const deviceParams = buildDeviceParameters();

      const res = await apiClient.post<ProvisioningResult>('/devices/provision', {
        chipId,
        name: deviceName.trim() || null,
        model: model || null,
        firmwareVersion: fw || null,
        capabilities,
        pairingMode: 'serial_at',
        wifiSsid: ssid.trim(),
        wifiPassword,
        deviceParameters: deviceParams
      });

      const prov = res.data;
      setProvisionedData(prov);

      if (prov.bundles?.softApPayloadJson) {
        await sendAndReadSerial(`AT+PROV=${prov.bundles.softApPayloadJson}`, 400);
        await sendAndReadSerial(prov.bundles.softApPayloadJson, 400);
      }

      setResult({ chipId, created: prov.created });
      onDeviceProvisioned({
        name: deviceName.trim() || `Dispositivo ${chipId}`,
        chipId,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (err) {
      const apiErr = err as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Fallo al aprovisionar por Cable USB.');
      setStep('intro');
    } finally {
      try {
        await port?.close();
      } catch {
        /* ignore */
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4"
      onClick={close}
    >
      <div
        className="mt-10 mb-10 w-full max-w-2xl rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-5 py-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[var(--iot-accent-500)]" />
            <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
              Adopción y Emparejamiento Multi-Modo (ESP32 / ESP8266)
            </h2>
          </div>
          <button
            type="button"
            onClick={close}
            className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Selector de Modo de Transporte */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-2 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              reset();
              setMode('ble');
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
              mode === 'ble'
                ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
            )}
          >
            <Bluetooth className="h-3.5 w-3.5" />
            <span>Bluetooth BLE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              reset();
              setMode('softap');
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
              mode === 'softap'
                ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
            )}
          >
            <Wifi className="h-3.5 w-3.5" />
            <span>SoftAP Wi-Fi (Sin BT)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              reset();
              setMode('lan');
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
              mode === 'lan'
                ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
            )}
          >
            <Network className="h-3.5 w-3.5" />
            <span>Red Local LAN / Token</span>
          </button>

          <button
            type="button"
            onClick={() => {
              reset();
              setMode('serial');
            }}
            className={cn(
              'flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
              mode === 'serial'
                ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
            )}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Cable USB (Serial)</span>
          </button>
        </div>

        {mode === 'ble' && <StepProgress step={step} />}

        <div className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* =============================================================== */}
          {/* PESTAÑA 1: BLUETOOTH (BLE QUICK PAIRING)                        */}
          {/* =============================================================== */}
          {mode === 'ble' && step === 'intro' && (
            <div className="space-y-4">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-[var(--iot-ink-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                  Emparejamiento Rápido por Bluetooth (ESP32)
                </div>
                <ul className="list-disc space-y-1 pl-5 text-[var(--iot-ink-secondary)]">
                  <li>
                    Mantén presionado el botón físico del equipo durante <strong>5 segundos</strong> hasta ver
                    el patrón de <strong>2 destellos cortos y pausa</strong> (Quick Pairing).
                  </li>
                  <li>
                    Compatible con toda la flota ESP32 (<code>RELAY-*</code>, <code>GPS-*</code>,{' '}
                    <code>GLP-*</code>, <code>FLIGO-*</code>, <code>TOOUR-*</code>, <code>VESIS-*</code>).
                  </li>
                  <li>
                    ¿Es un <strong>ESP8266</strong> o tu PC no tiene Bluetooth? Selecciona la pestaña{' '}
                    <strong>SoftAP Wi-Fi (Sin BT)</strong>, <strong>Red Local LAN</strong> o{' '}
                    <strong>Cable USB</strong> arriba.
                  </li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--iot-ink-secondary)]">
                <div>
                  Web Bluetooth en este navegador:{' '}
                  <Badge tone={isBluetoothSupported ? 'success' : 'danger'}>
                    {isBluetoothSupported ? 'Disponible' : 'No disponible en este navegador/PC'}
                  </Badge>
                </div>
                {!isBluetoothSupported && (
                  <Button variant="secondary" size="sm" icon={Wifi} onClick={() => setMode('softap')}>
                    Usar Modo SoftAP Wi-Fi
                  </Button>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" onClick={close}>
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  icon={Bluetooth}
                  disabled={!isBluetoothSupported}
                  onClick={() => {
                    setStep('ble-scan');
                    scanBle();
                  }}
                >
                  Buscar dispositivos BLE
                </Button>
              </div>
            </div>
          )}

          {mode === 'ble' && step === 'ble-scan' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--iot-accent-500)]" />
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                Selecciona el dispositivo IoT en la ventana emergente de Bluetooth del navegador.
              </p>
              <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep('intro')}>
                Cancelar y volver
              </Button>
            </div>
          )}

          {mode === 'ble' && step === 'wifi-config' && discovered && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setStep('identity');
              }}
              className="space-y-3"
            >
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--iot-ink-secondary)]">Dispositivo detectado</span>
                  <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{discovered.name}</code>
                </div>
              </div>

              <FloatingInput
                icon={Wifi}
                label="SSID de la red Wi-Fi (2.4 GHz)"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                required
              />
              <FloatingInput
                label="Contraseña de la red Wi-Fi"
                type="password"
                autoComplete="off"
                value={wifiPassword}
                onChange={(e) => setWifiPassword(e.target.value)}
                required={security !== 'Open'}
                disabled={security === 'Open'}
              />
              <FloatingSelect
                label="Seguridad"
                value={security}
                onChange={(e) => setSecurity(e.target.value as 'WPA2' | 'WPA3' | 'Open')}
              >
                <option value="WPA2">WPA2 Personal</option>
                <option value="WPA3">WPA3 Personal</option>
                <option value="Open">Abierta</option>
              </FloatingSelect>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => setStep('intro')}>
                  Volver
                </Button>
                <Button type="submit" variant="primary" icon={ArrowRight}>
                  Siguiente
                </Button>
              </div>
            </form>
          )}

          {mode === 'ble' && step === 'identity' && discovered && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitBle();
              }}
              className="space-y-3"
            >
              <FloatingInput
                icon={Cpu}
                label="Nombre operativo del dispositivo"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                maxLength={120}
              />
              <FloatingSelect
                label="Categoría del equipo"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other')
                }
              >
                <option value="Switch">Interruptor / Controlador de Relés</option>
                <option value="Gps">Rastreador GPS / IMU</option>
                <option value="LevelTelemetry">Sensor de Presión y Nivel GLP</option>
                <option value="Other">Validador NFC / Telemetría Vehicular</option>
              </FloatingSelect>
              <FloatingInput
                label="Grupo o Sala (opcional)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />

              {renderAdvancedDeviceParamsSection()}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  icon={ArrowLeft}
                  onClick={() => setStep('wifi-config')}
                >
                  Volver
                </Button>
                <Button type="submit" variant="primary" icon={ArrowRight}>
                  Aprovisionar e Inyectar por BLE
                </Button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* PESTAÑA 2: SOFTAP COMPATIBLE (SIN BLUETOOTH / ESP8266 / LAPTOP) */}
          {/* =============================================================== */}
          {mode === 'softap' && step === 'intro' && (
            <form onSubmit={preMintSoftApBundle} className="space-y-3">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-[var(--iot-ink-primary)]">
                  <Wifi className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                  Modo Compatible SoftAP (Para PC/Laptop sin Bluetooth y equipos ESP8266)
                </div>
                <ol className="list-decimal space-y-1 pl-5 text-[var(--iot-ink-secondary)]">
                  <li>
                    En el dispositivo, realiza una <strong>segunda pulsación larga de 5 segundos</strong>{' '}
                    (parpadeo rápido continuo). El equipo creará su propia red Wi-Fi (
                    <code>VESIS-&lt;ChipId&gt;</code>, <code>GPS-&lt;ChipId&gt;</code>,{' '}
                    <code>GLP-CONFIG-&lt;Id&gt;</code>, <code>FLIGO-&lt;ChipId&gt;</code>,{' '}
                    <code>TOOUR-&lt;ChipId&gt;</code>; clave <code>12345678</code> o <code>glp12345</code>).
                  </li>
                  <li>
                    <strong>Paso 1 (Con Internet)</strong>: Ingresa abajo el <code>ChipId</code> que aparece
                    en el nombre de la red Wi-Fi del equipo y los datos de tu Wi-Fi local para acuñar las
                    credenciales seguras en la plataforma antes de desconectarte de internet.
                  </li>
                  <li>
                    <strong>Paso 2 (Conectado al SoftAP del equipo)</strong>: En la pantalla siguiente podrás
                    inyectar la configuración con un clic a <code>http://192.168.4.1/ap</code> o{' '}
                    <code>http://10.10.7.1/ap</code>.
                  </li>
                </ol>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 p-2.5 text-xs">
                <span className="text-[var(--iot-ink-secondary)]">IP del SoftAP del equipo:</span>
                <select
                  value={softApIp}
                  onChange={(e) => setSoftApIp(e.target.value as '192.168.4.1' | '10.10.7.1')}
                  className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 py-1 text-xs text-[var(--iot-ink-primary)]"
                >
                  <option value="192.168.4.1">192.168.4.1 (Estándar ESP32 / ESP8266)</option>
                  <option value="10.10.7.1">10.10.7.1 (Modo Compatible AP Canal 7)</option>
                </select>
                <Button type="button" variant="secondary" size="sm" icon={RefreshCw} onClick={probeSoftApDirect}>
                  Leer GET /device
                </Button>
              </div>

              {softApInjectStatus && (
                <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-secondary)]">
                  {softApInjectStatus}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  icon={Cpu}
                  label="ChipId o SSID del AP (ej. VESIS-A1B2C3)"
                  value={manualChipId}
                  onChange={(e) => {
                    setManualChipId(e.target.value);
                    inferCategoryFromNameOrModel(e.target.value);
                  }}
                  required
                />
                <FloatingInput
                  label="Nombre operativo del dispositivo"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  icon={Wifi}
                  label="SSID Wi-Fi destino (2.4 GHz)"
                  value={ssid}
                  onChange={(e) => setSsid(e.target.value)}
                  required
                />
                <FloatingInput
                  label="Contraseña Wi-Fi destino"
                  type="password"
                  autoComplete="off"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingSelect
                  label="Categoría del equipo"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other')
                  }
                >
                  <option value="Switch">Interruptor / Controlador de Relés</option>
                  <option value="Gps">Rastreador GPS / IMU</option>
                  <option value="LevelTelemetry">Sensor de Presión y Nivel GLP</option>
                  <option value="Other">Validador NFC / Telemetría Vehicular</option>
                </FloatingSelect>
                <FloatingInput
                  label="Grupo o Sala (opcional)"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                />
              </div>

              {renderAdvancedDeviceParamsSection()}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" icon={ArrowRight}>
                  Generar Paquete SoftAP y Registrar
                </Button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* PESTAÑA 3: RED LOCAL LAN (:8081 /zeroconf/*) Y RECLAMACIÓN      */}
          {/* =============================================================== */}
          {mode === 'lan' && step === 'intro' && (
            <form onSubmit={submitLanOrClaim} className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-2.5 text-xs">
                <span className="font-medium text-[var(--iot-ink-primary)]">Método en Red Local:</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLanSubMode('zeroconf')}
                    className={cn(
                      'rounded px-2.5 py-1 text-xs font-medium',
                      lanSubMode === 'zeroconf'
                        ? 'bg-[var(--iot-primary)] text-white'
                        : 'bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                    )}
                  >
                    HTTP LAN (:8081 /zeroconf)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanSubMode('claim')}
                    className={cn(
                      'rounded px-2.5 py-1 text-xs font-medium',
                      lanSubMode === 'claim'
                        ? 'bg-[var(--iot-primary)] text-white'
                        : 'bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                    )}
                  >
                    Reclamar con BindToken / DeviceKey
                  </button>
                </div>
              </div>

              {lanSubMode === 'zeroconf' ? (
                <>
                  <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 p-3 text-xs text-[var(--iot-ink-secondary)]">
                    Adopta y configura un dispositivo que ya está conectado a tu red local Wi-Fi (p.ej. tras
                    SmartConfig) a través de su servidor HTTP en el puerto <code>8081</code> (
                    <code>/zeroconf/info</code> y <code>/zeroconf/config</code>), con soporte de cifrado{' '}
                    <strong>AES-128-CBC (MD5(deviceKey))</strong>.
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <FloatingInput
                      label="IP Local o Host .local"
                      value={lanHost}
                      onChange={(e) => setLanHost(e.target.value)}
                      required
                    />
                    <FloatingInput
                      label="Puerto HTTP LAN"
                      value={lanPort}
                      onChange={(e) => setLanPort(e.target.value)}
                      required
                    />
                    <div className="flex items-center">
                      <Button
                        type="button"
                        variant="secondary"
                        icon={probingLan ? Loader2 : RefreshCw}
                        disabled={probingLan}
                        onClick={probeLanDevice}
                        className="w-full"
                      >
                        {probingLan ? 'Sondeando...' : 'Sondear /zeroconf/info'}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FloatingInput
                      icon={Cpu}
                      label="ChipId del dispositivo"
                      value={manualChipId}
                      onChange={(e) => setManualChipId(e.target.value)}
                      required
                    />
                    <FloatingInput
                      label="Nombre operativo del dispositivo"
                      value={deviceName}
                      onChange={(e) => setDeviceName(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FloatingInput
                      icon={Key}
                      label="DeviceKey (opcional, para AES-128-CBC)"
                      value={discoveredDeviceKey}
                      onChange={(e) => setDiscoveredDeviceKey(e.target.value)}
                    />
                    <div className="flex items-center gap-2 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-xs">
                      <input
                        id="lan-encrypt-toggle"
                        type="checkbox"
                        checked={lanEncrypt}
                        onChange={(e) => setLanEncrypt(e.target.checked)}
                      />
                      <label htmlFor="lan-encrypt-toggle" className="text-[var(--iot-ink-primary)]">
                        Cifrar trama LAN con AES-128-CBC
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FloatingInput
                      icon={Wifi}
                      label="SSID Wi-Fi (opcional si ya está en red)"
                      value={ssid}
                      onChange={(e) => setSsid(e.target.value)}
                    />
                    <FloatingInput
                      label="Contraseña Wi-Fi"
                      type="password"
                      autoComplete="off"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                    />
                  </div>

                  {renderAdvancedDeviceParamsSection()}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 p-3 text-xs text-[var(--iot-ink-secondary)]">
                    Vincula un dispositivo a tu organización usando su <code>ChipId</code> y su{' '}
                    <code>BindToken</code> o <code>DeviceKey</code> (flujo Device Claiming).
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FloatingInput
                      icon={Cpu}
                      label="ChipId del dispositivo"
                      value={manualChipId}
                      onChange={(e) => setManualChipId(e.target.value)}
                      required
                    />
                    <FloatingInput
                      icon={Key}
                      label="BindToken o DeviceKey de reclamación"
                      value={claimSecret}
                      onChange={(e) => setClaimSecret(e.target.value)}
                      required
                    />
                  </div>
                  <FloatingInput
                    label="Nombre operativo del dispositivo"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" icon={ArrowRight}>
                  {lanSubMode === 'claim' ? 'Reclamar Dispositivo' : 'Aprovisionar por Red Local LAN'}
                </Button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* PESTAÑA 4: CABLE USB (WEB SERIAL AT+ / UART 115200)             */}
          {/* =============================================================== */}
          {mode === 'serial' && step === 'intro' && (
            <form onSubmit={submitUsbSerial} className="space-y-3">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-[var(--iot-ink-primary)]">
                  <Terminal className="h-3.5 w-3.5 text-[var(--iot-accent-500)]" />
                  Adopción directa por Cable USB (Web Serial UART 115200 bps)
                </div>
                <p className="text-[var(--iot-ink-secondary)]">
                  Ideal para PCs de escritorio o laptops sin Bluetooth ni tarjeta Wi-Fi libre. Conecta el
                  ESP32 o ESP8266 por USB; el navegador interrogará su identidad mediante comandos{' '}
                  <code>AT+DEVID?</code> / <code>AT+CHIPID?</code> e inyectará el paquete completo por puerto
                  serie.
                </p>
              </div>

              <div className="text-xs text-[var(--iot-ink-secondary)]">
                Soporte Web Serial:{' '}
                <Badge tone={isSerialSupported ? 'success' : 'danger'}>
                  {isSerialSupported ? 'Disponible (115200 8N1)' : 'Requiere Chrome / Edge en escritorio'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  icon={Cpu}
                  label="ChipId (opcional, se autodetecta por AT+)"
                  value={manualChipId}
                  onChange={(e) => setManualChipId(e.target.value)}
                />
                <FloatingInput
                  label="Nombre operativo del dispositivo"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  icon={Wifi}
                  label="SSID de la red Wi-Fi (2.4 GHz)"
                  value={ssid}
                  onChange={(e) => setSsid(e.target.value)}
                  required
                />
                <FloatingInput
                  label="Contraseña de la red Wi-Fi"
                  type="password"
                  autoComplete="off"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                />
              </div>

              {renderAdvancedDeviceParamsSection()}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="button" variant="ghost" onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" icon={Terminal} disabled={!isSerialSupported}>
                  Abrir Puerto USB e Inyectar
                </Button>
              </div>
            </form>
          )}

          {/* =============================================================== */}
          {/* ESTADOS COMPARTIDOS: SUBMITTING / DONE / ERROR                  */}
          {/* =============================================================== */}
          {step === 'submitting' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--iot-accent-500)]" />
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                Emitiendo credenciales seguras en la plataforma y preparando la inyección al dispositivo…
              </p>
            </div>
          )}

          {step === 'done' && (
            <div className="space-y-4 py-2">
              <div className="flex flex-col items-center gap-2 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                {result && (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                    <Badge tone={result.created ? 'success' : 'neutral'}>
                      {result.created ? 'Registrado en Plataforma' : 'Re-emparejado (Clave Rotada)'}
                    </Badge>
                    <code className="iot-mono text-[11px] font-semibold text-[var(--iot-ink-primary)]">
                      {result.chipId}
                    </code>
                    {provisionedData?.bindToken && (
                      <Badge tone="accent">BindToken: {provisionedData.bindToken}</Badge>
                    )}
                  </div>
                )}
              </div>

              {/* Si es SoftAP o LAN, ofrecemos el panel interactivo de inyección directa y comandos copiables */}
              {provisionedData && (
                <div className="space-y-3 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                  {mode === 'softap' && (
                    <div className="space-y-2 border-b border-[var(--iot-surface-border)] pb-3">
                      <div className="font-semibold text-[var(--iot-ink-primary)]">
                        Paso 2: Inyectar ahora en el SoftAP del dispositivo ({softApIp})
                      </div>
                      <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                        Conecta el Wi-Fi de tu laptop o PC a la red del equipo (ej.{' '}
                        <code>VESIS-{result?.chipId}</code>) y pulsa el botón para enviar las credenciales a{' '}
                        <code>http://{softApIp}/ap</code>:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          icon={injectingSoftAp ? Loader2 : Wifi}
                          disabled={injectingSoftAp}
                          onClick={injectToSoftApNow}
                        >
                          {injectingSoftAp ? 'Enviando a ' + softApIp + '...' : `Inyectar en http://${softApIp}/ap`}
                        </Button>
                        <a
                          href={`http://${softApIp}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-[var(--iot-primary)] underline"
                        >
                          Abrir Portal Cautivo (http://{softApIp})
                        </a>
                      </div>
                      {softApInjectStatus && (
                        <div className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-2 text-[11px] text-[var(--iot-ink-primary)]">
                          {softApInjectStatus}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-2">
                      <span className="block text-[10px] text-[var(--iot-ink-tertiary)]">
                        Broker MQTT (Host:Puerto)
                      </span>
                      <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">
                        {provisionedData.credentials.brokerHost}:{provisionedData.credentials.brokerPort}
                      </code>
                    </div>
                    <div className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
                          Cuenta / ApiKey (Una sola vez)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(provisionedData.credentials.mqttUsername ?? '', 'apikey')
                          }
                          className="text-[var(--iot-primary)] hover:underline"
                        >
                          {copiedKey === 'apikey' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        </button>
                      </div>
                      <code className="iot-mono block truncate text-[11px] text-[var(--iot-ink-primary)]">
                        {provisionedData.credentials.mqttUsername}
                      </code>
                    </div>
                  </div>

                  {provisionedData.bundles && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--iot-ink-secondary)]">
                          Paquete JSON para SoftAP (<code>POST /ap</code>) o Serial (<code>AT+PROV=</code>):
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(provisionedData.bundles!.softApPayloadJson, 'softap_json')
                          }
                          className="flex items-center gap-1 text-[11px] font-medium text-[var(--iot-primary)]"
                        >
                          {copiedKey === 'softap_json' ? (
                            <>
                              <Check className="h-3 w-3" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copiar JSON
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="iot-mono max-h-24 overflow-x-auto rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-2 text-[10px] text-[var(--iot-ink-primary)]">
                        {provisionedData.bundles.softApPayloadJson}
                      </pre>

                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--iot-ink-secondary)]">
                          Comando rápido PowerShell (para PC conectada al SoftAP {softApIp}):
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(
                              `Invoke-RestMethod -Uri "http://${softApIp}/ap" -Method Post -ContentType "application/json" -Body '${provisionedData.bundles!.softApPayloadJson}'`,
                              'ps_cmd'
                            )
                          }
                          className="flex items-center gap-1 text-[11px] font-medium text-[var(--iot-primary)]"
                        >
                          {copiedKey === 'ps_cmd' ? (
                            <>
                              <Check className="h-3 w-3" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Copiar PowerShell
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end">
                <Button variant="primary" onClick={close}>
                  Finalizar y Cerrar
                </Button>
              </div>
            </div>
          )}

          {step === 'error' && (
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={close}>
                Cerrar
              </Button>
              <Button variant="primary" icon={ArrowLeft} onClick={reset}>
                Reintentar
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  function renderAdvancedDeviceParamsSection() {
    return (
      <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/50 p-3">
        <button
          type="button"
          onClick={() => setShowAdvancedParams(!showAdvancedParams)}
          className="flex w-full items-center justify-between text-xs font-medium text-[var(--iot-ink-primary)]"
        >
          <span className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
            Parámetros de hardware y operación del firmware ({category})
          </span>
          <span className="text-[11px] text-[var(--iot-primary)]">
            {showAdvancedParams ? 'Ocultar' : 'Configurar'}
          </span>
        </button>

        {showAdvancedParams && (
          <div className="mt-3 space-y-3 border-t border-[var(--iot-surface-border)] pt-3">
            {category === 'Switch' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingSelect
                  label="Estado tras corte eléctrico (Startup)"
                  value={startupMode}
                  onChange={(e) => setStartupMode(e.target.value as 'off' | 'on' | 'stay')}
                >
                  <option value="stay">Conservar último estado (STAY)</option>
                  <option value="off">Siempre Apagado (OFF)</option>
                  <option value="on">Siempre Encendido (ON)</option>
                </FloatingSelect>

                <FloatingSelect
                  label="Indicador LED de red (SLED)"
                  value={sledOnline}
                  onChange={(e) => setSledOnline(e.target.value as 'on' | 'off')}
                >
                  <option value="on">Encendido cuando está en línea</option>
                  <option value="off">Apagado (Modo nocturno)</option>
                </FloatingSelect>

                <FloatingSelect
                  label="Modo Pulso / Auto-Apagado (Inching)"
                  value={pulseEnabled}
                  onChange={(e) => setPulseEnabled(e.target.value as 'off' | 'on')}
                >
                  <option value="off">Desactivado</option>
                  <option value="on">Activado (Auto-apagado)</option>
                </FloatingSelect>

                <FloatingInput
                  label="Ancho de pulso (ms, múltiplo de 500)"
                  value={pulseWidthMs}
                  onChange={(e) => setPulseWidthMs(e.target.value)}
                  disabled={pulseEnabled === 'off'}
                />
              </div>
            )}

            {category === 'Gps' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  label="APN Celular (SIM)"
                  value={apn}
                  onChange={(e) => setApn(e.target.value)}
                />
                <FloatingInput
                  label="Teléfono de emergencia SMS"
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                />
                <FloatingInput
                  label="Sensibilidad de impacto (G)"
                  value={sensitivity}
                  onChange={(e) => setSensitivity(e.target.value)}
                />
                <FloatingInput
                  label="Ángulo de vuelco (grados)"
                  value={rolloverAngle}
                  onChange={(e) => setRolloverAngle(e.target.value)}
                />
              </div>
            )}

            {category === 'LevelTelemetry' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  label="Radio del tanque GLP (cm)"
                  value={tankRadiusCm}
                  onChange={(e) => setTankRadiusCm(e.target.value)}
                />
                <FloatingInput
                  label="Longitud del tanque GLP (cm)"
                  value={tankLengthCm}
                  onChange={(e) => setTankLengthCm(e.target.value)}
                />
                <FloatingInput
                  label="Fracción de propano (0.0 - 1.0)"
                  value={propaneFraction}
                  onChange={(e) => setPropaneFraction(e.target.value)}
                />
                <FloatingInput
                  label="APN Celular (opcional)"
                  value={apn}
                  onChange={(e) => setApn(e.target.value)}
                />
              </div>
            )}

            {category === 'Other' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FloatingInput
                  label="Código de Transporte / Ruta"
                  value={transportCode}
                  onChange={(e) => setTransportCode(e.target.value)}
                />
                <FloatingInput
                  label="DNI / ID del Conductor"
                  value={driverDni}
                  onChange={(e) => setDriverDni(e.target.value)}
                />
                <FloatingInput
                  label="Placa de la Unidad"
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value)}
                />
                <FloatingInput
                  label="APN Celular LTE"
                  value={apn}
                  onChange={(e) => setApn(e.target.value)}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
};

/* ========================================================================== */
/* Helpers BLE (Dual Schema A y B)                                            */
/* ========================================================================== */

interface BleDiscoveredIdentity {
  chipId: string;
  mac?: string;
  model?: string;
  fwVersion?: string;
  deviceKey?: string;
}

async function readBleIdentity(
  service: BluetoothRemoteGATTServiceLite,
  schema: 'A' | 'B',
  advertisedName: string
): Promise<BleDiscoveredIdentity> {
  const decoder = new TextDecoder();
  const charUuid =
    schema === 'B' ? PROVISIONING_TX_CHAR_B_UUID : PROVISIONING_FRAME_CHAR_A_UUID;

  try {
    const frameChar = await service.getCharacteristic(charUuid);
    const view = await frameChar.readValue();
    const parsed = JSON.parse(decoder.decode(view)) as Record<string, unknown>;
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
              : typeof parsed.model === 'string'
                ? parsed.model.trim()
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
    /* continuar con fallback */
  }

  if (schema === 'A') {
    try {
      const devIdChar = await service.getCharacteristic(PROVISIONING_DEVID_CHAR_A_UUID);
      const id = decoder.decode(await devIdChar.readValue()).trim();
      if (id) return { chipId: id };
    } catch {
      /* continuar con nombre anunciado */
    }
  }

  const dash = advertisedName.indexOf('-');
  return {
    chipId: dash >= 0 ? advertisedName.slice(dash + 1).trim() : ''
  };
}

async function writeBleProvisioningFrame(
  service: BluetoothRemoteGATTServiceLite,
  schema: 'A' | 'B',
  frameJson: string,
  fallbackKvFrame?: string
): Promise<void> {
  const encoder = new TextEncoder();
  const targetCharUuid =
    schema === 'B' ? PROVISIONING_RX_CHAR_B_UUID : PROVISIONING_FRAME_CHAR_A_UUID;

  try {
    const frameChar = await service.getCharacteristic(targetCharUuid);
    try {
      await frameChar.writeValue(encoder.encode(frameJson));
      return;
    } catch {
      if (fallbackKvFrame && schema === 'A') {
        await frameChar.writeValue(encoder.encode(fallbackKvFrame));
        return;
      }
      throw new Error('Error al escribir en la característica primaria');
    }
  } catch {
    /* fallback a primera característica escribible */
  }

  const characteristics = await service.getCharacteristics();
  const writable = characteristics.find(
    (c) => c.properties.write || c.properties.writeWithoutResponse
  );
  if (!writable) {
    throw new Error('El canal de comunicación del dispositivo no admite escritura de parámetros.');
  }
  await writable.writeValue(encoder.encode(frameJson));
}

/* ========================================================================== */
/* Helpers UI                                                                 */
/* ========================================================================== */

const StepProgress: React.FC<{ step: Step }> = ({ step }) => {
  const steps: { key: Step[]; label: string }[] = [
    { key: ['intro', 'ble-scan'], label: 'Escaneo' },
    { key: ['wifi-config'], label: 'Wi-Fi' },
    { key: ['identity'], label: 'Identidad y Parámetros' },
    { key: ['submitting', 'done'], label: 'Adopción' }
  ];
  const activeIdx = steps.findIndex((s) => s.key.includes(step));

  return (
    <div className="flex items-center gap-2 border-b border-[var(--iot-surface-border)] px-5 py-2">
      {steps.map((s, i) => (
        <React.Fragment key={s.label}>
          <div className="flex items-center gap-1.5">
            <div
              className={cn(
                'iot-mono flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold',
                i < activeIdx
                  ? 'bg-[var(--iot-success)] text-white'
                  : i === activeIdx
                    ? 'bg-[var(--iot-accent-500)] text-white'
                    : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]'
              )}
            >
              {i + 1}
            </div>
            <span
              className={cn(
                'text-[11px]',
                i === activeIdx
                  ? 'text-[var(--iot-ink-primary)]'
                  : 'text-[var(--iot-ink-tertiary)]'
              )}
            >
              {s.label}
            </span>
          </div>
          {i < steps.length - 1 && <div className="h-px flex-1 bg-[var(--iot-surface-border)]" />}
        </React.Fragment>
      ))}
    </div>
  );
};
