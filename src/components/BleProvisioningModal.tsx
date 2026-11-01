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
  Loader2
} from 'lucide-react';
import { apiClient } from '../shared/api/client';
import { Badge, Button, FloatingInput, FloatingSelect, cn } from '../shared/ui';

/* ========================================================================== */
/* Tipos mínimos de Web Bluetooth (no están en lib.dom.d.ts por defecto)       */
/* Spec: https://webbluetoothcg.github.io/web-bluetooth/                        */
/* ========================================================================== */
interface BluetoothRemoteGATTCharacteristicLite {
  uuid: string;
  properties: { read: boolean; write: boolean; writeWithoutResponse: boolean };
  readValue: () => Promise<DataView>;
  writeValue: (data: BufferSource) => Promise<void>;
}
interface BluetoothRemoteGATTServiceLite {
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
declare global {
  interface Navigator {
    bluetooth?: BluetoothLite;
  }
}

/**
 * Aprovisionamiento (emparejamiento) BLE sobre Web Bluetooth real.
 *
 * Flujo end-to-end, sin inventar nada en el cliente:
 *  1. El navegador abre su selector nativo y el operador elige el equipo en modo
 *     emparejamiento.
 *  2. Se LEE del equipo, por BLE, su identidad (ChipId) en el canal de aprovisionamiento.
 *  3. Se llama a `POST /devices/provision`: el backend registra o reutiliza el equipo por su
 *     ChipId dentro del tenant (del JWT), acuña su credencial MQTT por-dispositivo y devuelve
 *     el PAQUETE de conexión (broker host/puerto, cuenta = ApiKey, clientId = ChipId).
 *  4. Se INYECTA en el equipo, por BLE, el Wi-Fi + ese paquete; el firmware lo persiste y
 *     reinicia para conectarse a la plataforma.
 *
 * Las credenciales NO se fabrican aquí (DIAGNOSTIC-FASE1 §3.2): las emite el backend. La
 * "cuenta" que recibe el equipo ES su ApiKey (va en el usuario MQTT); el broker exige que el
 * ClientId sea el ChipId y acepta la clave con contraseña vacía. Si Web Bluetooth no está
 * disponible, se muestran las instrucciones oficiales (Chromium 56+, HTTPS).
 */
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

type Step = 'intro' | 'ble-scan' | 'wifi-config' | 'identity' | 'submitting' | 'done' | 'error';

// Contrato GATT del firmware de aprovisionamiento (el mismo para toda la familia ESP32 de la
// plataforma). Fuente de verdad: el firmware; la plataforma se adapta a él.
const PROVISIONING_SERVICE_UUID = '12345678-1234-1234-1234-123456789abc';
// Canal de trama: LEE un JSON de identidad ({device_id, device_key, ...}) y ACEPTA la trama de
// aprovisionamiento por escritura (la persiste y confirma con "OK").
const PROVISIONING_FRAME_CHAR_UUID = 'aaaaaaaa-bbbb-cccc-dddd-000000000014';
// Canal dedicado de DeviceId (lectura), por si la trama de identidad no estuviera disponible.
const PROVISIONING_DEVID_CHAR_UUID = 'aaaaaaaa-bbbb-cccc-dddd-000000000008';

interface DiscoveredBleDevice {
  nativeDevice: BluetoothDeviceLite;
  name: string;
}

// Forma (camelCase) de la respuesta de POST /devices/provision.
interface ProvisioningCredentials {
  mqttClientId: string;
  mqttUsername?: string | null;
  brokerHost: string;
  brokerPort: number;
  brokerTls: boolean;
  mqttTopicPrefix: string;
}
interface ProvisioningResult {
  created: boolean;
  credentials: ProvisioningCredentials;
}

export const BleProvisioningModal: React.FC<BleProvisioningModalProps> = ({
  isOpen,
  onClose,
  // El tenant lo resuelve el backend desde el JWT (ADR-004); no se envía al equipo ni al API.
  currentTenantId: _currentTenantId,
  onDeviceProvisioned
}) => {
  const [step, setStep] = useState<Step>('intro');
  const [error, setError] = useState<string>('');
  const [discovered, setDiscovered] = useState<DiscoveredBleDevice | null>(null);
  const [result, setResult] = useState<{ chipId: string; created: boolean } | null>(null);

  const [ssid, setSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [security, setSecurity] = useState<'WPA2' | 'WPA3' | 'Open'>('WPA2');

  const [deviceName, setDeviceName] = useState('');
  const [category, setCategory] = useState<'Switch' | 'Gps' | 'LevelTelemetry' | 'Other'>('Other');
  const [groupName, setGroupName] = useState('');

  const isBluetoothSupported =
    typeof navigator !== 'undefined' && 'bluetooth' in navigator && typeof navigator.bluetooth?.requestDevice === 'function';

  const reset = () => {
    setStep('intro');
    setError('');
    setDiscovered(null);
    setResult(null);
    setSsid('');
    setWifiPassword('');
    setDeviceName('');
    setGroupName('');
  };

  const close = () => {
    reset();
    onClose();
  };

  // -------------------------------------------------------------------------
  // Paso 1 — pedir al navegador que abra el picker BLE nativo
  // -------------------------------------------------------------------------
  const scanBle = async () => {
    setError('');
    if (!isBluetoothSupported) {
      setError('Este navegador no soporta Web Bluetooth. Usa Chromium 56+ en HTTPS.');
      return;
    }
    try {
      const bt = navigator.bluetooth!;
      const device = await bt.requestDevice({
        acceptAllDevices: false,
        // Se muestran los equipos que anuncian el servicio de aprovisionamiento de la
        // plataforma, o cuyo nombre empieza por uno de los prefijos conocidos de la familia.
        filters: [
          { services: [PROVISIONING_SERVICE_UUID] },
          { namePrefix: 'RELAY' },
          { namePrefix: 'ESP' },
          { namePrefix: 'IoT' },
          { namePrefix: 'TRACKER' },
          { namePrefix: 'FLIGO' }
        ],
        optionalServices: [PROVISIONING_SERVICE_UUID]
      });
      const name = device.name ?? 'Dispositivo sin nombre';
      setDiscovered({ nativeDevice: device, name });
      setDeviceName(device.name ?? '');
      setStep('wifi-config');
    } catch (e) {
      const err = e as DOMException;
      if (err.name === 'NotFoundError') {
        setError('No se seleccionó ningún dispositivo. Verifica que esté encendido y en modo emparejamiento.');
      } else {
        setError((e as Error).message || 'No se pudo abrir el selector BLE.');
      }
    }
  };

  // -------------------------------------------------------------------------
  // Paso final — leer identidad, aprovisionar en el backend e inyectar por BLE
  // -------------------------------------------------------------------------
  const submit = async () => {
    if (!discovered) return;
    setStep('submitting');
    setError('');

    let gatt: BluetoothRemoteGATTServerLite | undefined;
    try {
      gatt = await discovered.nativeDevice.gatt?.connect();
      if (!gatt) throw new Error('No se pudo establecer la conexión inalámbrica con el dispositivo.');

      let service: BluetoothRemoteGATTServiceLite;
      try {
        service = await gatt.getPrimaryService(PROVISIONING_SERVICE_UUID);
      } catch {
        throw new Error(
          'El dispositivo no expone el canal de aprovisionamiento de la plataforma. ¿Está en modo emparejamiento y es un equipo compatible?'
        );
      }

      // 1) Identidad autoritativa del equipo (ChipId) leída por BLE.
      const chipId = await readChipId(service, discovered.name);
      if (!chipId) {
        throw new Error('El dispositivo no entregó su identificador (ChipId) por BLE. Verifica que esté en modo emparejamiento.');
      }

      // 2) Aprovisionar en el backend: registra/reutiliza por ChipId + acuña la credencial y
      //    devuelve el paquete de conexión. 'Other' no es una capacidad real: se omite.
      const capabilities = category === 'Other' ? null : [category];
      const res = await apiClient.post<ProvisioningResult>('/devices/provision', {
        chipId,
        name: deviceName.trim() || null,
        capabilities
      });
      const { created, credentials } = res.data;

      // 3) Inyectar Wi-Fi + paquete de conexión en el equipo. 'account' = ApiKey del equipo
      //    (usuario MQTT); 'device_id' = ChipId (ClientId MQTT, que el broker exige que coincida).
      const frame = JSON.stringify({
        ssid: ssid.trim(),
        password: wifiPassword,
        server: credentials.brokerHost,
        port: credentials.brokerPort,
        account: credentials.mqttUsername ?? '',
        device_id: credentials.mqttClientId
      });
      await writeProvisioningFrame(service, frame);

      setResult({ chipId, created });
      onDeviceProvisioned({
        name: deviceName.trim() || `Dispositivo ${chipId}`,
        chipId,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (e) {
      const apiErr = e as { response?: { data?: { error?: string } }; message?: string };
      setError(apiErr.response?.data?.error || apiErr.message || 'Fallo al aprovisionar el dispositivo.');
      setStep('error');
    } finally {
      // El equipo se reinicia al guardar una trama válida, así que desconectar puede fallar.
      try {
        gatt?.disconnect();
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
        className="mt-16 w-full max-w-xl rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-5 py-3">
          <div className="flex items-center gap-2">
            <Bluetooth className="h-4 w-4 text-[var(--iot-accent-500)]" />
            <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
              Vinculación Inalámbrica Bluetooth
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

        {/* Progress */}
        <StepProgress step={step} />

        <div className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 'intro' && (
            <div className="space-y-4">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-[var(--iot-ink-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                  Antes de empezar
                </div>
                <ul className="list-disc space-y-1 pl-5 text-[var(--iot-ink-secondary)]">
                  <li>El dispositivo debe estar encendido y en modo emparejamiento.</li>
                  <li>Habilita Bluetooth en el equipo y permite el acceso al navegador.</li>
                  <li>
                    Esta plataforma usa Web Bluetooth: se requiere Chromium 56+ y conexión HTTPS en producción.
                  </li>
                </ul>
              </div>

              <div className="text-xs text-[var(--iot-ink-secondary)]">
                Soporte Web Bluetooth:{' '}
                <Badge tone={isBluetoothSupported ? 'success' : 'danger'}>
                  {isBluetoothSupported ? 'Disponible' : 'No disponible'}
                </Badge>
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
                  Buscar dispositivos
                </Button>
              </div>
            </div>
          )}

          {step === 'ble-scan' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--iot-accent-500)]" />
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                Se abrió el selector nativo del navegador. Elige el dispositivo IoT en modo emparejamiento.
              </p>
              <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep('intro')}>
                Cancelar y volver
              </Button>
            </div>
          )}

          {step === 'wifi-config' && discovered && (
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
                <div className="mt-1 text-[11px] text-[var(--iot-ink-tertiary)]">
                  Su identificador (ChipId) y credencial de enlace se leen y emiten de forma segura al enviar.
                </div>
              </div>

              <FloatingInput
                icon={Wifi}
                label="SSID de la red Wi-Fi"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                required
              />
              <FloatingInput
                label="Contraseña de la red"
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

          {step === 'identity' && discovered && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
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
                label="Categoría"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other')
                }
              >
                <option value="Switch">Switch / Relé</option>
                <option value="Gps">GPS / Posición</option>
                <option value="LevelTelemetry">Telemetría de nivel</option>
                <option value="Other">Otro</option>
              </FloatingSelect>
              <FloatingInput
                label="Grupo (opcional)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />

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
                  Enviar al dispositivo
                </Button>
              </div>
            </form>
          )}

          {step === 'submitting' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--iot-accent-500)]" />
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                Leyendo la identidad del equipo, registrándolo en la plataforma e inyectando la configuración por BLE…
              </p>
            </div>
          )}

          {step === 'done' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              {result && (
                <div className="flex items-center gap-2 text-xs">
                  <Badge tone={result.created ? 'success' : 'neutral'}>
                    {result.created ? 'Registrado' : 'Re-emparejado'}
                  </Badge>
                  <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{result.chipId}</code>
                </div>
              )}
              <p className="max-w-xs text-xs text-[var(--iot-ink-secondary)]">
                Configuración enviada al dispositivo. En unos segundos aparecerá en el inventario con su
                primera telemetría cuando se conecte a la plataforma.
              </p>
              <Button variant="primary" onClick={close}>
                Cerrar
              </Button>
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
};

/* ========================================================================== */
/* Helpers BLE                                                                */
/* ========================================================================== */

/**
 * Lee el ChipId del equipo por BLE. Prefiere la trama de identidad (JSON con device_id); si no,
 * el characteristic dedicado de DeviceId; como último recurso, lo deriva del nombre anunciado
 * (PREFIJO-&lt;ChipId&gt;). No inventa un ChipId: si nada lo entrega, devuelve "" y el llamador aborta.
 */
async function readChipId(
  service: BluetoothRemoteGATTServiceLite,
  advertisedName: string
): Promise<string> {
  const decoder = new TextDecoder();

  try {
    const frameChar = await service.getCharacteristic(PROVISIONING_FRAME_CHAR_UUID);
    const view = await frameChar.readValue();
    const parsed = JSON.parse(decoder.decode(view)) as Record<string, unknown>;
    const id = String(parsed.device_id ?? parsed.deviceid ?? parsed.id ?? '').trim();
    if (id) return id;
  } catch {
    /* intentar el siguiente canal */
  }

  try {
    const devIdChar = await service.getCharacteristic(PROVISIONING_DEVID_CHAR_UUID);
    const id = decoder.decode(await devIdChar.readValue()).trim();
    if (id) return id;
  } catch {
    /* intentar el nombre anunciado */
  }

  // Nombre anunciado tipo "RELAY-0000A1B2C3D4": el ChipId es lo que sigue al primer guion.
  const dash = advertisedName.indexOf('-');
  return dash >= 0 ? advertisedName.slice(dash + 1).trim() : '';
}

/**
 * Escribe la trama de aprovisionamiento en el equipo. Prefiere el canal de trama (que la
 * persiste y confirma); si no, la primera característica escribible del servicio.
 */
async function writeProvisioningFrame(
  service: BluetoothRemoteGATTServiceLite,
  frameJson: string
): Promise<void> {
  const bytes = new TextEncoder().encode(frameJson);

  try {
    const frameChar = await service.getCharacteristic(PROVISIONING_FRAME_CHAR_UUID);
    await frameChar.writeValue(bytes);
    return;
  } catch {
    /* fallback a la primera característica escribible */
  }

  const characteristics = await service.getCharacteristics();
  const writable = characteristics.find(
    (c) => c.properties.write || c.properties.writeWithoutResponse
  );
  if (!writable) {
    throw new Error('El canal de comunicación del dispositivo no admite escritura de parámetros.');
  }
  await writable.writeValue(bytes);
}

/* ========================================================================== */
/* Helpers UI                                                                 */
/* ========================================================================== */

const StepProgress: React.FC<{ step: Step }> = ({ step }) => {
  const steps: { key: Step[]; label: string }[] = [
    { key: ['intro', 'ble-scan'], label: 'BLE' },
    { key: ['wifi-config'], label: 'Wi-Fi' },
    { key: ['identity'], label: 'Identidad' },
    { key: ['submitting', 'done'], label: 'Registro' }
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
