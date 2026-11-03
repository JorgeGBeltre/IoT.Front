import React, { useState } from 'react';
import {
  X,
  Navigation,
  AlertCircle,
  Loader2,
  Check,
  Phone,
  User,
  Building,
  RotateCcw
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, FloatingInput, FloatingSelect } from '../shared/ui';
import { DeviceTypeSelect, DEVICE_CATALOG, DeviceTypeOption } from './DeviceTypeSelect';
import { sanitizeUserFacingError } from '../shared/presentation/labels';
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
  'Motocicleta / Reparto',
  'Maquinaria / Construcción',
  'Remolque / Plataforma',
  'Contenedor',
  'Personal / Seguridad'
];

export const RegisterDeviceModal: React.FC<RegisterDeviceModalProps> = ({
  isOpen,
  onClose,
  onDeviceRegistered
}) => {
  const { currentTenantId, tenants, user } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const currentTenant = tenants.find((t) => t.id === currentTenantId);

  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState(UNIT_TYPES[0]);
  const [selectedDevice, setSelectedDevice] = useState<DeviceTypeOption>(DEVICE_CATALOG[0]);
  const [uniqueId, setUniqueId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [roomOrZone, setRoomOrZone] = useState('');
  const [initialOdometerKm, setInitialOdometerKm] = useState('0');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isAlphanumericHardware = selectedDevice.transport === 'MQTT';

  const handleIdentifierChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isAlphanumericHardware) {
      setUniqueId(e.target.value.replace(/[^a-zA-Z0-9_\-:.]/g, '').toUpperCase().slice(0, 24));
    } else {
      setUniqueId(e.target.value.replace(/\D/g, '').slice(0, 15));
    }
  };

  const handleFinish = async () => {
    if (!name.trim()) {
      setErrorMsg('Ingrese un nombre descriptivo para el equipo o vehículo.');
      return;
    }
    if (isAlphanumericHardware && uniqueId.trim().length < 4) {
      setErrorMsg('Ingrese el código identificador del equipo (mínimo 4 caracteres).');
      return;
    }
    if (!isAlphanumericHardware && uniqueId.trim().length < 10) {
      setErrorMsg('Ingrese el número de serie del localizador (10 a 15 dígitos).');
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
        capabilities: [3, 4]
      });

      if (roomOrZone.trim() || phoneNumber.trim() || Number(initialOdometerKm) > 0) {
        const sharedAttrs: Record<string, string> = {
          unit_type: unitType
        };
        if (roomOrZone.trim()) sharedAttrs.room = roomOrZone.trim();
        if (phoneNumber.trim()) sharedAttrs.sim_phone = phoneNumber.trim();
        if (Number(initialOdometerKm) > 0) sharedAttrs.odometer_km = initialOdometerKm.trim();
        await api.setDeviceAttributes(res.id, 'shared', sharedAttrs).catch(() => {});
      }

      const persisted = await api.getDeviceById(res.id);
      const newDev: Device = persisted ?? {
        id: res.id,
        tenantId: currentTenantId,
        name: name.trim(),
        chipId: uniqueId.trim(),
        model: selectedDevice.model,
        manufacturer: selectedDevice.group,
        macAddress: '00:00:00:00:00:00',
        operationalStatus: 'Offline',
        adminStatus: 'Active',
        capabilities: ['Gps', 'Accelerometer'],
        lastCommunication: null,
        createdAt: new Date().toISOString()
      };

      addDevice(newDev);
      selectDevice(newDev.id);
      onDeviceRegistered?.(newDev);
      onClose();
    } catch (err) {
      setErrorMsg(sanitizeUserFacingError(err, 'No se pudo registrar la unidad.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/55 backdrop-blur-xs" onClick={onClose} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="iot-brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Navigation className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--iot-ink-primary)]">
                Registrar unidad GPS
              </h3>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Vincule un localizador vehicular a su cuenta para supervisar su ubicación
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[var(--iot-ink-tertiary)] transition-colors hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-6">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <FloatingInput
            label="Nombre de la unidad o vehículo"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Camión Reparto Norte 04"
            autoFocus
          />

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FloatingSelect
              label="Categoría de vehículo"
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
              label="Modelo del equipo"
              required
              value={selectedDevice.id}
              onChange={setSelectedDevice}
              showWrench={false}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FloatingInput
              label="Código de serie del equipo"
              required
              inputMode={isAlphanumericHardware ? 'text' : 'numeric'}
              value={uniqueId}
              onChange={handleIdentifierChange}
              placeholder={isAlphanumericHardware ? 'Código en la etiqueta' : '15 dígitos impresos en el equipo'}
              helperText="Número único impreso en el dispositivo"
              className="iot-tabnum font-semibold"
            />

            <FloatingInput
              label="Zona o sucursal"
              value={roomOrZone}
              onChange={(e) => setRoomOrZone(e.target.value)}
              placeholder="Ej. Flota Santo Domingo"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FloatingInput
              icon={Phone}
              label="Teléfono de la línea celular (opcional)"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+1 (809) 555-0192"
            />

            <FloatingInput
              label="Kilometraje inicial (km)"
              type="number"
              value={initialOdometerKm}
              onChange={(e) => setInitialOdometerKm(e.target.value)}
              className="iot-tabnum font-semibold"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FloatingInput
              icon={User}
              label="Registrado por"
              value={user?.fullName || user?.username || 'Usuario activo'}
              disabled
              readOnly
            />
            <FloatingInput
              icon={Building}
              label="Organización"
              value={currentTenant?.name || 'Espacio principal'}
              disabled
              readOnly
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] px-6 py-4">
          <Button
            variant="ghost"
            size="sm"
            icon={RotateCcw}
            onClick={() => {
              setName('');
              setUniqueId('');
              setPhoneNumber('');
              setRoomOrZone('');
              setInitialOdometerKm('0');
              setErrorMsg(null);
            }}
          >
            Limpiar campos
          </Button>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={loading ? Loader2 : Check}
              loading={loading}
              onClick={handleFinish}
            >
              Agregar unidad
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterDeviceModal;
