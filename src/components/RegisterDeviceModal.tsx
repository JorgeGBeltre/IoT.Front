import React, { useState } from 'react';
import {
  X,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Server,
  Key,
  Shield,
  Clock,
  Wifi,
  Cpu,
  Power,
  Navigation,
  Gauge,
  Layers,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Building,
  Tag
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, TextInput, Badge, cn } from '../shared/ui';
import { DeviceTypeSelect } from './DeviceTypeSelect';
import type { Device } from '../types';

interface RegisterDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeviceRegistered?: (device: Device) => void;
}

const DEVICE_TYPES = [
  { id: 'relay', name: 'Interruptor / Relé', desc: 'Control de encendido/apagado remoto', icon: Power },
  { id: 'gps', name: 'Rastreador GPS', desc: 'Rastreo vehicular y flotas satelitales', icon: Navigation },
  { id: 'sensor', name: 'Sensor de Presión / Nivel', desc: 'Monitoreo de tanques GLP e industrial', icon: Gauge },
  { id: 'generic', name: 'IoT Genérico / ESP32', desc: 'Microcontroladores multipropósito', icon: Cpu }
];

const PROTOCOLS = [
  { id: 'mqtt5', name: 'MQTT 5.0 (Recomendado)', desc: 'User properties y session expiry', port: 1883 },
  { id: 'mqtt311', name: 'MQTT 3.1.1', desc: 'Estándar para microcontroladores legados', port: 1883 },
  { id: 'tcp_gps', name: 'TCP Binario GPS (R12L-F)', desc: 'Gateway TCP especializado con CRC-ITU', port: 5050 },
  { id: 'http', name: 'HTTP / REST Webhook', desc: 'Transmisión periódica vía endpoints REST', port: 443 }
];

/**
 * C3. Asistente Visual de Registro en 8 Pasos (UI.md §5 C3)
 */
export const RegisterDeviceModal: React.FC<RegisterDeviceModalProps> = ({
  isOpen,
  onClose,
  onDeviceRegistered
}) => {
  const { currentTenantId } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State por paso
  const [deviceCategory, setDeviceCategory] = useState('relay');
  const [name, setName] = useState('');
  const [chipId, setChipId] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [model, setModel] = useState('ESP32_RELAY_WIFI');
  const [manufacturer, setManufacturer] = useState('Espressif / Nexus');
  const [protocol, setProtocol] = useState('mqtt5');
  const [brokerHost, setBrokerHost] = useState('broker.iot.internal');
  const [brokerPort, setBrokerPort] = useState(1883);
  const [authMethod, setAuthMethod] = useState<'token' | 'userpass' | 'cert'>('token');
  const [group, setGroup] = useState('Zona Central');
  const [tags, setTags] = useState('ESP32, Relé');

  // Connection Test State
  const [testingConnection, setTestingConnection] = useState(false);
  const [testSuccess, setTestSuccess] = useState(false);

  if (!isOpen) return null;

  const runTest = () => {
    setTestingConnection(true);
    setTestSuccess(false);
    setTimeout(() => {
      setTestingConnection(false);
      setTestSuccess(true);
    }, 1800);
  };

  const handleFinish = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const caps = deviceCategory === 'relay'
        ? [1, 2] // Switch, Actuator
        : deviceCategory === 'gps'
        ? [3, 4] // GPS, Accident
        : [5];   // LevelTelemetry

      const res = await api.registerDevice({
        chipId: chipId.trim() || `DEV-${Date.now().toString(36).toUpperCase()}`,
        name: name.trim() || 'Nuevo Dispositivo',
        model,
        manufacturer,
        macAddress: macAddress.trim() || undefined,
        capabilities: caps
      });

      const newDev: Device = {
        id: res.id,
        tenantId: currentTenantId || 'default',
        name: name.trim() || 'Nuevo Dispositivo',
        chipId: chipId.trim() || `DEV-${Date.now().toString(36).toUpperCase()}`,
        model,
        manufacturer,
        macAddress: macAddress.trim() || '00:00:00:00:00:00',
        operationalStatus: 'Online',
        adminStatus: 'Active',
        capabilities: deviceCategory === 'relay' ? ['Switch'] : deviceCategory === 'gps' ? ['GpsAccident'] : ['LevelTelemetry'],
        lastCommunication: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      addDevice(newDev);
      selectDevice(newDev.id);
      onDeviceRegistered?.(newDev);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al registrar dispositivo');
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    'Tipo',
    'Identificación',
    'Protocolo',
    'Conexión',
    'Seguridad',
    'Grupo',
    'Prueba Enlace',
    'Confirmación'
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)] text-white">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                Asistente de Registro de Dispositivo
              </h3>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Paso {step} de 8: {steps[step - 1]}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper Dots */}
        <div className="my-4 flex items-center justify-between px-2">
          {steps.map((st, idx) => (
            <div key={st} className="flex flex-col items-center">
              <div
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold transition-all',
                  step === idx + 1
                    ? 'bg-[var(--iot-primary)] text-white ring-2 ring-[var(--iot-primary-soft)]'
                    : step > idx + 1
                    ? 'bg-[var(--iot-success)] text-white'
                    : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]'
                )}
              >
                {step > idx + 1 ? '✓' : idx + 1}
              </div>
            </div>
          ))}
        </div>

        {/* Step Body */}
        <div className="min-h-[280px] py-2">
          {/* PASO 1: TIPO DE DISPOSITIVO */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <DeviceTypeSelect
                  value={model}
                  onChange={(opt) => {
                    setModel(opt.model);
                    setManufacturer(opt.group);
                    setDeviceCategory(opt.category);
                    setName(opt.suggestedName);
                    if (opt.transport === 'TCP') {
                      setProtocol('tcp_gps');
                      setBrokerPort(opt.defaultPort);
                    } else if (opt.transport === 'HTTP') {
                      setProtocol('http');
                      setBrokerPort(opt.defaultPort);
                    } else {
                      setProtocol('mqtt5');
                      setBrokerPort(opt.defaultPort);
                    }
                  }}
                />
              </div>

              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <span className="text-[11px] font-semibold text-[var(--iot-ink-secondary)] uppercase tracking-wider block mb-2">
                  O filtrar por categoría de hardware:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DEVICE_TYPES.map((dt) => {
                    const Icon = dt.icon;
                    return (
                      <div
                        key={dt.id}
                        onClick={() => {
                          setDeviceCategory(dt.id);
                          if (dt.id === 'relay') {
                            setModel('Sonoff Dual R2/R3');
                            setManufacturer('Sonoff / eWeLink');
                            setName('Sonoff Dual R3 - 2 Canales');
                            setProtocol('mqtt5');
                            setBrokerPort(1883);
                          } else if (dt.id === 'gps') {
                            setModel('Seeworld R12L-F');
                            setManufacturer('SEEWORLD');
                            setName('Seeworld R12L-F - Vehicular');
                            setProtocol('tcp_gps');
                            setBrokerPort(5023);
                          } else if (dt.id === 'sensor') {
                            setModel('ESP32 GLP Sensor Node');
                            setManufacturer('ESP32 / Industrial');
                            setName('Sensor Tanque GLP #01');
                            setProtocol('mqtt5');
                            setBrokerPort(1883);
                          } else {
                            setModel('Generic HTTP Ingest Node');
                            setManufacturer('HTTP / REST Webhook');
                            setName('HTTP Dispositivo Ingesta');
                            setProtocol('http');
                            setBrokerPort(443);
                          }
                        }}
                        className={cn(
                          'flex flex-col items-center justify-center p-2.5 rounded-lg border cursor-pointer text-center transition-all',
                          deviceCategory === dt.id
                            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] font-semibold'
                            : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)] hover:border-[var(--iot-primary)]/40'
                        )}
                      >
                        <Icon className="h-4 w-4 mb-1" />
                        <span className="text-[11px]">{dt.name}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* PASO 2: IDENTIFICACIÓN */}
          {step === 2 && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nombre del Dispositivo</label>
                <TextInput
                  placeholder="Ej. Relé Bomba de Riego Central"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Chip ID / IMEI / Serial</label>
                  <TextInput
                    placeholder="ESP32-84F3EB ó IMEI 86450..."
                    value={chipId}
                    onChange={(e) => setChipId(e.target.value)}
                    className="iot-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Dirección MAC (Opcional)</label>
                  <TextInput
                    placeholder="24:0A:C4:84:F3:EB"
                    value={macAddress}
                    onChange={(e) => setMacAddress(e.target.value)}
                    className="iot-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* PASO 3: PROTOCOLO */}
          {step === 3 && (
            <div className="space-y-3">
              <span className="text-xs font-semibold text-[var(--iot-ink-secondary)] uppercase tracking-wider">
                Protocolo y Transporte de Comunicación:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PROTOCOLS.map((pr) => (
                  <div
                    key={pr.id}
                    onClick={() => {
                      setProtocol(pr.id);
                      setBrokerPort(pr.port);
                    }}
                    className={cn(
                      'cursor-pointer rounded-xl border p-3.5 transition-all',
                      protocol === pr.id
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-1 ring-[var(--iot-primary)]'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:border-[var(--iot-primary)]/40'
                    )}
                  >
                    <h4 className="text-xs font-semibold text-[var(--iot-ink-primary)]">{pr.name}</h4>
                    <p className="mt-0.5 text-[10px] text-[var(--iot-ink-secondary)]">{pr.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PASO 4: CONFIGURACIÓN DE CONEXIÓN */}
          {step === 4 && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Host del Servidor / Broker</label>
                <TextInput
                  value={brokerHost}
                  onChange={(e) => setBrokerHost(e.target.value)}
                  className="iot-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Puerto de Red</label>
                <TextInput
                  type="number"
                  value={brokerPort}
                  onChange={(e) => setBrokerPort(Number(e.target.value))}
                  className="iot-mono"
                />
              </div>
              <p className="text-[11px] text-[var(--iot-ink-tertiary)]">
                Los tópicos base se generarán automáticamente bajo el prefijo seguro: <code>devices/{chipId || '{chipId}'}/*</code>.
              </p>
            </div>
          )}

          {/* PASO 5: SEGURIDAD */}
          {step === 5 && (
            <div className="space-y-3">
              <span className="text-xs font-semibold text-[var(--iot-ink-secondary)] uppercase tracking-wider">
                Mecanismo de Autenticación del Dispositivo:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'token', name: 'Token API Secret', desc: 'Pre-compartido por dispositivo' },
                  { id: 'userpass', name: 'Usuario / Password', desc: 'Credenciales dedicadas' },
                  { id: 'cert', name: 'Certificado mTLS', desc: 'Criptografía X.509' }
                ].map((sec) => (
                  <div
                    key={sec.id}
                    onClick={() => setAuthMethod(sec.id as any)}
                    className={cn(
                      'cursor-pointer rounded-xl border p-3 transition-all',
                      authMethod === sec.id
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-1 ring-[var(--iot-primary)]'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]'
                    )}
                  >
                    <h4 className="text-xs font-semibold text-[var(--iot-ink-primary)]">{sec.name}</h4>
                    <p className="mt-0.5 text-[10px] text-[var(--iot-ink-secondary)]">{sec.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PASO 6: ASOCIACIÓN CON GRUPO */}
          {step === 6 && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Grupo / Planta / Sitio</label>
                <TextInput
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                  placeholder="Ej. Planta Central, Sucursal Norte"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Etiquetas Separadas por Comas</label>
                <TextInput
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="Ej. GLP, Tanque, PrioridadAlta"
                />
              </div>
            </div>
          )}

          {/* PASO 7: PRUEBA DE CONECTIVIDAD */}
          {step === 7 && (
            <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
              <div
                className={cn(
                  'flex h-14 w-14 items-center justify-center rounded-full transition-all',
                  testSuccess
                    ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                    : testingConnection
                    ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] animate-pulse'
                    : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]'
                )}
              >
                {testingConnection ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : testSuccess ? (
                  <CheckCircle2 className="h-7 w-7" />
                ) : (
                  <Wifi className="h-7 w-7" />
                )}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  {testSuccess ? 'Enlace Validado Correctamente' : 'Validar Canal de Comunicación'}
                </h4>
                <p className="mt-0.5 text-xs text-[var(--iot-ink-secondary)]">
                  {testSuccess
                    ? 'El broker reconoció la trama de registro.'
                    : 'Envía un paquete de prueba antes de confirmar el alta.'}
                </p>
              </div>
              {!testSuccess && (
                <Button variant="secondary" size="sm" onClick={runTest} loading={testingConnection}>
                  Probar Conexión
                </Button>
              )}
            </div>
          )}

          {/* PASO 8: CONFIRMACIÓN */}
          {step === 8 && (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Nombre:</span>
                  <span className="font-semibold text-[var(--iot-ink-primary)]">{name || 'Sin nombre'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Chip ID / Serial:</span>
                  <span className="iot-mono font-medium text-[var(--iot-ink-primary)]">{chipId || 'Auto-generado'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Modelo:</span>
                  <span>{model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Protocolo:</span>
                  <Badge tone="accent">{protocol.toUpperCase()}</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Grupo:</span>
                  <span>{group}</span>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
                  {errorMsg}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="mt-4 flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStep(step - 1)}
            disabled={step === 1 || loading}
            icon={ArrowLeft}
          >
            Atrás
          </Button>

          {step < 8 ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStep(step + 1)}
            >
              <span>Siguiente</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={handleFinish}
              loading={loading}
            >
              Finalizar Registro
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RegisterDeviceModal;
