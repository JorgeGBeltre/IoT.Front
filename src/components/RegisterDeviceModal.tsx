import React, { useState } from 'react';
import {
  X,
  Navigation,
  AlertCircle,
  Loader2,
  Check,
  Server,
  Phone,
  Lock,
  User,
  Building,
  RotateCcw,
  Download
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, FloatingInput, FloatingSelect, cn } from '../shared/ui';
import { DeviceTypeSelect, DEVICE_CATALOG, DeviceTypeOption } from './DeviceTypeSelect';
import type { Device } from '../types';

interface RegisterDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeviceRegistered?: (device: Device) => void;
}

const UNIT_TYPES = [
  'Auto / Vehículo ligero',
  'Camión / Carga pesada',
  'Autobús / Transporte público',
  'Motocicleta / Delivery',
  'Maquinaria / Construcción',
  'Remolque / Plataforma',
  'Contenedor / Carga marina',
  'Persona / Seguridad'
];

/**
 * Formulario Profesional de Registro de Rastreador GPS / Unidad Vehicular
 * Con Floating Labels en todos los campos, detección dinámica de Host y validación numérica de IMEI.
 */
export const RegisterDeviceModal: React.FC<RegisterDeviceModalProps> = ({
  isOpen,
  onClose,
  onDeviceRegistered
}) => {
  const { currentTenantId, tenants, user } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const currentTenant = tenants.find((t) => t.id === currentTenantId);

  // Form Fields principales con Floating Labels
  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState(UNIT_TYPES[0]);
  const [selectedDevice, setSelectedDevice] = useState<DeviceTypeOption>(DEVICE_CATALOG[0]);
  const [uniqueId, setUniqueId] = useState(''); // IMEI numérico obligatorio
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('123456');

  // Metadatos de Contadores (Odómetro y Horas de motor)
  const [mileageSource, setMileageSource] = useState('GPS');
  const [mileageValue, setMileageValue] = useState('0');
  const [mileageAuto, setMileageAuto] = useState(true);

  const [engineHoursSource, setEngineHoursSource] = useState('Engine ignition sensor');
  const [engineHoursValue, setEngineHoursValue] = useState('0');
  const [engineHoursAuto, setEngineHoursAuto] = useState(true);

  const [trafficValue, setTrafficValue] = useState('0');
  const [trafficAuto, setTrafficAuto] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Detección dinámica del host real del servidor (no hardcoded a terceros como gpsgsm)
  const getGatewayHost = () => {
    if (import.meta.env.VITE_GATEWAY_HOST) return import.meta.env.VITE_GATEWAY_HOST;
    if (typeof window !== 'undefined' && window.location.hostname) {
      return window.location.hostname;
    }
    return 'localhost';
  };

  const serverHost = getGatewayHost();
  const serverAddress = `${serverHost}:${selectedDevice.defaultPort}`;

  const isMqtt = selectedDevice.transport === 'MQTT';

  // Manejo de entrada: numérico para IMEI (TCP) o alfanumérico para Chip ID (MQTT / ESP32)
  const handleImeiChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isMqtt) {
      const clean = e.target.value.replace(/[^a-zA-Z0-9_\-:.]/g, '').toUpperCase().slice(0, 24);
      setUniqueId(clean);
    } else {
      const numericOnly = e.target.value.replace(/\D/g, '').slice(0, 15);
      setUniqueId(numericOnly);
    }
  };

  const handleFinish = async () => {
    if (!name.trim()) {
      setErrorMsg('El campo "Name: *" es obligatorio.');
      return;
    }
    if (isMqtt) {
      if (!uniqueId || uniqueId.length < 4) {
        setErrorMsg('El campo "Unique ID: *" (Chip ID) es obligatorio (mínimo 4 caracteres alfanuméricos).');
        return;
      }
    } else {
      if (!uniqueId || uniqueId.length < 10) {
        setErrorMsg('El campo "Unique ID: *" (IMEI) es obligatorio y debe contener entre 10 y 15 dígitos numéricos.');
        return;
      }
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.registerDevice({
        chipId: uniqueId.trim(),
        name: name.trim(),
        model: selectedDevice.model,
        manufacturer: selectedDevice.group,
        capabilities: [3, 4] // GPS, GpsAccident
      });

      const newDev: Device = {
        id: res.id,
        tenantId: currentTenantId || 'default',
        name: name.trim(),
        chipId: uniqueId.trim(),
        model: selectedDevice.model,
        manufacturer: selectedDevice.group,
        macAddress: '00:00:00:00:00:00',
        operationalStatus: 'Online',
        adminStatus: 'Active',
        capabilities: ['GPS', 'Accident', 'Overspeed'],
        lastCommunication: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      addDevice(newDev);
      selectDevice(newDev.id);
      onDeviceRegistered?.(newDev);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al registrar la unidad');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl overflow-hidden text-xs">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-6 py-3.5 bg-[var(--iot-surface-0)]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)] text-white shadow-sm">
              <Navigation className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                Registro de Unidad Vehicular / Rastreo GPS
              </h3>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Configuración de la unidad, identificador satelital (IMEI) y parámetros de enlace
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] transition-colors p-1 rounded-md"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body con Floating Labels */}
        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Bloque Superior de Parámetros con Floating Labels */}
          <div className="space-y-3.5">
            {/* Name: * (Floating Label full width) */}
            <div>
              <FloatingInput
                label="Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Camión Cisterna 04 / Honda CRV 2024"
                error={!name.trim() && errorMsg ? 'El campo "Name: *" es obligatorio' : undefined}
                autoFocus
              />
            </div>

            {/* Grid 2 columnas: Unit type & Device type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FloatingSelect
                label="Unit type"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
              >
                {UNIT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </FloatingSelect>

              <DeviceTypeSelect
                label="Device type"
                required
                value={selectedDevice.id}
                onChange={setSelectedDevice}
                showWrench={true}
              />
            </div>

            {/* Grid 2 columnas: Server address & Unique ID (IMEI) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FloatingInput
                label="Servidor de enlace"
                value={serverAddress}
                readOnly
                actionButton={
                  <span
                    title={`Puerto de conexión: ${selectedDevice.defaultPort}`}
                    className="flex h-7 px-2.5 items-center justify-center rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[10px] font-bold text-[var(--iot-accent-500)] iot-mono shadow-xs"
                  >
                    Puerto :{selectedDevice.defaultPort}
                  </span>
                }
                helperText={`Dirección de destino para la configuración del equipo`}
              />

              <FloatingInput
                label={isMqtt ? "Unique ID (Chip ID)" : "Unique ID (IMEI)"}
                required
                inputMode={isMqtt ? "text" : "numeric"}
                pattern={isMqtt ? undefined : "[0-9]*"}
                value={uniqueId}
                onChange={handleImeiChange}
                placeholder={isMqtt ? "B81B05BBBC2C" : "351969562721598"}
                error={
                  ((isMqtt && (!uniqueId || uniqueId.length < 4)) ||
                    (!isMqtt && (!uniqueId || uniqueId.length < 10))) &&
                  errorMsg
                    ? isMqtt
                      ? 'Chip ID alfanumérico obligatorio (mínimo 4 caracteres)'
                      : 'IMEI numérico obligatorio (10 a 15 dígitos)'
                    : undefined
                }
                helperText={
                  isMqtt
                    ? 'Identificador de hardware único (Chip ID, MAC o Device ID)'
                    : 'Identificador numérico exclusivo del hardware (10-15 dígitos)'
                }
                className="iot-mono font-semibold"
              />
            </div>

            {/* Grid 2 columnas: Phone number & Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FloatingInput
                icon={Phone}
                label="Phone number"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+1 (809) 555-0192"
                helperText="Número SIM instalado para recepción de comandos SMS/APN"
              />

              <FloatingInput
                icon={Lock}
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="123456"
                helperText="Clave de acceso al rastreador (default: 123456)"
              />
            </div>

            {/* Grid 2 columnas: Creator & Account */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FloatingInput
                icon={User}
                label="Creator"
                value={user?.fullName || user?.username || 'Jorge Beltre'}
                disabled
                readOnly
              />

              <FloatingInput
                icon={Building}
                label="Account"
                value={currentTenant?.name || 'LABORATORIO / DESARROLLO'}
                disabled
                readOnly
              />
            </div>
          </div>

          {/* Línea Divisoria */}
          <div className="border-t border-[var(--iot-surface-border)] pt-4" />

          {/* Sección de Contadores Operativos (Mileage, Engine hours, GPRS traffic) con Floating Labels */}
          <div className="space-y-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--iot-ink-secondary)]">
              Contadores y Odometría
            </h4>

            {/* Mileage counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2.5">
              <div className="sm:col-span-5">
                <FloatingSelect
                  label="Mileage counter"
                  value={mileageSource}
                  onChange={(e) => setMileageSource(e.target.value)}
                >
                  <option value="GPS">GPS</option>
                  <option value="Mileage sensor">Mileage sensor</option>
                  <option value="Relative odometer">Relative odometer</option>
                </FloatingSelect>
              </div>

              <div className="sm:col-span-4">
                <FloatingInput
                  label="Current value (km)"
                  required
                  type="number"
                  value={mileageValue}
                  onChange={(e) => setMileageValue(e.target.value)}
                  className="iot-mono font-semibold"
                />
              </div>

              <div className="sm:col-span-3 flex items-center justify-end sm:justify-start">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none py-2 px-2.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:bg-[var(--iot-surface-1)] transition-colors w-full sm:w-auto">
                  <input
                    type="checkbox"
                    checked={mileageAuto}
                    onChange={(e) => setMileageAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)] focus:ring-[var(--iot-accent-500)]"
                  />
                  <span className="font-medium text-[var(--iot-ink-primary)]">Auto</span>
                </label>
              </div>
            </div>

            {/* Engine hours counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2.5">
              <div className="sm:col-span-5">
                <FloatingSelect
                  label="Engine hours counter"
                  value={engineHoursSource}
                  onChange={(e) => setEngineHoursSource(e.target.value)}
                >
                  <option value="Engine ignition sensor">Engine ignition sensor</option>
                  <option value="Relative engine hours">Relative engine hours</option>
                </FloatingSelect>
              </div>

              <div className="sm:col-span-4">
                <FloatingInput
                  label="Current value (h)"
                  required
                  type="number"
                  value={engineHoursValue}
                  onChange={(e) => setEngineHoursValue(e.target.value)}
                  className="iot-mono font-semibold"
                />
              </div>

              <div className="sm:col-span-3 flex items-center justify-end sm:justify-start">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none py-2 px-2.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:bg-[var(--iot-surface-1)] transition-colors w-full sm:w-auto">
                  <input
                    type="checkbox"
                    checked={engineHoursAuto}
                    onChange={(e) => setEngineHoursAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)] focus:ring-[var(--iot-accent-500)]"
                  />
                  <span className="font-medium text-[var(--iot-ink-primary)]">Auto</span>
                </label>
              </div>
            </div>

            {/* GPRS traffic counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2.5">
              <div className="sm:col-span-5">
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full h-12 justify-center text-xs"
                  onClick={() => setTrafficValue('0')}
                >
                  Reset counter
                </Button>
              </div>

              <div className="sm:col-span-4">
                <FloatingInput
                  label="Current value (KB)"
                  type="number"
                  value={trafficValue}
                  onChange={(e) => setTrafficValue(e.target.value)}
                  className="iot-mono font-semibold"
                />
              </div>

              <div className="sm:col-span-3 flex items-center justify-end sm:justify-start">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none py-2 px-2.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:bg-[var(--iot-surface-1)] transition-colors w-full sm:w-auto">
                  <input
                    type="checkbox"
                    checked={trafficAuto}
                    onChange={(e) => setTrafficAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)] focus:ring-[var(--iot-accent-500)]"
                  />
                  <span className="font-medium text-[var(--iot-ink-primary)]">Auto</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions (Idéntico a la Imagen 4) */}
        <div className="flex flex-col gap-2 border-t border-[var(--iot-surface-border)] px-6 py-3.5 bg-[var(--iot-surface-0)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              onClick={() => {
                setName('');
                setUniqueId('');
                setMileageValue('0');
                setEngineHoursValue('0');
                setTrafficValue('0');
                setErrorMsg(null);
              }}
            >
              Restore properties
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              onClick={() => {
                const data = JSON.stringify(
                  { name, uniqueId, model: selectedDevice.model, serverAddress },
                  null,
                  2
                );
                const blob = new Blob([data], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${name || 'unit'}-properties.json`;
                a.click();
              }}
            >
              Export properties
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={loading ? Loader2 : Check}
              loading={loading}
              onClick={handleFinish}
            >
              OK
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterDeviceModal;
