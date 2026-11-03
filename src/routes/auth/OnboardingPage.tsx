import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers,
  Building2,
  Globe,
  Gauge,
  Cpu,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  SkipForward,
  Loader2,
  Wifi,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { useAuthStore } from '../../shared/store/authStore';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { api } from '../../services/api';
import { apiClient } from '../../shared/api/client';
import { sanitizeUserFacingError } from '../../shared/presentation/labels';
import { Button, Panel, TextInput, Badge, LiveDot, cn } from '../../shared/ui';

interface OnboardingData {
  orgName: string;
  timeZone: string;
  units: 'metric' | 'imperial';
  deviceName: string;
  deviceCategory: 'Switch' | 'Gps' | 'LevelTelemetry';
  deviceSerial: string;
}

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentTenantId, tenants } = useAuthStore();
  const { setDevices } = useDeviceStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [registering, setRegistering] = useState(false);
  const [registeredDeviceId, setRegisteredDeviceId] = useState<string | null>(null);
  const [deviceOnline, setDeviceOnline] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [data, setData] = useState<OnboardingData>({
    orgName: tenants[0]?.name || 'Mi Espacio Inteligente',
    timeZone: 'America/Santo_Domingo',
    units: 'metric',
    deviceName: '',
    deviceCategory: 'Switch',
    deviceSerial: ''
  });

  const steps = [
    { num: 1, title: 'Espacio' },
    { num: 2, title: 'Región' },
    { num: 3, title: 'Unidades' },
    { num: 4, title: 'Equipo' },
    { num: 5, title: 'Vinculación' },
    { num: 6, title: 'Listo' }
  ];

  const handleRegisterAndVerify = async () => {
    if (!data.deviceName.trim() || !data.deviceSerial.trim()) {
      setStepError('Complete el nombre y el código del dispositivo antes de vincularlo.');
      return;
    }

    setRegistering(true);
    setStepError(null);
    try {
      const res = await apiClient.post<{
        credentials: { deviceId: string };
      }>('/devices/provision', {
        chipId: data.deviceSerial.trim(),
        name: data.deviceName.trim(),
        capabilities: [data.deviceCategory],
        pairingMode: 'onboarding'
      });

      const deviceId = res.data.credentials.deviceId;
      setRegisteredDeviceId(deviceId);

      const refreshedList = await api.getDevices(currentTenantId);
      setDevices(refreshedList);

      const detail = await api.getDeviceById(deviceId);
      setDeviceOnline(detail?.operationalStatus === 'Online');
    } catch (err) {
      setStepError(sanitizeUserFacingError(err, 'No se pudo registrar el dispositivo en su cuenta.'));
    } finally {
      setRegistering(false);
    }
  };

  const handleNext = () => {
    setStepError(null);
    if (currentStep === 4 && (!data.deviceName.trim() || !data.deviceSerial.trim())) {
      setStepError('Ingrese un nombre y el código de su primer equipo, o pulse «Omitir» arriba.');
      return;
    }
    if (currentStep < 6) {
      setCurrentStep(currentStep + 1);
    } else {
      navigate('/dashboard');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--iot-surface-0)] text-[var(--iot-ink-primary)]">
      <header className="flex h-16 items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-6">
        <div className="flex items-center gap-3">
          <div className="iot-brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-[var(--iot-ink-primary)]">
              Configuración inicial
            </h1>
            <p className="text-[11px] text-[var(--iot-ink-secondary)]">
              Prepare su cuenta y agregue su primer dispositivo
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)] cursor-pointer"
        >
          <span>Omitir e ir al inicio</span>
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-10">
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
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--iot-surface-2)]">
            <div
              className="iot-brand-gradient h-full transition-all duration-300"
              style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
            />
          </div>
        </div>

        <Panel className="p-8">
          {stepError && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{stepError}</span>
            </div>
          )}

          {currentStep === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Nombre de su hogar u organización</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Organice sus ubicaciones, habitaciones y dispositivos en un solo lugar.
                  </p>
                </div>
              </div>
              <div className="space-y-2 pt-2">
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Nombre del espacio
                </label>
                <TextInput
                  value={data.orgName}
                  onChange={(e) => setData({ ...data, orgName: e.target.value })}
                  placeholder="Ej. Mi Hogar / Flota Central"
                />
              </div>
            </div>
          )}

          {currentStep === 2 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Zona horaria</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Se utilizará para temporizadores, horarios e historial de actividad.
                  </p>
                </div>
              </div>
              <select
                value={data.timeZone}
                onChange={(e) => setData({ ...data, timeZone: e.target.value })}
                className="h-11 w-full rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[var(--iot-primary)] focus:outline-none"
              >
                <option value="America/Santo_Domingo">Santo Domingo (UTC-4)</option>
                <option value="America/Bogota">Bogotá / Lima (UTC-5)</option>
                <option value="America/Mexico_City">Ciudad de México (UTC-6)</option>
                <option value="America/New_York">Nueva York / Miami (UTC-5)</option>
                <option value="Europe/Madrid">Madrid (UTC+1)</option>
              </select>
            </div>
          )}

          {currentStep === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Gauge className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Unidades de visualización</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Elija cómo desea consultar temperatura, velocidad y presión.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                {[
                  {
                    id: 'metric' as const,
                    title: 'Sistema Métrico',
                    desc: 'Velocidad en km/h, temperatura en °C y volumen en litros.'
                  },
                  {
                    id: 'imperial' as const,
                    title: 'Sistema Imperial',
                    desc: 'Velocidad en mph, temperatura en °F y presión en PSI.'
                  }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setData({ ...data, units: opt.id })}
                    className={cn(
                      'rounded-2xl border p-4 text-left transition-all cursor-pointer',
                      data.units === opt.id
                        ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
                        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{opt.title}</span>
                      {data.units === opt.id && (
                        <CheckCircle2 className="h-4 w-4 text-[var(--iot-primary)]" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentStep === 4 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Identifique su primer equipo</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Puede vincular por Bluetooth más adelante desde «Agregar dispositivo».
                  </p>
                </div>
              </div>
              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                    Nombre del dispositivo
                  </label>
                  <TextInput
                    value={data.deviceName}
                    onChange={(e) => setData({ ...data, deviceName: e.target.value })}
                    placeholder="Ej. Interruptor Entrada / Vehículo 01"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Tipo de dispositivo
                    </label>
                    <select
                      value={data.deviceCategory}
                      onChange={(e) =>
                        setData({
                          ...data,
                          deviceCategory: e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry'
                        })
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
                    >
                      <option value="Switch">Interruptor inteligente</option>
                      <option value="Gps">Localizador GPS</option>
                      <option value="LevelTelemetry">Sensor de nivel y presión</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Código del equipo
                    </label>
                    <TextInput
                      value={data.deviceSerial}
                      onChange={(e) => setData({ ...data, deviceSerial: e.target.value })}
                      placeholder="Código impreso en el dispositivo"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {currentStep === 5 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Wifi className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Registrando dispositivo en su cuenta</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Asociación real en el servidor y comprobación de estado actual.
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-4 py-6 text-center">
                <div
                  className={cn(
                    'flex h-16 w-16 items-center justify-center rounded-full',
                    registeredDeviceId
                      ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                      : 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                  )}
                >
                  {registering ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : registeredDeviceId ? (
                    <CheckCircle2 className="h-8 w-8" />
                  ) : (
                    <Wifi className="h-8 w-8" />
                  )}
                </div>
                <div className="max-w-sm">
                  <h3 className="text-sm font-bold">
                    {registeredDeviceId
                      ? 'Dispositivo agregado a su cuenta'
                      : registering
                        ? 'Registrando dispositivo...'
                        : `Listo para vincular «${data.deviceName}»`}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                    {registeredDeviceId
                      ? deviceOnline
                        ? 'El dispositivo ya está transmitiendo en línea.'
                        : 'El equipo quedó asociado a su cuenta y pasará a «En línea» en cuanto se encienda y conecte a Wi-Fi.'
                      : 'Pulse el botón para registrar el dispositivo en la plataforma.'}
                  </p>
                </div>

                {registeredDeviceId && deviceOnline && <LiveDot label="En línea" />}

                {!registeredDeviceId && (
                  <Button
                    variant="primary"
                    onClick={handleRegisterAndVerify}
                    loading={registering}
                  >
                    Vincular ahora
                  </Button>
                )}
              </div>
            </div>
          )}

          {currentStep === 6 && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-[var(--iot-surface-border)] pb-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-success-soft)] text-[var(--iot-success)]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">¡Todo listo!</h2>
                  <p className="text-xs text-[var(--iot-ink-secondary)]">
                    Su cuenta está configurada y sincronizada con la plataforma.
                  </p>
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Espacio:</span>
                  <span className="font-semibold">{data.orgName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Zona horaria:</span>
                  <span className="font-semibold">{data.timeZone}</span>
                </div>
                {registeredDeviceId && (
                  <div className="flex justify-between">
                    <span className="text-[var(--iot-ink-secondary)]">Dispositivo vinculado:</span>
                    <Badge tone={deviceOnline ? 'success' : 'accent'}>
                      {data.deviceName} ({deviceOnline ? 'En línea' : 'Registrado'})
                    </Badge>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-4">
            <Button
              variant="ghost"
              onClick={() => currentStep > 1 && setCurrentStep(currentStep - 1)}
              disabled={currentStep === 1}
              icon={ArrowLeft}
            >
              Anterior
            </Button>

            <Button
              variant="primary"
              disabled={currentStep === 5 && !registeredDeviceId}
              onClick={handleNext}
            >
              <span>{currentStep === 6 ? 'Ir a mis dispositivos' : 'Continuar'}</span>
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
};

export default OnboardingPage;
