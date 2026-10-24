import React, { useState } from 'react';
import {
  Radio,
  X,
  CheckCircle2,
  AlertCircle,
  Server,
  Layers,
  Check,
  Send,
  Loader2,
  Copy,
  ExternalLink,
  ShieldCheck,
  Cpu
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { Button, TextInput, Badge, cn } from '../shared/ui';
import { DeviceTypeSelect, DEVICE_CATALOG, DeviceTypeOption } from './DeviceTypeSelect';
import type { Device } from '../types';

interface HttpTcpProvisioningModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDeviceProvisioned?: (device: Device) => void;
}

/**
 * C5. Asistente Especializado de Aprovisionamiento HTTP / TCP & GPS Trackers (UI.md §5 C5)
 */
export const HttpTcpProvisioningModal: React.FC<HttpTcpProvisioningModalProps> = ({
  isOpen,
  onClose,
  onDeviceProvisioned
}) => {
  const { currentTenantId } = useAuthStore();
  const { addDevice, selectDevice } = useDeviceStore();

  const [selectedProfile, setSelectedProfile] = useState<DeviceTypeOption>(DEVICE_CATALOG[0]);
  const [deviceName, setDeviceName] = useState(DEVICE_CATALOG[0].suggestedName);
  const [identifier, setIdentifier] = useState('');
  const [group, setGroup] = useState('Flota Principal');
  const [serverHost, setServerHost] = useState('broker.iot.internal');
  const [serverPort, setServerPort] = useState(DEVICE_CATALOG[0].defaultPort);

  const [copiedConfig, setCopiedConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successDevice, setSuccessDevice] = useState<Device | null>(null);

  if (!isOpen) return null;

  const handleProfileChange = (opt: DeviceTypeOption) => {
    setSelectedProfile(opt);
    setDeviceName(opt.suggestedName);
    setServerPort(opt.defaultPort);
  };

  // Comando SMS o instrucción de aprovisionamiento según protocolo
  const getProvisioningSms = () => {
    if (selectedProfile.protocol === 'GT06') {
      return `SERVER,1,${serverHost},${serverPort},0#`;
    } else if (selectedProfile.protocol === 'Queclink') {
      return `AT+GTSRI=gv55,4,,1,${serverHost},${serverPort},,0,0,0,0,0,,,FFFF$`;
    } else if (selectedProfile.protocol === 'Coban') {
      return `adminip123456 ${serverHost} ${serverPort}`;
    } else if (selectedProfile.protocol === 'iStartek') {
      return `1111,IP:${serverHost}:${serverPort}#`;
    } else if (selectedProfile.transport === 'HTTP') {
      return `POST https://${serverHost}:${serverPort}/api/v1/ingest/telemetry\nHeader: Authorization: Bearer <API_KEY>`;
    }
    return `CONNECT -> ${serverHost}:${serverPort} [${selectedProfile.transport}]`;
  };

  const handleProvision = async () => {
    if (!identifier.trim()) {
      setErrorMsg(`Por favor ingresa el ${selectedProfile.idLabel}`);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const caps = selectedProfile.category === 'gps'
        ? [3, 4] // GPS, Accident
        : selectedProfile.category === 'relay'
        ? [1, 2] // Switch, Actuator
        : [5];   // LevelTelemetry

      const res = await api.registerDevice({
        chipId: identifier.trim(),
        name: deviceName.trim() || selectedProfile.suggestedName,
        model: selectedProfile.model,
        manufacturer: selectedProfile.group,
        capabilities: caps
      });

      const newDev: Device = {
        id: res.id,
        tenantId: currentTenantId || 'default',
        name: deviceName.trim() || selectedProfile.suggestedName,
        chipId: identifier.trim(),
        model: selectedProfile.model,
        manufacturer: selectedProfile.group,
        macAddress: '00:00:00:00:00:00',
        operationalStatus: 'Online',
        adminStatus: 'Active',
        capabilities: selectedProfile.capabilities,
        lastCommunication: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      addDevice(newDev);
      selectDevice(newDev.id);
      setSuccessDevice(newDev);
      onDeviceProvisioned?.(newDev);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al aprovisionar el dispositivo');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)] text-white shadow-sm">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                Aprovisionar Dispositivo HTTP / TCP & GPS
              </h3>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Configuración del protocolo y enlace con el gateway de comunicaciones
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        {!successDevice ? (
          <div className="mt-4 space-y-4 text-xs">
            {errorMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Selector de Tipo de Dispositivo Idéntico a la Captura */}
            <div>
              <DeviceTypeSelect
                value={selectedProfile.id}
                onChange={handleProfileChange}
              />
            </div>

            {/* Identificación y Nombre */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)] block mb-1">
                  Nombre del Activo / Dispositivo
                </label>
                <TextInput
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="Ej: Camión Cisterna 04"
                />
              </div>

              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)] block mb-1">
                  {selectedProfile.idLabel} <span className="text-red-500 font-bold">*</span>
                </label>
                <TextInput
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Ej: 864501029384756"
                  className="iot-mono font-semibold"
                  autoFocus
                />
              </div>
            </div>

            {/* Información Técnica de Red y Protocolo */}
            <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[var(--iot-ink-primary)] uppercase tracking-wide">
                  Parámetros del Gateway Asignado
                </span>
                <Badge tone="accent">
                  {selectedProfile.transport} — {selectedProfile.protocol}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[11px] text-[var(--iot-ink-tertiary)]">Host del Gateway:</span>
                  <div className="iot-mono font-semibold text-[var(--iot-ink-primary)]">{serverHost}</div>
                </div>
                <div>
                  <span className="text-[11px] text-[var(--iot-ink-tertiary)]">Puerto TCP/HTTP:</span>
                  <div className="iot-mono font-semibold text-[var(--iot-primary)]">
                    Puerto {serverPort}
                  </div>
                </div>
              </div>

              {selectedProfile.framing && (
                <div className="text-[11px] text-[var(--iot-ink-secondary)] pt-1 border-t border-[var(--iot-surface-border)]">
                  <span className="font-medium text-[var(--iot-ink-primary)]">Formato de Trama: </span>
                  <code className="iot-mono text-[var(--iot-primary)]">{selectedProfile.framing}</code>
                </div>
              )}
            </div>

            {/* Comando SMS / Configuración para el Instalador */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-medium text-[var(--iot-ink-secondary)]">
                  Instrucción de Enlace para el Rastreador (Comando SMS / APN)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(getProvisioningSms());
                    setCopiedConfig(true);
                    setTimeout(() => setCopiedConfig(false), 2000);
                  }}
                  className="flex items-center gap-1 text-[11px] text-[var(--iot-primary)] hover:underline"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedConfig ? 'Copiado' : 'Copiar Comando'}</span>
                </button>
              </div>
              <div className="rounded-lg border border-[var(--iot-surface-border)] bg-[#0d1117] p-2.5 iot-mono text-[11px] text-[#58a6ff] overflow-x-auto select-all">
                {getProvisioningSms()}
              </div>
            </div>

            {/* Acciones */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--iot-surface-border)]">
              <Button variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                icon={loading ? Loader2 : Check}
                loading={loading}
                onClick={handleProvision}
              >
                Aprovisionar Equipo
              </Button>
            </div>
          </div>
        ) : (
          /* Pantalla de Éxito */
          <div className="mt-4 space-y-4 py-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--iot-success-soft)] text-[var(--iot-success)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                ¡Dispositivo Aprovisionado Exitosamente!
              </h4>
              <p className="text-xs text-[var(--iot-ink-secondary)] mt-1">
                El equipo <span className="font-semibold text-[var(--iot-ink-primary)]">{successDevice.name}</span> ({successDevice.model}) ha sido registrado en la red {selectedProfile.transport}.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-left space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Identificador:</span>
                <span className="iot-mono font-bold text-[var(--iot-ink-primary)]">{successDevice.chipId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Fabricante / Modelo:</span>
                <span>{successDevice.manufacturer} - {successDevice.model}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--iot-ink-secondary)]">Gateway Puerto:</span>
                <span className="iot-mono font-semibold text-[var(--iot-primary)]">Puerto {serverPort}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-center gap-2">
              <Button variant="primary" onClick={onClose}>
                Listo, Continuar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HttpTcpProvisioningModal;
