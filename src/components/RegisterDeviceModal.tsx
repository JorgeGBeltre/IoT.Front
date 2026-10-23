import React, { useState } from 'react';
import {
  X,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Server,
  Key,
  Phone,
  Lock,
  User,
  Building,
  RotateCcw,
  Gauge,
  Clock,
  Wifi,
  Download
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, TextInput, FloatingInput, FloatingSelect, Badge, cn } from '../shared/ui';
import type { Device } from '../types';

interface RegisterDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeviceRegistered?: (device: Device) => void;
}

export const RegisterDeviceModal: React.FC<RegisterDeviceModalProps> = ({
  isOpen,
  onClose,
  onDeviceRegistered
}) => {
  const { user, currentTenantId, tenants } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const currentTenant = tenants.find((t) => t.id === currentTenantId) || tenants[0];

  // Estado de pestañas
  const [activeTab, setActiveTab] = useState<'general' | 'access' | 'icon' | 'advanced' | 'sensors' | 'custom' | 'groups' | 'commands'>('general');
  const [activeSubTab, setActiveSubTab] = useState<'eco' | 'profile' | 'trip' | 'intervals' | 'health'>('profile');

  // Form Fields (General) — inicialmente limpios sin placeholders
  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState('Vehicle');
  const [deviceType, setDeviceType] = useState('Seeworld R12L-F');
  const [serverAddress, setServerAddress] = useState('us.gpsgsm.org:7018');
  const [uniqueId, setUniqueId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');

  // Counters
  const [mileageCounterType, setMileageCounterType] = useState('GPS');
  const [mileageValue, setMileageValue] = useState(0);
  const [mileageAuto, setMileageAuto] = useState(true);

  const [engineHoursType, setEngineHoursType] = useState('Engine ignition sensor');
  const [engineHoursValue, setEngineHoursValue] = useState(0);
  const [engineHoursAuto, setEngineHoursAuto] = useState(true);

  const [gprsTrafficValue, setGprsTrafficValue] = useState(0);
  const [gprsTrafficAuto, setGprsTrafficAuto] = useState(true);

  // Submission State
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Catálogo completo de hardware basado en las especificaciones de References/Protocolos
  // Nombres normalizados estrictamente como <Fabricante> <Modelo> sin textos extra
  const supportedHardware = [
    // SEEWORLD
    { id: 'seeworld-r12l-f', label: 'Seeworld R12L-F', manufacturer: 'SEEWORLD', model: 'R12L-F', port: 7018, transport: 'TCP (GT06)' },
    { id: 'seeworld-r11', label: 'Seeworld R11', manufacturer: 'SEEWORLD', model: 'R11', port: 7018, transport: 'TCP (GT06)' },
    // QUECLINK
    { id: 'queclink-gv50cg', label: 'Queclink GV50CG', manufacturer: 'Queclink', model: 'GV50CG', port: 5001, transport: 'TCP/UDP (@Track)' },
    { id: 'queclink-gv55', label: 'Queclink GV55', manufacturer: 'Queclink', model: 'GV55', port: 5001, transport: 'TCP/UDP (@Track)' },
    { id: 'queclink-gv55w', label: 'Queclink GV55W', manufacturer: 'Queclink', model: 'GV55W', port: 5001, transport: 'TCP/UDP (@Track)' },
    { id: 'queclink-gv300', label: 'Queclink GV300', manufacturer: 'Queclink', model: 'GV300', port: 5001, transport: 'TCP/UDP (@Track)' },
    { id: 'queclink-gv300w', label: 'Queclink GV300W', manufacturer: 'Queclink', model: 'GV300W', port: 5001, transport: 'TCP/UDP (@Track)' },
    { id: 'queclink-gl300', label: 'Queclink GL300', manufacturer: 'Queclink', model: 'GL300', port: 5001, transport: 'SMS/@Track' },
    { id: 'queclink-garmin-fmi', label: 'Queclink Garmin-FMI', manufacturer: 'Queclink', model: 'Garmin-FMI', port: 5001, transport: 'TCP/UDP (@Track)' },
    // CONCOX
    { id: 'concox-gt06n', label: 'Concox GT06N', manufacturer: 'Concox', model: 'GT06N', port: 7018, transport: 'TCP (GT06)' },
    { id: 'concox-tr06', label: 'Concox TR06', manufacturer: 'Concox', model: 'TR06', port: 7018, transport: 'TCP (GT06)' },
    // COBAN
    { id: 'coban-tk103', label: 'Coban TK103', manufacturer: 'Coban', model: 'TK103', port: 5002, transport: 'TCP (Coban)' },
    { id: 'coban-tk303g', label: 'Coban TK303G', manufacturer: 'Coban', model: 'TK303G', port: 5002, transport: 'TCP (Coban)' },
    // ISTARTEK
    { id: 'istartek-vt100', label: 'iStartek VT100', manufacturer: 'iStartek', model: 'VT100', port: 5003, transport: 'TCP/UDP (iStartek)' },
    { id: 'istartek-vt100-l', label: 'iStartek VT100-L', manufacturer: 'iStartek', model: 'VT100-L', port: 5003, transport: 'TCP/UDP (iStartek)' },
    { id: 'istartek-vt200', label: 'iStartek VT200', manufacturer: 'iStartek', model: 'VT200', port: 5003, transport: 'TCP/UDP (iStartek)' },
    { id: 'istartek-vt200-l', label: 'iStartek VT200-L', manufacturer: 'iStartek', model: 'VT200-L', port: 5003, transport: 'TCP/UDP (iStartek)' },
    { id: 'istartek-vt900', label: 'iStartek VT900', manufacturer: 'iStartek', model: 'VT900', port: 5003, transport: 'TCP/UDP (iStartek)' },
    { id: 'istartek-pt60', label: 'iStartek PT60', manufacturer: 'iStartek', model: 'PT60', port: 5003, transport: 'TCP/UDP (iStartek)' },
    // JOINTECH
    { id: 'jointech-jt701d', label: 'Jointech JT701D', manufacturer: 'Jointech', model: 'JT701D', port: 5004, transport: 'TCP (JT701)' },
    // BENWAY
    { id: 'benway-bw02', label: 'Benway BW02', manufacturer: 'Benway', model: 'BW02', port: 7018, transport: 'TCP (Benway)' },
    { id: 'benway-bw08', label: 'Benway BW08', manufacturer: 'Benway', model: 'BW08', port: 7018, transport: 'TCP (Benway)' },
    { id: 'benway-bw09', label: 'Benway BW09', manufacturer: 'Benway', model: 'BW09', port: 7018, transport: 'TCP (Benway)' },
    { id: 'benway-et300', label: 'Benway ET300', manufacturer: 'Benway', model: 'ET300', port: 7018, transport: 'TCP (Benway)' },
    // X3TECH
    { id: 'x3tech-nt20', label: 'X3Tech NT20', manufacturer: 'X3Tech', model: 'NT20', port: 5005, transport: 'TCP (NT20)' },
    // MICTRACK
    { id: 'mictrack-m558g-v2', label: 'Mictrack M558G-V2', manufacturer: 'Mictrack', model: 'M558G-V2', port: 7018, transport: 'TCP (GT06)' }
  ];

  const handleReset = () => {
    setName('');
    setUniqueId('');
    setPhoneNumber('');
    setPassword('');
    setMileageValue(0);
    setEngineHoursValue(0);
    setGprsTrafficValue(0);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('El nombre de la unidad es requerido.');
      return;
    }
    if (!uniqueId.trim()) {
      setErrorMsg('El ID Único (IMEI) es requerido.');
      return;
    }
    if (!/^\d+$/.test(uniqueId.trim())) {
      setErrorMsg('El IMEI debe contener únicamente dígitos numéricos sin letras ni caracteres especiales.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const selectedModel = supportedHardware.find((h) => h.label === deviceType) || supportedHardware[0];
    const cleanImei = uniqueId.trim().replace(/\s+/g, '');
    const macGenerated = `00:${cleanImei.slice(-10).match(/../g)?.join(':') || '35:19:69:56:27'}`.toUpperCase();

    try {
      const res = await api.registerDevice({
        chipId: cleanImei,
        macAddress: macGenerated,
        name: name.trim(),
        model: selectedModel.model,
        manufacturer: selectedModel.manufacturer,
        capabilities: [1, 9] // 1 = Gps, 9 = Health
      });

      const newDevice: Device = {
        id: res.id,
        tenantId: currentTenantId,
        chipId: cleanImei,
        macAddress: macGenerated,
        name: name.trim(),
        model: selectedModel.model,
        manufacturer: selectedModel.manufacturer,
        adminStatus: 'Active',
        operationalStatus: 'Online',
        createdAt: new Date().toISOString(),
        lastCommunication: new Date().toISOString(),
        capabilities: ['Gps', 'Health'],
        latestPosition: {
          deviceId: res.id,
          chipId: cleanImei,
          name: name.trim(),
          latitude: 18.4861,
          longitude: -69.9312,
          speed: 0,
          speedKph: 0,
          heading: 0,
          recordedAt: new Date().toISOString()
        }
      };

      addDevice(newDevice);
      selectDevice(newDevice.id);

      if (onDeviceRegistered) {
        onDeviceRegistered(newDevice);
      }

      setSuccessMsg(`Unidad '${name}' registrada exitosamente en el tenant.`);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al registrar el dispositivo en el servidor.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="flex flex-col w-full max-w-4xl max-h-[92vh] rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl overflow-hidden text-[var(--iot-ink-primary)]">
        {/* Barra superior de ventana */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 px-5 py-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[var(--iot-accent-500)]" />
            <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
              Agregar Tracker {name ? `— ${name}` : ''}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-3)] hover:text-[var(--iot-ink-primary)] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary Tab Navigation */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-4 pt-2 text-xs">
          {[
            { id: 'general', label: 'General' },
            { id: 'access', label: 'Acceso' },
            { id: 'icon', label: 'Ícono' },
            { id: 'advanced', label: 'Avanzado' },
            { id: 'sensors', label: 'Sensores' },
            { id: 'custom', label: 'Campos personalizados' },
            { id: 'groups', label: 'Grupos' },
            { id: 'commands', label: 'Comandos' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                'rounded-t-md px-3.5 py-1.5 font-medium transition-colors border-t border-x -mb-px',
                activeTab === tab.id
                  ? 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-accent-500)] font-semibold shadow-xs'
                  : 'border-transparent text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Sub Tab Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 px-4 py-1.5 text-[11px]">
          {[
            { id: 'eco', label: 'Eco driving' },
            { id: 'profile', label: 'Perfil' },
            { id: 'trip', label: 'Detector de viajes' },
            { id: 'intervals', label: 'Intervalos de servicio' },
            { id: 'health', label: 'Health check' }
          ].map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setActiveSubTab(sub.id as any)}
              className={cn(
                'rounded px-2.5 py-1 transition-colors',
                activeSubTab === sub.id
                  ? 'bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] font-semibold border border-[var(--iot-surface-border)] shadow-xs'
                  : 'text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              {sub.label}
            </button>
          ))}
        </div>

        {/* Main Form Content Area */}
        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 p-3 text-xs text-[var(--iot-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            {/* Left Column */}
            <div className="space-y-3.5">
              <FloatingInput
                required
                label="Nombre de unidad"
                value={name}
                onChange={(e) => setName(e.target.value)}
                helperText="Nombre o alias identificador del vehículo"
              />

              <FloatingSelect
                label="Tipo de unidad"
                value={unitType}
                onChange={(e) => setUnitType(e.target.value)}
              >
                <option value="Vehicle">Vehículo (Automóvil / Camioneta)</option>
                <option value="Truck">Camión / Transporte de Carga</option>
                <option value="Machinery">Maquinaria Pesada</option>
                <option value="Asset">Activo Móvil / Contenedor</option>
                <option value="Stationary">Tanque / Dispositivo Estacionario</option>
              </FloatingSelect>

              <FloatingSelect
                required
                label="Tipo de dispositivo"
                value={deviceType}
                onChange={(e) => {
                  setDeviceType(e.target.value);
                  const found = supportedHardware.find((h) => h.label === e.target.value);
                  if (found) {
                    setServerAddress(`us.gpsgsm.org:${found.port}`);
                  }
                }}
                helperText={`Transporte: ${supportedHardware.find((h) => h.label === deviceType)?.transport || 'TCP'} en puerto ${supportedHardware.find((h) => h.label === deviceType)?.port || 7018}`}
              >
                {Array.from(new Set(supportedHardware.map((h) => h.manufacturer))).map((mfg) => (
                  <optgroup key={mfg} label={mfg}>
                    {supportedHardware
                      .filter((h) => h.manufacturer === mfg)
                      .map((h) => (
                        <option key={h.id} value={h.label}>
                          {h.label}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </FloatingSelect>

              <FloatingInput
                label="Dirección del servidor"
                value={serverAddress}
                onChange={(e) => setServerAddress(e.target.value)}
                className="iot-mono text-xs"
                actionButton={
                  <button
                    type="button"
                    onClick={() => setServerAddress('127.0.0.1:7018')}
                    className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2 py-0.5 text-[10px] font-semibold text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-3)]"
                  >
                    IP
                  </button>
                }
                helperText="Host y puerto del servidor de recepción de telemetría"
              />
            </div>

            {/* Right Column */}
            <div className="space-y-3.5">
              <FloatingInput
                required
                type="text"
                label="ID único (IMEI)"
                value={uniqueId}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '');
                  setUniqueId(digitsOnly);
                }}
                onKeyDown={(e) => {
                  // Permitir teclas de navegación y control del sistema
                  if (
                    e.key === 'Backspace' ||
                    e.key === 'Delete' ||
                    e.key === 'Tab' ||
                    e.key === 'ArrowLeft' ||
                    e.key === 'ArrowRight' ||
                    e.key === 'Home' ||
                    e.key === 'End' ||
                    e.key === 'Enter' ||
                    e.ctrlKey ||
                    e.metaKey
                  ) {
                    return;
                  }
                  // Rechazar cualquier letra o caracter que no sea dígito numérico 0-9
                  if (!/^\d$/.test(e.key)) {
                    e.preventDefault();
                  }
                }}
                onPaste={(e) => {
                  e.preventDefault();
                  const pastedText = e.clipboardData.getData('text');
                  const digitsOnly = pastedText.replace(/\D/g, '');
                  setUniqueId((prev) => (prev + digitsOnly).slice(0, 15));
                }}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={15}
                className="iot-mono text-xs"
                title="Solo dígitos numéricos (0-9)"
                helperText="Solo dígitos numéricos 0-9 (15 dígitos estándar)"
              />

              <FloatingInput
                label="Número de teléfono / SIM"
                icon={Phone}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                name="sim_phone_no_autofill"
                autoComplete="off"
                helperText="SIM card M2M insertada en el equipo"
              />

              <FloatingInput
                label="Contraseña / APN"
                icon={Lock}
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                name="tracker_pwd_no_autofill"
                autoComplete="off"
                helperText="Clave de seguridad o APN configurado"
              />

              <div className="grid grid-cols-2 gap-3 pt-0.5">
                <FloatingInput
                  label="Creador"
                  icon={User}
                  value={user?.fullName || user?.username || 'Administrador'}
                  disabled
                />
                <FloatingInput
                  label="Cuenta"
                  icon={Building}
                  value={currentTenant?.name || 'LABORATORIO / DESARROLLO'}
                  disabled
                />
              </div>
            </div>
          </div>

          {/* Sección de contadores */}
          <div className="border-t border-[var(--iot-surface-border)] pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--iot-ink-secondary)]">
              Contadores de Odómetro y Telemetría
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {/* Mileage Counter */}
              <div className="rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 p-3 space-y-2">
                <FloatingSelect
                  label="Contador de kilometraje"
                  value={mileageCounterType}
                  onChange={(e) => setMileageCounterType(e.target.value)}
                >
                  <option value="GPS">GPS Geodésico</option>
                  <option value="Sensor">Sensor de odómetro</option>
                </FloatingSelect>

                <div className="flex items-center gap-2">
                  <FloatingInput
                    label="Valor inicial"
                    type="number"
                    value={mileageValue === 0 ? '' : mileageValue}
                    onChange={(e) => setMileageValue(Number(e.target.value))}
                    className="iot-mono text-xs"
                    actionButton={<span className="text-[10px] font-semibold text-[var(--iot-ink-tertiary)] px-1">km</span>}
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--iot-ink-secondary)] cursor-pointer select-none whitespace-nowrap pt-1">
                    <input
                      type="checkbox"
                      checked={mileageAuto}
                      onChange={(e) => setMileageAuto(e.target.checked)}
                      className="rounded accent-[var(--iot-accent-500)]"
                    />
                    Auto
                  </label>
                </div>
              </div>

              {/* Engine Hours Counter */}
              <div className="rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 p-3 space-y-2">
                <FloatingSelect
                  label="Contador de horas motor"
                  value={engineHoursType}
                  onChange={(e) => setEngineHoursType(e.target.value)}
                >
                  <option value="Engine ignition sensor">Sensor de Ignición (ACC)</option>
                  <option value="Movement">Detección de Movimiento</option>
                </FloatingSelect>

                <div className="flex items-center gap-2">
                  <FloatingInput
                    label="Valor inicial"
                    type="number"
                    value={engineHoursValue === 0 ? '' : engineHoursValue}
                    onChange={(e) => setEngineHoursValue(Number(e.target.value))}
                    className="iot-mono text-xs"
                    actionButton={<span className="text-[10px] font-semibold text-[var(--iot-ink-tertiary)] px-1">h</span>}
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--iot-ink-secondary)] cursor-pointer select-none whitespace-nowrap pt-1">
                    <input
                      type="checkbox"
                      checked={engineHoursAuto}
                      onChange={(e) => setEngineHoursAuto(e.target.checked)}
                      className="rounded accent-[var(--iot-accent-500)]"
                    />
                    Auto
                  </label>
                </div>
              </div>

              {/* GPRS Traffic Counter */}
              <div className="rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--iot-ink-secondary)]">
                    Tráfico Celular GPRS
                  </span>
                  <button
                    type="button"
                    onClick={() => setGprsTrafficValue(0)}
                    className="text-[10px] font-medium text-[var(--iot-accent-500)] hover:underline"
                  >
                    Restablecer
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <FloatingInput
                    label="Consumo registrado"
                    type="number"
                    value={gprsTrafficValue === 0 ? '' : gprsTrafficValue}
                    onChange={(e) => setGprsTrafficValue(Number(e.target.value))}
                    className="iot-mono text-xs"
                    actionButton={<span className="text-[10px] font-semibold text-[var(--iot-ink-tertiary)] px-1">KB</span>}
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--iot-ink-secondary)] cursor-pointer select-none whitespace-nowrap pt-1">
                    <input
                      type="checkbox"
                      checked={gprsTrafficAuto}
                      onChange={(e) => setGprsTrafficAuto(e.target.checked)}
                      className="rounded accent-[var(--iot-accent-500)]"
                    />
                    Auto
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Acciones de pie */}
          <div className="flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-4">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                icon={RotateCcw}
              >
                Restablecer propiedades
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={Download}
              >
                Exportar propiedades
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={isLoading}
              >
                Agregar Tracker
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RegisterDeviceModal;
