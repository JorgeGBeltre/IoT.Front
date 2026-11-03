import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Wifi,
  CheckCircle2,
  AlertCircle,
  X,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Network,
  Cable,
  RefreshCw,
  Sliders,
  Sparkles,
  Copy,
  Check
} from 'lucide-react';
import { Badge, Button, FloatingInput, FloatingSelect, cn } from '../shared/ui';
import {
  InternalProvisioningMethod,
  ONBOARDING_STAGE_LABELS,
  OnboardingVisualStage,
  PROVISIONING_METHOD_PRESENTATION,
  sanitizeUserFacingError
} from '../shared/presentation/labels';
import {
  DiscoveredProvisioningCandidate,
  ProvisioningExecutionOutcome,
  ProvisioningManager
} from '../shared/provisioning/provisioningStrategies';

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

type WizardStep = 'method' | 'configure' | 'progress' | 'result';

const AVAILABLE_METHODS: Array<{
  id: InternalProvisioningMethod;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'BLE_GATT_DIRECT', icon: Bluetooth },
  { id: 'WIFI_SOFT_AP', icon: Wifi },
  { id: 'LOCAL_NETWORK', icon: Network },
  { id: 'USB_SERIAL', icon: Cable }
];

const ORDERED_PROGRESS_STAGES: OnboardingVisualStage[] = [
  'searching',
  'deviceFound',
  'connecting',
  'configuringWifi',
  'sendingCredentials',
  'registeringDevice',
  'awaitingConnection',
  'deviceAdded'
];

export const BleProvisioningModal: React.FC<BleProvisioningModalProps> = ({
  isOpen,
  onClose,
  currentTenantId: _currentTenantId,
  onDeviceProvisioned
}) => {
  const manager = useMemo(() => new ProvisioningManager(), []);
  const abortRef = useRef<AbortController | null>(null);

  const bleSupported = manager.getStrategy('BLE_GATT_DIRECT').isSupported();
  const usbSupported = manager.getStrategy('USB_SERIAL').isSupported();

  const [selectedMethod, setSelectedMethod] = useState<InternalProvisioningMethod>(
    bleSupported ? 'BLE_GATT_DIRECT' : 'WIFI_SOFT_AP'
  );
  const [wizardStep, setWizardStep] = useState<WizardStep>('method');
  const [stage, setStage] = useState<OnboardingVisualStage>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [candidate, setCandidate] = useState<DiscoveredProvisioningCandidate | null>(null);
  const [outcome, setOutcome] = useState<ProvisioningExecutionOutcome | null>(null);
  const [copiedDeferred, setCopiedDeferred] = useState(false);

  // Campos de usuario (las contraseñas Wi-Fi nunca se persisten fuera de la sesión en memoria)
  const [deviceName, setDeviceName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [category, setCategory] = useState<'Switch' | 'Gps' | 'LevelTelemetry' | 'Other'>('Switch');
  const [manualIdentifier, setManualIdentifier] = useState('');
  const [localAddress, setLocalAddress] = useState('');
  const [claimCode, setClaimCode] = useState('');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Opciones avanzadas opcionales según tipo de equipo
  const [startupMode, setStartupMode] = useState<'stay' | 'on' | 'off'>('stay');
  const [pulseEnabled, setPulseEnabled] = useState<'off' | 'on'>('off');
  const [pulseSeconds, setPulseSeconds] = useState('1');
  const [indicatorEnabled, setIndicatorEnabled] = useState<'on' | 'off'>('on');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [tankLengthCm, setTankLengthCm] = useState('200');
  const [tankRadiusCm, setTankRadiusCm] = useState('50');

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      manager.cleanupAll().catch(() => {});
    };
  }, [manager]);

  if (!isOpen) return null;

  const inferCategory = (hint: string) => {
    const upper = hint.toUpperCase();
    if (upper.includes('GLP')) setCategory('LevelTelemetry');
    else if (upper.includes('GPS') || upper.includes('GV50') || upper.includes('TRACK'))
      setCategory('Gps');
    else if (upper.includes('FLIGO') || upper.includes('TOOUR')) setCategory('Other');
    else setCategory('Switch');
  };

  const resetSession = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    manager.cleanupAll().catch(() => {});
    setWizardStep('method');
    setStage('idle');
    setStatusMessage('');
    setCandidate(null);
    setOutcome(null);
    setDeviceName('');
    setRoomName('');
    setManualIdentifier('');
    setLocalAddress('');
    setClaimCode('');
    setWifiSsid('');
    setWifiPassword('');
    setShowAdvanced(false);
    setCopiedDeferred(false);
  };

  const handleClose = () => {
    resetSession();
    onClose();
  };

  const buildParameters = (): Record<string, string> => {
    const params: Record<string, string> = {};
    if (category === 'Switch') {
      params.startup = startupMode;
      params.pulse = pulseEnabled;
      const ms = Math.max(500, Math.round((parseFloat(pulseSeconds) || 1) * 1000));
      params.pulseWidth = String(ms);
      params.sledOnline = indicatorEnabled;
    } else if (category === 'Gps' && emergencyPhone.trim()) {
      params.emergency_phone = emergencyPhone.trim();
    } else if (category === 'LevelTelemetry') {
      if (tankRadiusCm.trim()) params.tank_radius_cm = tankRadiusCm.trim();
      if (tankLengthCm.trim()) params.tank_length_cm = tankLengthCm.trim();
    }
    return params;
  };

  const handleStartDiscovery = async () => {
    setStatusMessage('');
    const strategy = manager.getStrategy(selectedMethod);

    if (selectedMethod === 'BLE_GATT_DIRECT') {
      if (!strategy.isSupported()) {
        setStage('pairingError');
        setStatusMessage(
          'Bluetooth no está habilitado en este navegador. Puede usar Configuración mediante Wi-Fi, Red local o Conexión por cable.'
        );
        return;
      }
      setStage('searching');
      try {
        const found = await strategy.discover!();
        setCandidate(found);
        setDeviceName(found.displayName);
        inferCategory(found.displayName);
        setStage('deviceFound');
        setWizardStep('configure');
      } catch (err) {
        setStage('idle');
        setStatusMessage(sanitizeUserFacingError(err, 'No se seleccionó ningún dispositivo cercano.'));
      }
      return;
    }

    if (selectedMethod === 'WIFI_SOFT_AP') {
      setStage('searching');
      try {
        const found = await strategy.discover!();
        setCandidate(found);
        if (found.chipId) setManualIdentifier(found.chipId);
        if (found.model) inferCategory(found.model);
        setStage('deviceFound');
      } catch {
        setStage('configuringWifi');
      }
      setWizardStep('configure');
      return;
    }

    setStage('configuringWifi');
    setWizardStep('configure');
  };

  const handleProbeLocalDevice = async () => {
    setStatusMessage('');
    setStage('searching');
    try {
      const found = await manager.getStrategy('LOCAL_NETWORK').discover!(localAddress);
      setCandidate(found);
      if (found.chipId) setManualIdentifier(found.chipId);
      if (found.model) inferCategory(found.model);
      if (!deviceName) setDeviceName(found.displayName);
      setStage('deviceFound');
    } catch (err) {
      setStage('configuringWifi');
      setStatusMessage(sanitizeUserFacingError(err));
    }
  };

  const handleExecuteProvisioning = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage('');

    const needsWifi =
      selectedMethod === 'BLE_GATT_DIRECT' ||
      selectedMethod === 'WIFI_SOFT_AP' ||
      selectedMethod === 'USB_SERIAL';

    if (needsWifi && !wifiSsid.trim()) {
      setStatusMessage('Ingrese el nombre de la red Wi-Fi donde se conectará el dispositivo.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setWizardStep('progress');
    setStage('connecting');

    try {
      const strategy = manager.getStrategy(selectedMethod);
      const res = await strategy.execute({
        candidate,
        manualIdentifier,
        deviceName,
        roomName,
        category,
        wifiSsid,
        wifiPassword,
        localHost: localAddress,
        claimSecret: claimCode,
        deviceParameters: buildParameters(),
        signal: controller.signal,
        onStageChange: (nextStage) => setStage(nextStage)
      });

      // Limpiar la contraseña Wi-Fi inmediatamente tras el envío
      setWifiPassword('');
      setOutcome(res);
      setStage('deviceAdded');
      setWizardStep('result');

      onDeviceProvisioned({
        name: res.deviceName,
        chipId: res.chipId,
        category,
        groupName: roomName.trim() || 'Principal'
      });
    } catch (err) {
      const classified = manager.classifyTerminalStage(err);
      setStage(classified.stage);
      setStatusMessage(classified.message);
      setWizardStep('result');
    } finally {
      abortRef.current = null;
    }
  };

  const stagePresentation = ONBOARDING_STAGE_LABELS[stage];
  const currentMethodInfo = PROVISIONING_METHOD_PRESENTATION[selectedMethod];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="relative flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl">
        {/* Cabecera del asistente de vinculación */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="iot-brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--iot-ink-primary)]">
                Agregar dispositivo
              </h2>
              <p className="text-xs text-[var(--iot-ink-secondary)]">
                {stage === 'idle' ? currentMethodInfo.title : stagePresentation.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar asistente"
            className="rounded-full p-1.5 text-[var(--iot-ink-tertiary)] transition-colors hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo del asistente */}
        <div className="max-h-[76vh] overflow-y-auto p-6">
          {statusMessage && wizardStep !== 'result' && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* PASO 1: Selección de método compatible y búsqueda */}
          {wizardStep === 'method' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  Seleccione el método de incorporación
                </h3>
                <p className="mt-0.5 text-xs text-[var(--iot-ink-secondary)]">
                  Elija la opción más cómoda según su dispositivo y computadora.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {AVAILABLE_METHODS.map(({ id, icon: Icon }) => {
                  const info = PROVISIONING_METHOD_PRESENTATION[id];
                  const active = selectedMethod === id;
                  const unavailable =
                    (id === 'BLE_GATT_DIRECT' && !bleSupported) ||
                    (id === 'USB_SERIAL' && !usbSupported);

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedMethod(id);
                        setStatusMessage('');
                      }}
                      className={cn(
                        'flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all cursor-pointer',
                        active
                          ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/55 ring-2 ring-[var(--iot-primary)]/20'
                          : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] hover:border-[var(--iot-primary)]/40'
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div
                          className={cn(
                            'flex h-9 w-9 items-center justify-center rounded-xl',
                            active
                              ? 'bg-[var(--iot-primary)] text-white'
                              : 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        {unavailable && <Badge tone="neutral">Otro navegador</Badge>}
                        {!unavailable && id === 'BLE_GATT_DIRECT' && (
                          <Badge tone="accent">Recomendado</Badge>
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[var(--iot-ink-primary)]">
                          {info.shortLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--iot-ink-secondary)]">
                          {info.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/70 p-3.5 text-xs text-[var(--iot-ink-secondary)]">
                <p className="font-semibold text-[var(--iot-ink-primary)]">Preparación del equipo</p>
                <p className="mt-1">{currentMethodInfo.helperHint}</p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={handleClose}>
                  Cancelar
                </Button>
                <Button
                  variant="primary"
                  onClick={handleStartDiscovery}
                  loading={stage === 'searching'}
                >
                  <span>
                    {stage === 'searching' ? 'Buscando dispositivos...' : 'Buscar dispositivo'}
                  </span>
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* PASO 2: Dispositivo encontrado + Credenciales Wi-Fi y Ubicación */}
          {wizardStep === 'configure' && (
            <form onSubmit={handleExecuteProvisioning} className="space-y-4">
              {candidate && (
                <div className="flex items-center justify-between rounded-xl border border-[var(--iot-success)]/35 bg-[var(--iot-success-soft)] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                    <div>
                      <p className="text-xs font-bold text-[var(--iot-ink-primary)]">
                        {ONBOARDING_STAGE_LABELS.deviceFound.title}
                      </p>
                      <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                        {candidate.displayName}
                      </p>
                    </div>
                  </div>
                  <Badge tone="success">Listo</Badge>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FloatingInput
                  label="Nombre del dispositivo"
                  required
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="Ej. Luz Sala Principal"
                />

                <FloatingInput
                  label="Ubicación o habitación"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Ej. Sala, Oficina, Almacén"
                />
              </div>

              <FloatingSelect
                label="Categoría del equipo"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as 'Switch' | 'Gps' | 'LevelTelemetry' | 'Other')
                }
              >
                <option value="Switch">Interruptor inteligente</option>
                <option value="Gps">Localizador GPS</option>
                <option value="LevelTelemetry">Sensor de nivel y presión</option>
                <option value="Other">Terminal inteligente</option>
              </FloatingSelect>

              {selectedMethod !== 'BLE_GATT_DIRECT' && (
                <FloatingInput
                  label="Código del dispositivo"
                  required={selectedMethod !== 'USB_SERIAL'}
                  value={manualIdentifier}
                  onChange={(e) => setManualIdentifier(e.target.value)}
                  placeholder="Código impreso en el equipo o visible en su red Wi-Fi"
                />
              )}

              {selectedMethod === 'LOCAL_NETWORK' && (
                <div className="space-y-3 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] p-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <FloatingInput
                        label="Equipo en red local (opcional)"
                        value={localAddress}
                        onChange={(e) => setLocalAddress(e.target.value)}
                        placeholder="Nombre local o dirección en su red"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleProbeLocalDevice}
                      loading={stage === 'searching'}
                    >
                      Detectar
                    </Button>
                  </div>
                  <FloatingInput
                    label="Código de vinculación (opcional)"
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value)}
                    placeholder="Si el equipo ya tiene internet, ingrese su clave de vinculación"
                  />
                </div>
              )}

              {(selectedMethod !== 'LOCAL_NETWORK' || !claimCode.trim()) && (
                <div className="space-y-3 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] p-4">
                  <p className="text-xs font-semibold text-[var(--iot-ink-primary)]">
                    Red Wi-Fi de 2.4 GHz
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FloatingInput
                      label="Nombre de la red Wi-Fi"
                      required={selectedMethod !== 'LOCAL_NETWORK'}
                      value={wifiSsid}
                      onChange={(e) => setWifiSsid(e.target.value)}
                      placeholder="Nombre de su Wi-Fi"
                    />
                    <FloatingInput
                      label="Contraseña Wi-Fi"
                      type="password"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      placeholder="Contraseña de su red"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                    La contraseña se utiliza únicamente para conectar el dispositivo y no se guarda en la aplicación.
                  </p>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--iot-primary)] hover:underline cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{showAdvanced ? 'Ocultar ajustes iniciales' : 'Ajustes iniciales del dispositivo'}</span>
                </button>

                {showAdvanced && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] p-3.5 sm:grid-cols-2">
                    {category === 'Switch' && (
                      <>
                        <FloatingSelect
                          label="Al volver la energía"
                          value={startupMode}
                          onChange={(e) => setStartupMode(e.target.value as 'stay' | 'on' | 'off')}
                        >
                          <option value="stay">Conservar último estado</option>
                          <option value="off">Mantener apagado</option>
                          <option value="on">Encender automáticamente</option>
                        </FloatingSelect>
                        <FloatingSelect
                          label="Indicador luminoso"
                          value={indicatorEnabled}
                          onChange={(e) => setIndicatorEnabled(e.target.value as 'on' | 'off')}
                        >
                          <option value="on">Encendido</option>
                          <option value="off">Modo nocturno (apagado)</option>
                        </FloatingSelect>
                        <FloatingSelect
                          label="Apagado automático (pulso)"
                          value={pulseEnabled}
                          onChange={(e) => setPulseEnabled(e.target.value as 'off' | 'on')}
                        >
                          <option value="off">Desactivado</option>
                          <option value="on">Activado</option>
                        </FloatingSelect>
                        {pulseEnabled === 'on' && (
                          <FloatingInput
                            label="Duración del pulso (segundos)"
                            type="number"
                            value={pulseSeconds}
                            onChange={(e) => setPulseSeconds(e.target.value)}
                          />
                        )}
                      </>
                    )}
                    {category === 'Gps' && (
                      <div className="sm:col-span-2">
                        <FloatingInput
                          label="Teléfono de contacto para alertas"
                          value={emergencyPhone}
                          onChange={(e) => setEmergencyPhone(e.target.value)}
                          placeholder="+1 809 555 0100"
                        />
                      </div>
                    )}
                    {category === 'LevelTelemetry' && (
                      <>
                        <FloatingInput
                          label="Radio del tanque (cm)"
                          type="number"
                          value={tankRadiusCm}
                          onChange={(e) => setTankRadiusCm(e.target.value)}
                        />
                        <FloatingInput
                          label="Longitud del tanque (cm)"
                          type="number"
                          value={tankLengthCm}
                          onChange={(e) => setTankLengthCm(e.target.value)}
                        />
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-[var(--iot-surface-border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  icon={ArrowLeft}
                  onClick={() => {
                    setWizardStep('method');
                    setStage('idle');
                  }}
                >
                  Atrás
                </Button>
                <Button type="submit" variant="primary">
                  <span>Vincular dispositivo</span>
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </form>
          )}

          {/* PASO 3: Progreso visual con estados claros */}
          {wizardStep === 'progress' && (
            <div className="space-y-6 py-4">
              <div className="flex flex-col items-center text-center">
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                  <Loader2 className="h-8 w-8 animate-spin" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[var(--iot-ink-primary)]">
                  {stagePresentation.title}
                </h3>
                <p className="mt-1 max-w-sm text-xs text-[var(--iot-ink-secondary)]">
                  {stagePresentation.description}
                </p>
              </div>

              <div className="space-y-2 rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] p-4">
                {ORDERED_PROGRESS_STAGES.slice(2, 7).map((st) => {
                  const activeIndex = ORDERED_PROGRESS_STAGES.indexOf(stage);
                  const thisIndex = ORDERED_PROGRESS_STAGES.indexOf(st);
                  const done = activeIndex > thisIndex;
                  const current = activeIndex === thisIndex;
                  return (
                    <div key={st} className="flex items-center justify-between py-1 text-xs">
                      <span
                        className={cn(
                          'font-medium',
                          current
                            ? 'font-bold text-[var(--iot-primary)]'
                            : done
                              ? 'text-[var(--iot-ink-primary)]'
                              : 'text-[var(--iot-ink-tertiary)]'
                        )}
                      >
                        {ONBOARDING_STAGE_LABELS[st].title}
                      </span>
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 text-[var(--iot-success)]" />
                      ) : current ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--iot-primary)]" />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-[var(--iot-surface-border)]" />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    abortRef.current?.abort();
                    setStage('pairingError');
                    setStatusMessage('Vinculación cancelada por el usuario.');
                    setWizardStep('result');
                  }}
                >
                  Cancelar emparejamiento
                </Button>
              </div>
            </div>
          )}

          {/* PASO 4: Resultado final (Dispositivo agregado o Recuperación ante error) */}
          {wizardStep === 'result' && (
            <div className="space-y-5 py-3 text-center">
              <div
                className={cn(
                  'mx-auto flex h-16 w-16 items-center justify-center rounded-full',
                  stagePresentation.isSuccess
                    ? 'bg-[var(--iot-success-soft)] text-[var(--iot-success)]'
                    : 'bg-[var(--iot-danger-soft)] text-[var(--iot-danger)]'
                )}
              >
                {stagePresentation.isSuccess ? (
                  <CheckCircle2 className="h-8 w-8" />
                ) : (
                  <AlertCircle className="h-8 w-8" />
                )}
              </div>

              <div>
                <h3 className="text-base font-bold text-[var(--iot-ink-primary)]">
                  {stagePresentation.title}
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-[var(--iot-ink-secondary)]">
                  {statusMessage || stagePresentation.description}
                </p>
              </div>

              {stagePresentation.isSuccess && outcome && (
                <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] p-4 text-left text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--iot-ink-secondary)]">Nombre</span>
                    <span className="font-semibold text-[var(--iot-ink-primary)]">
                      {outcome.deviceName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--iot-ink-secondary)]">Estado de enlace</span>
                    <Badge tone={outcome.verifiedOnline ? 'success' : 'warning'}>
                      {outcome.verifiedOnline ? 'En línea' : 'Esperando primera conexión'}
                    </Badge>
                  </div>

                  {outcome.softApDeferredPayload && (
                    <div className="mt-3 space-y-2 border-t border-[var(--iot-surface-border)] pt-3">
                      <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                        Su dispositivo ya quedó registrado en su cuenta. Si esta computadora solo tiene una tarjeta Wi-Fi, conéctese ahora a la red temporal del equipo y pulse «Enviar configuración al equipo».
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            try {
                              for (const host of ['192.168.4.1', '10.10.7.1']) {
                                const r = await fetch(`http://${host}/ap`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: outcome.softApDeferredPayload
                                }).catch(() => null);
                                if (r?.ok) {
                                  setOutcome({
                                    ...outcome,
                                    softApDeferredPayload: undefined,
                                    verifiedOnline: true
                                  });
                                  return;
                                }
                              }
                              setStatusMessage(
                                'Conéctese primero a la red Wi-Fi temporal del equipo e inténtelo nuevamente.'
                              );
                            } catch {
                              /* ignore */
                            }
                          }}
                        >
                          Enviar configuración al equipo
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          icon={copiedDeferred ? Check : Copy}
                          onClick={async () => {
                            await navigator.clipboard
                              .writeText(outcome.softApDeferredPayload!)
                              .catch(() => {});
                            setCopiedDeferred(true);
                            setTimeout(() => setCopiedDeferred(false), 1800);
                          }}
                        >
                          {copiedDeferred ? 'Copiado' : 'Copiar respaldo'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-2">
                {!stagePresentation.isSuccess && (
                  <Button
                    type="button"
                    variant="secondary"
                    icon={RefreshCw}
                    onClick={() => {
                      setStatusMessage('');
                      setWizardStep('configure');
                      setStage('configuringWifi');
                    }}
                  >
                    Reintentar
                  </Button>
                )}
                <Button type="button" variant="primary" onClick={handleClose}>
                  {stagePresentation.isSuccess ? 'Finalizar' : 'Cerrar'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BleProvisioningModal;
