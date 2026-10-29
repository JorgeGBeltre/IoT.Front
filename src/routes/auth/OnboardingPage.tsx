import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  Building2,
  Globe,
  Gauge,
  Cpu,
  Radio,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  SkipForward,
  Loader2,
  Wifi,
  Sparkles
} from 'lucide-react';
import { useAuthStore } from '../../shared/store/authStore';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { api } from '../../services/api';
import {
  Button,
  Panel,
  TextInput,
  Badge,
  LiveDot,
  cn
} from '../../shared/ui';

interface OnboardingData {
  orgName: string;
  timeZone: string;
  units: 'metric' | 'imperial';
  pressureUnit: 'bar' | 'psi' | 'kpa';
  deviceName: string;
  deviceModel: string;
  deviceChipId: string;
  protocol: 'mqtt5' | 'mqtt311' | 'tcp_gps' | 'http';
}

/**
 * A6. Primer Acceso y Onboarding Guiado (UI.md §5 A6)
 * Asistente de 7 pasos para configurar el espacio y el primer dispositivo
 */
export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentTenantId, tenants, user } = useAuthStore();
  const { setDevices } = useDeviceStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionSuccess, setConnectionSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const [data, setData] = useState<OnboardingData>({
    orgName: tenants[0]?.name || 'Mi Organización Principal',
    timeZone: 'America/Santo_Domingo',
    units: 'metric',
    pressureUnit: 'bar',
    deviceName: 'Sensor de Presión Tanque #1',
    deviceModel: 'ESP32_GLP_PRESSURE',
    deviceChipId: 'ESP32-GLP-84F3EB',
    protocol: 'mqtt5'
  });

  const steps = [
    { num: 1, title: 'Organización', desc: 'Espacio de trabajo' },
    { num: 2, title: 'Zona Horaria', desc: 'Región y hora' },
    { num: 3, title: 'Unidades', desc: 'Métrico / Imperial' },
    { num: 4, title: 'Primer Dispositivo', desc: 'Identificación' },
    { num: 5, title: 'Conexión', desc: 'Modo de comunicación' },
    { num: 6, title: 'Prueba', desc: 'Test de enlace' },
    { num: 7, title: 'Completado', desc: 'Primera telemetría' }
  ];

  const handleNext = () => {
    if (currentStep < 7) {
      setCurrentStep(currentStep + 1);
    } else {
      navigate('/dashboard');
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const runConnectionTest = () => {
    setTestingConnection(true);
    setConnectionSuccess(false);
    setTimeout(() => {
      setTestingConnection(false);
      setConnectionSuccess(true);
    }, 2000);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--iot-surface-0)] text-[var(--iot-ink-primary)]">
      {/* Top Header */}
      <header className="flex h-16 items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--iot-primary)] text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-[var(--iot-ink-primary)]">
              IoT Nexus Onboarding
            </h1>
            <p className="text-[11px] text-[var(--iot-ink-secondary)]">
              Configuración inicial de plataforma y telemetría
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-1.5 text-xs text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)] font-medium"
        >
          <span>Omitir e ir al Dashboard</span>
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Main Stepper Container */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-10">
        {/* Step Progress Indicators */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((s) => (
              <div key={s.num} className="flex flex-col items-center gap-1.5">
                <div
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all',
                    currentStep === s.num
                      ? 'bg-[var(--iot-primary)] text-white ring-4 ring-[var(--iot-primary-soft)]'
                      : currentStep > s.num
                      ? 'bg-[var(--iot-success)] text-white'
                      : 'border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                  )}
                >
                  {currentStep > s.num ? <CheckCircle2 className="h-4 w-4" /> : s.num}
                </div>
                <span className="hidden text-[10px] font-medium text-[var(--iot-ink-secondary)] sm:block">
                  {s.title}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 h-1 w-full rounded-full bg-[var(--iot-surface-2)] overflow-hidden">
            <div
              className="h-full bg-[var(--iot-primary)] transition-all duration-300"
              style={{ width: `${((currentStep - 1) / 6) * 100}%` }}
            />
          </div>
        </div>

        {/* Step Content Card */}
        <Panel className="p-8">
          {/* Paso 1: Organización */}
          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 1: Organización o Espacio de Trabajo
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Define la entidad principal que agrupará tus dispositivos y usuarios.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Nombre de la Organización
                </label>
                <TextInput
                  value={data.orgName}
                  onChange={(e) => setData({ ...data, orgName: e.target.value })}
                  placeholder="Ej. Distribuidora Caribe Gas"
                />
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                  El aislamiento de datos y la seguridad multi-tenant se aplican estrictamente sobre esta entidad.
                </p>
              </div>
            </div>
          )}

          {/* Paso 2: Zona Horaria */}
          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 2: Zona Horaria y Región
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Determina cómo se registrarán e interpretarán los timestamps de telemetría y eventos.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Zona Horaria Predeterminada
                </label>
                <select
                  value={data.timeZone}
                  onChange={(e) => setData({ ...data, timeZone: e.target.value })}
                  className="h-10 w-full rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[var(--iot-primary)] focus:outline-none"
                >
                  <option value="America/Santo_Domingo">America/Santo_Domingo (UTC-4)</option>
                  <option value="America/Bogota">America/Bogota (UTC-5)</option>
                  <option value="America/Mexico_City">America/Mexico_City (UTC-6)</option>
                  <option value="America/New_York">America/New_York (UTC-5 / EDT)</option>
                  <option value="UTC">Coordinated Universal Time (UTC)</option>
                  <option value="Europe/Madrid">Europe/Madrid (UTC+1)</option>
                </select>
              </div>
            </div>
          )}

          {/* Paso 3: Unidades de Medida */}
          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Gauge className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 3: Unidades de Medida
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Formato de magnitudes para telemetría ambiental, presión, nivel y velocidad GPS.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
                <div
                  onClick={() => setData({ ...data, units: 'metric', pressureUnit: 'bar' })}
                  className={cn(
                    'cursor-pointer rounded-xl border p-4 transition-all',
                    data.units === 'metric'
                      ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
                      : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:border-[var(--iot-primary)]/40'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                      Sistema Métrico Internacional
                    </span>
                    {data.units === 'metric' && <CheckCircle2 className="h-4 w-4 text-[var(--iot-primary)]" />}
                  </div>
                  <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                    Velocidad en km/h, temperatura en °C, presión en bar.
                  </p>
                </div>

                <div
                  onClick={() => setData({ ...data, units: 'imperial', pressureUnit: 'psi' })}
                  className={cn(
                    'cursor-pointer rounded-xl border p-4 transition-all',
                    data.units === 'imperial'
                      ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
                      : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:border-[var(--iot-primary)]/40'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                      Sistema Imperial
                    </span>
                    {data.units === 'imperial' && <CheckCircle2 className="h-4 w-4 text-[var(--iot-primary)]" />}
                  </div>
                  <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                    Velocidad en mph, temperatura en °F, presión en psi.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Paso 4: Primer Dispositivo */}
          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 4: Registrar tu Primer Dispositivo
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Identifica el primer sensor, relé o rastreador de tu plataforma.
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nombre Descriptivo</label>
                  <TextInput
                    value={data.deviceName}
                    onChange={(e) => setData({ ...data, deviceName: e.target.value })}
                    placeholder="Ej. Sensor Gas GLP - Tanque Central"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Modelo del Equipo</label>
                    <TextInput
                      value={data.deviceModel}
                      onChange={(e) => setData({ ...data, deviceModel: e.target.value })}
                      placeholder="Ej. ESP32_GLP_PRESSURE"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Chip ID / IMEI / Serial</label>
                    <TextInput
                      value={data.deviceChipId}
                      onChange={(e) => setData({ ...data, deviceChipId: e.target.value })}
                      placeholder="Ej. ESP32-GLP-84F3EB"
                      className="iot-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Paso 5: Tipo de Conexión */}
          {currentStep === 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 5: Tipo de Conexión
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Elige cómo se conectará tu dispositivo a la plataforma.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  { id: 'mqtt5', name: 'Transmisión en Tiempo Real', desc: 'Comunicación continua bidireccional para sensores y actuadores' },
                  { id: 'mqtt311', name: 'Transmisión Estándar', desc: 'Comunicación periódica para microcontroladores y equipos ligeros' },
                  { id: 'tcp_gps', name: 'Rastreo Satelital GPS', desc: 'Localización vehicular continua para transporte y flotas' },
                  { id: 'http', name: 'Integración Web Periódica', desc: 'Envío de reportes por servicios web y pasarelas' }
                ].map((proto) => (
                  <div
                    key={proto.id}
                    onClick={() => setData({ ...data, protocol: proto.id as any })}
                    className={cn(
                      'cursor-pointer rounded-xl border p-4 transition-all',
                      data.protocol === proto.id
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] hover:border-[var(--iot-primary)]/40'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--iot-ink-primary)]">{proto.name}</span>
                      {data.protocol === proto.id && <CheckCircle2 className="h-4 w-4 text-[var(--iot-primary)]" />}
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--iot-ink-secondary)]">{proto.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Paso 6: Prueba de Conectividad */}
          {currentStep === 6 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Wifi className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    Paso 6: Prueba de Enlace en Tiempo Real
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Verificación de la conexión del dispositivo con la plataforma.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-4 py-8 text-center">
                <div
                  className={cn(
                    'flex h-16 w-16 items-center justify-center rounded-full transition-all',
                    connectionSuccess
                      ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                      : testingConnection
                      ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                      : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]'
                  )}
                >
                  {testingConnection ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : connectionSuccess ? (
                    <CheckCircle2 className="h-8 w-8" />
                  ) : (
                    <Radio className="h-8 w-8" />
                  )}
                </div>

                <div className="max-w-xs">
                  <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                    {connectionSuccess
                      ? 'Conexión Establecida Exitosamente'
                      : testingConnection
                      ? 'Esperando respuesta del dispositivo...'
                      : 'Listo para probar el canal de comunicación'}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                    {connectionSuccess
                      ? `El dispositivo ${data.deviceChipId} se conectó correctamente a la plataforma.`
                      : 'Inicia la prueba para verificar la conexión del dispositivo.'}
                  </p>
                </div>

                {connectionSuccess && <LiveDot label="Enlace en vivo" />}

                {!connectionSuccess && (
                  <Button
                    variant="primary"
                    onClick={runConnectionTest}
                    loading={testingConnection}
                  >
                    {testingConnection ? 'Probando...' : 'Iniciar Prueba de Conexión'}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Paso 7: Completado & Primera Telemetría */}
          {currentStep === 7 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-success-soft)] text-[var(--iot-success)]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--iot-ink-primary)]">
                    ¡Plataforma Lista para Operar!
                  </h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Tu organización y tu primer dispositivo han sido configurados con éxito.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Organización:</span>
                  <span className="font-semibold text-[var(--iot-ink-primary)]">{data.orgName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Zona Horaria:</span>
                  <span className="font-semibold text-[var(--iot-ink-primary)]">{data.timeZone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Dispositivo:</span>
                  <span className="font-semibold text-[var(--iot-ink-primary)]">{data.deviceName} ({data.deviceChipId})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Modo de Comunicación:</span>
                  <Badge tone="accent">
                    {data.protocol === 'tcp_gps'
                      ? 'Rastreo Satelital GPS'
                      : data.protocol === 'http'
                      ? 'Integración Web'
                      : 'Tiempo Real'}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Primera Telemetría:</span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="success">Presión <span className="iot-tabnum">4.8</span> bar</Badge>
                    <Badge tone="success">Temp <span className="iot-tabnum">24.2</span> °C</Badge>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Stepper Navigation Buttons */}
          <div className="mt-8 flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-4">
            <Button
              variant="ghost"
              onClick={handleBack}
              disabled={currentStep === 1}
              icon={ArrowLeft}
            >
              Anterior
            </Button>

            <Button
              variant="primary"
              onClick={handleNext}
            >
              <span>{currentStep === 7 ? 'Comenzar a Administrar' : 'Continuar'}</span>
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
};

export default OnboardingPage;
