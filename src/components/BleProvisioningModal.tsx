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
import { Badge, Button, Panel, SelectInput, TextInput, cn } from '../shared/ui';

/* ========================================================================== */
/* Tipos mínimos de Web Bluetooth (no están en lib.dom.d.ts por defecto)       */
/* Spec: https://webbluetoothcg.github.io/web-bluetooth/                        */
/* ========================================================================== */
interface BluetoothRemoteGATTCharacteristicLite {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue: (data: BufferSource) => Promise<void>;
}
interface BluetoothRemoteGATTServiceLite {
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
 * Aprovisionamiento BLE sobre Web Bluetooth real.
 *
 * No simulamos ni listamos dispositivos ficticios. Si Web Bluetooth no está
 * disponible, mostramos las instrucciones oficiales (Chromium 56+ con flag
 * habilitado, HTTPS, etc.). La detección se delega al navegador vía
 * `navigator.bluetooth.requestDevice`, que abre el picker nativo del SO.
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

// GATT UUIDs convencionales usados en firmware de microcontroladores para aprovisionamiento.
// Puedes sobreescribirlos en el perfil del dispositivo cuando el firmware
// no siga el patrón más común.
const DEFAULT_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';

interface DiscoveredBleDevice {
  nativeDevice: BluetoothDeviceLite;
  id: string;
  name: string;
}

export const BleProvisioningModal: React.FC<BleProvisioningModalProps> = ({
  isOpen,
  onClose,
  currentTenantId,
  onDeviceProvisioned
}) => {
  const [step, setStep] = useState<Step>('intro');
  const [error, setError] = useState<string>('');
  const [discovered, setDiscovered] = useState<DiscoveredBleDevice | null>(null);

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
        filters: [{ namePrefix: 'ESP' }, { namePrefix: 'IoT' }, { namePrefix: 'TRACKER' }],
        optionalServices: [DEFAULT_SERVICE_UUID]
      });
      setDiscovered({
        nativeDevice: device,
        id: device.id,
        name: device.name ?? 'Dispositivo sin nombre'
      });
      setDeviceName(device.name ?? '');
      setStep('wifi-config');
    } catch (e) {
      const err = e as DOMException;
      if (err.name === 'NotFoundError') {
        setError('No se seleccionó ningún dispositivo. Verifica que esté encendido y en modo aprovisionamiento.');
      } else {
        setError((e as Error).message || 'No se pudo abrir el selector BLE.');
      }
    }
  };

  // -------------------------------------------------------------------------
  // Paso final — transmitir configuración al dispositivo y registrar en backend
  // -------------------------------------------------------------------------
  const submit = async () => {
    if (!discovered) return;
    setStep('submitting');
    setError('');
    try {
      // Conectar al GATT y escribir la configuración.
      const gatt = await discovered.nativeDevice.gatt?.connect();
      if (!gatt) throw new Error('No se pudo abrir la conexión GATT con el dispositivo.');

      try {
        const service = await gatt.getPrimaryService(DEFAULT_SERVICE_UUID);
        const characteristics = await service.getCharacteristics();
        if (characteristics.length === 0) {
          throw new Error(
            `El servicio ${DEFAULT_SERVICE_UUID} no expone características. Verifica el firmware del dispositivo.`
          );
        }
        const payload = JSON.stringify({
          ssid: ssid.trim(),
          password: wifiPassword,
          security,
          deviceName: deviceName.trim(),
          tenantId: currentTenantId
        });
        const bytes = new TextEncoder().encode(payload);
        // Escribimos en la primera característica writable.
        const writable = characteristics.find(
          (c: BluetoothRemoteGATTCharacteristicLite) =>
            c.properties.write || c.properties.writeWithoutResponse
        );
        if (!writable) throw new Error('El servicio no tiene características escribibles.');
        await writable.writeValue(bytes);
      } finally {
        try {
          gatt.disconnect();
        } catch {
          /* ignore */
        }
      }

      // Registrar el dispositivo en el backend.
      try {
        await apiClient.post('/devices', {
          chipId: discovered.id,
          name: deviceName.trim(),
          manufacturer: 'Unknown (BLE provisioning)',
          model: 'Unknown',
          capabilities: [category],
          groupName: groupName.trim() || null
        });
      } catch (apiError) {
        // El registro en backend puede fallar si el endpoint es estricto;
        // propagamos como error visible.
        throw new Error(
          'Dispositivo configurado por BLE pero no se pudo registrar en el servidor: ' +
            ((apiError as Error).message || 'error desconocido')
        );
      }

      onDeviceProvisioned({
        name: deviceName.trim(),
        chipId: discovered.id,
        category,
        groupName: groupName.trim() || 'Default'
      });
      setStep('done');
    } catch (e) {
      setError((e as Error).message || 'Fallo al transmitir la configuración.');
      setStep('error');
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
              Aprovisionamiento BLE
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
                  <li>El dispositivo debe estar encendido y en modo aprovisionamiento BLE.</li>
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
                Se abrió el selector nativo del navegador. Elige el dispositivo IoT en modo aprovisionamiento.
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
                  <span className="text-[var(--iot-ink-secondary)]">Conectado a</span>
                  <span className="text-[var(--iot-ink-primary)]">{discovered.name}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[var(--iot-ink-secondary)]">Native ID</span>
                  <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{discovered.id}</code>
                </div>
              </div>

              <FieldLabel label="SSID de la red Wi-Fi">
                <TextInput icon={Wifi} value={ssid} onChange={(e) => setSsid(e.target.value)} required />
              </FieldLabel>
              <FieldLabel label="Contraseña de la red">
                <TextInput
                  type="password"
                  autoComplete="off"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  required={security !== 'Open'}
                  disabled={security === 'Open'}
                />
              </FieldLabel>
              <FieldLabel label="Seguridad">
                <SelectInput
                  value={security}
                  onChange={(e) => setSecurity(e.target.value as 'WPA2' | 'WPA3' | 'Open')}
                >
                  <option value="WPA2">WPA2 Personal</option>
                  <option value="WPA3">WPA3 Personal</option>
                  <option value="Open">Abierta</option>
                </SelectInput>
              </FieldLabel>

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
              <FieldLabel label="Nombre operativo del dispositivo">
                <TextInput
                  icon={Cpu}
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  required
                  maxLength={120}
                />
              </FieldLabel>
              <FieldLabel label="Categoría">
                <SelectInput
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other')
                  }
                >
                  <option value="Switch">Switch / Relé</option>
                  <option value="Gps">GPS / Posición</option>
                  <option value="LevelTelemetry">Telemetría de nivel</option>
                  <option value="Other">Otro</option>
                </SelectInput>
              </FieldLabel>
              <FieldLabel label="Grupo (opcional)">
                <TextInput value={groupName} onChange={(e) => setGroupName(e.target.value)} />
              </FieldLabel>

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
                Transmitiendo configuración por BLE y registrando el dispositivo en el servidor…
              </p>
            </div>
          )}

          {step === 'done' && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--iot-success)]/40 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="max-w-xs text-xs text-[var(--iot-ink-secondary)]">
                Dispositivo aprovisionado. En unos segundos aparecerá en el inventario con su primera
                telemetría cuando se conecte al broker.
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
/* Helpers                                                                    */
/* ========================================================================== */

const FieldLabel: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="flex flex-col gap-1.5">
    <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">{label}</span>
    {children}
  </label>
);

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
