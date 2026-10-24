import React, { useState } from 'react';
import {
  X,
  Navigation,
  Globe,
  Server,
  Lock,
  Phone,
  User,
  Building,
  RotateCcw,
  Download,
  AlertCircle,
  Loader2,
  Check
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, cn } from '../shared/ui';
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
 * C3. Formulario Profesional de Registro de Rastreador GPS / Unidad Vehicular (Referencia Fligo / Wialon)
 */
export const RegisterDeviceModal: React.FC<RegisterDeviceModalProps> = ({
  isOpen,
  onClose,
  onDeviceRegistered
}) => {
  const { currentTenantId, tenants, user } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const currentTenant = tenants.find((t) => t.id === currentTenantId);

  // Form Fields principales (Idénticos a la Imagen 4 de referencia)
  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState(UNIT_TYPES[0]);
  const [selectedDevice, setSelectedDevice] = useState<DeviceTypeOption>(DEVICE_CATALOG[1]); // Seeworld R11 por defecto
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

  // Servidor asignado automáticamente según el protocolo del rastreador seleccionado
  const serverHost = 'us.gpsgsm.org';
  const serverAddress = `${serverHost}:${selectedDevice.defaultPort}`;

  // Manejo de entrada numérica estricta para el IMEI
  const handleImeiChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const numericOnly = e.target.value.replace(/\D/g, '').slice(0, 15);
    setUniqueId(numericOnly);
  };

  const handleFinish = async () => {
    if (!name.trim()) {
      setErrorMsg('El campo "Name: *" es obligatorio.');
      return;
    }
    if (!uniqueId || uniqueId.length < 10) {
      setErrorMsg('El campo "Unique ID: *" (IMEI) es obligatorio y debe ser numérico (10 a 15 dígitos).');
      return;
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
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl overflow-hidden text-xs">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-6 py-3.5 bg-[var(--iot-surface-0)]">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--iot-primary)] text-white">
              <Navigation className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                Propiedades de la unidad / Registrar Rastreador GPS
              </h3>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Configuración del dispositivo satelital, IMEI y parámetros telemáticos
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body - Idéntico a la Imagen 4 */}
        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Bloque Superior de Parámetros */}
          <div className="space-y-3">
            {/* Name: * */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-primary)]">
                Name: <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Camión Cisterna 04 / Honda CRV 2024"
                  className={cn(
                    'h-9 w-full rounded border px-3 text-xs text-[var(--iot-ink-primary)] bg-[var(--iot-surface-1)] transition-colors focus:outline-none',
                    !name.trim()
                      ? 'border-red-400 focus:border-red-500 ring-1 ring-red-400/20'
                      : 'border-[var(--iot-surface-border)] focus:border-[#3157D5]'
                  )}
                  autoFocus
                />
              </div>
            </div>

            {/* Unit type */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Unit type:
              </label>
              <div className="sm:col-span-3">
                <select
                  value={unitType}
                  onChange={(e) => setUnitType(e.target.value)}
                  className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[#3157D5] focus:outline-none"
                >
                  {UNIT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Device type: * (Dropdown con selector agrupado de rastreadores) */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-primary)]">
                Device type: <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="sm:col-span-3">
                <DeviceTypeSelect
                  value={selectedDevice.id}
                  onChange={setSelectedDevice}
                  showWrench={true}
                />
              </div>
            </div>

            {/* Server address */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Server address:
              </label>
              <div className="sm:col-span-3 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={serverAddress}
                  className="h-9 flex-1 rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 iot-mono text-xs text-[var(--iot-ink-primary)] select-all"
                />
                <span
                  title="IP del Gateway TCP"
                  className="flex h-9 w-9 items-center justify-center rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[10px] font-bold text-[var(--iot-ink-secondary)]"
                >
                  IP
                </span>
              </div>
            </div>

            {/* Unique ID: * (IMEI estrictamente numérico) */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-primary)]">
                Unique ID: <span className="text-red-500 font-bold">*</span>
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={uniqueId}
                  onChange={handleImeiChange}
                  placeholder="351969562721598 (IMEI de 15 dígitos numéricos)"
                  className={cn(
                    'h-9 w-full rounded border px-3 iot-mono text-xs font-semibold text-[var(--iot-ink-primary)] bg-[var(--iot-surface-1)] transition-colors focus:outline-none',
                    !uniqueId || uniqueId.length < 10
                      ? 'border-red-400 focus:border-red-500 ring-1 ring-red-400/20'
                      : 'border-[var(--iot-surface-border)] focus:border-[#3157D5]'
                  )}
                />
                <span className="text-[10px] text-[var(--iot-ink-tertiary)] mt-0.5 block">
                  Identificador de hardware único (IMEI). Solo valores numéricos sin letras ni guiones.
                </span>
              </div>
            </div>

            {/* Phone number */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Phone number:
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+1 (809) 555-0192 (SIM del GPS para comandos SMS)"
                  className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[#3157D5] focus:outline-none"
                />
              </div>
            </div>

            {/* Password */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Password:
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="123456"
                  className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[#3157D5] focus:outline-none"
                />
              </div>
            </div>

            {/* Creator */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Creator:
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  readOnly
                  value={user?.fullName || user?.username || 'Jorge Beltre'}
                  className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-secondary)]"
                />
              </div>
            </div>

            {/* Account */}
            <div className="grid grid-cols-1 sm:grid-cols-4 items-center gap-2">
              <label className="sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Account:
              </label>
              <div className="sm:col-span-3">
                <input
                  type="text"
                  readOnly
                  value={currentTenant?.name || 'LABORATORIO / DESARROLLO'}
                  className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-secondary)] uppercase font-medium"
                />
              </div>
            </div>
          </div>

          {/* Línea Divisoria */}
          <div className="border-t border-[var(--iot-surface-border)] pt-4" />

          {/* Sección de Contadores Operativos (Mileage, Engine hours, GPRS traffic) */}
          <div className="space-y-3">
            {/* Mileage counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
              <label className="sm:col-span-3 sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Mileage counter:
              </label>
              <div className="sm:col-span-3">
                <select
                  value={mileageSource}
                  onChange={(e) => setMileageSource(e.target.value)}
                  className="h-8 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 text-xs text-[var(--iot-ink-primary)]"
                >
                  <option value="GPS">GPS</option>
                  <option value="Mileage sensor">Mileage sensor</option>
                  <option value="Relative odometer">Relative odometer</option>
                </select>
              </div>
              <div className="sm:col-span-6 flex items-center gap-2">
                <span className="text-[11px] text-[var(--iot-ink-secondary)] whitespace-nowrap">
                  Current value: <span className="text-red-500 font-bold">*</span>
                </span>
                <input
                  type="number"
                  value={mileageValue}
                  onChange={(e) => setMileageValue(e.target.value)}
                  className="h-8 w-20 rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 text-xs iot-mono"
                />
                <span className="text-xs text-[var(--iot-ink-tertiary)]">km</span>
                <label className="flex items-center gap-1 text-xs cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={mileageAuto}
                    onChange={(e) => setMileageAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)]"
                  />
                  <span>Auto</span>
                </label>
              </div>
            </div>

            {/* Engine hours counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
              <label className="sm:col-span-3 sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                Engine hours counter:
              </label>
              <div className="sm:col-span-3">
                <select
                  value={engineHoursSource}
                  onChange={(e) => setEngineHoursSource(e.target.value)}
                  className="h-8 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 text-xs text-[var(--iot-ink-primary)]"
                >
                  <option value="Engine ignition sensor">Engine ignition sensor</option>
                  <option value="Relative engine hours">Relative engine hours</option>
                </select>
              </div>
              <div className="sm:col-span-6 flex items-center gap-2">
                <span className="text-[11px] text-[var(--iot-ink-secondary)] whitespace-nowrap">
                  Current value: <span className="text-red-500 font-bold">*</span>
                </span>
                <input
                  type="number"
                  value={engineHoursValue}
                  onChange={(e) => setEngineHoursValue(e.target.value)}
                  className="h-8 w-20 rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 text-xs iot-mono"
                />
                <span className="text-xs text-[var(--iot-ink-tertiary)]">h</span>
                <label className="flex items-center gap-1 text-xs cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={engineHoursAuto}
                    onChange={(e) => setEngineHoursAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)]"
                  />
                  <span>Auto</span>
                </label>
              </div>
            </div>

            {/* GPRS traffic counter */}
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
              <label className="sm:col-span-3 sm:text-right font-medium text-[var(--iot-ink-secondary)]">
                GPRS traffic counter:
              </label>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={() => setTrafficValue('0')}
                  className="h-8 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2 text-xs text-[var(--iot-ink-primary)] hover:bg-[var(--iot-surface-border)]/50 transition-colors"
                >
                  Reset counter
                </button>
              </div>
              <div className="sm:col-span-6 flex items-center gap-2">
                <span className="text-[11px] text-[var(--iot-ink-secondary)] whitespace-nowrap">
                  Current value:
                </span>
                <input
                  type="number"
                  value={trafficValue}
                  onChange={(e) => setTrafficValue(e.target.value)}
                  className="h-8 w-20 rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 text-xs iot-mono"
                />
                <span className="text-xs text-[var(--iot-ink-tertiary)]">KB</span>
                <label className="flex items-center gap-1 text-xs cursor-pointer ml-2">
                  <input
                    type="checkbox"
                    checked={trafficAuto}
                    onChange={(e) => setTrafficAuto(e.target.checked)}
                    className="rounded text-[var(--iot-primary)]"
                  />
                  <span>Auto</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions (Idéntico a la Imagen 4) */}
        <div className="flex items-center justify-between border-t border-[var(--iot-surface-border)] px-6 py-3.5 bg-[var(--iot-surface-0)]">
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setName('');
                setUniqueId('');
                setMileageValue('0');
                setEngineHoursValue('0');
                setTrafficValue('0');
              }}
            >
              Restore properties
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const data = JSON.stringify({ name, uniqueId, model: selectedDevice.model, serverAddress }, null, 2);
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

          <div className="flex items-center gap-2">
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
