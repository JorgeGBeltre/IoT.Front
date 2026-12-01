import React, { useEffect, useState, useCallback } from 'react';
import {
  DownloadCloud,
  RefreshCw,
  RotateCcw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Clock,
  Copy,
  Check,
  Play
} from 'lucide-react';
import { apiClient } from '../shared/api/client';
import { signalRService, OtaProgressEvent } from '../services/signalr';
import { Badge, Button, Panel, StatusDot, LiveDot } from '../shared/ui';

export interface DeviceOtaPanelProps {
  deviceId: string;
  chipId: string;
  model: string;
  currentFirmwareVersion?: string | null;
  onVersionUpdated?: () => void;
}

interface OtaStatus {
  chipId: string;
  inProgress: boolean;
  targetVersion?: string | null;
  lastChunkSent: number;
  totalChunks: number;
  completed: boolean;
  errorMessage?: string | null;
  updatedAt: string;
  currentVersion?: string | null;
}

interface FirmwareVersion {
  id: string;
  version: string;
  model: string;
  filename: string;
  fileSizeBytes: number;
  sha256Hex: string;
  description?: string | null;
  notes?: string | null;
  uploadedAt: string;
  isActive: boolean;
}

// Formas CRUDAS que devuelve FirmwareController (JSON camelCase por defecto de ASP.NET Core).
// El panel conserva su propio modelo interno (OtaStatus / FirmwareVersion) y adapta aquí, en el
// borde de cada request, en vez de renombrar todos los render sites: la plataforma se adapta al
// contrato real del backend endurecido (MEDIUM-16), no al revés.
interface DeviceOtaStatusResponse {
  deviceId: string;
  chipId: string;
  deviceName: string;
  currentFirmwareVersion?: string | null;
  otaInProgress: boolean;
  otaTargetVersion?: string | null;
  otaLastChunkSent: number;
  otaTotalChunks: number;
  percentage: number;
  otaCompleted: boolean;
  otaErrorMessage?: string | null;
  otaUpdatedAt?: string | null;
}

interface FirmwareVersionRecordResponse {
  id: string;
  tenantId: string;
  firmwareVersion: string;
  src: string;
  targetModel?: string | null;
  featureDescription?: string | null;
  fileSizeBytes: number;
  sha256: string;
  totalChunks: number;
  chunkSizeBytes: number;
  isActive: boolean;
  updatedFromIp?: string | null;
  createdAt: string;
}

export const DeviceOtaPanel: React.FC<DeviceOtaPanelProps> = ({
  deviceId,
  chipId,
  model,
  currentFirmwareVersion,
  onVersionUpdated
}) => {
  const [status, setStatus] = useState<OtaStatus | null>(null);
  const [availableVersions, setAvailableVersions] = useState<FirmwareVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Modal / Form states
  const [showTriggerModal, setShowTriggerModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [chunkSizeBytes, setChunkSizeBytes] = useState<number>(2048);
  const [chunkDelayMs, setChunkDelayMs] = useState<number>(80);

  // Upload form state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadVersion, setUploadVersion] = useState<string>('');
  const [uploadModel, setUploadModel] = useState<string>(model || 'ESP32');
  const [uploadDescription, setUploadDescription] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      // Backend: GET devices/{deviceId:guid}/status → DeviceOtaStatusDto. Se adapta al modelo
      // interno OtaStatus (nombres sin el prefijo "ota" que usa el render y el handler SignalR).
      const res = await apiClient.get<DeviceOtaStatusResponse>(`/firmware/devices/${deviceId}/status`);
      const d = res.data;
      setStatus({
        chipId: d.chipId,
        inProgress: d.otaInProgress,
        targetVersion: d.otaTargetVersion,
        lastChunkSent: d.otaLastChunkSent,
        totalChunks: d.otaTotalChunks,
        completed: d.otaCompleted,
        errorMessage: d.otaErrorMessage,
        updatedAt: d.otaUpdatedAt ?? '',
        currentVersion: d.currentFirmwareVersion
      });
    } catch {
      // El endpoint puede fallar si el dispositivo aún no tiene historial OTA; no es error de UI.
    }
  }, [deviceId]);

  const fetchVersions = useCallback(async () => {
    try {
      // Backend: GET records?targetModel=... → FirmwareVersionRecordDto[]. Sólo se envía el filtro
      // de modelo cuando hay uno (evita mandar targetModel= vacío). Se adapta cada registro al
      // modelo interno FirmwareVersion que consume la tabla.
      const query = model ? `?targetModel=${encodeURIComponent(model)}` : '';
      const res = await apiClient.get<FirmwareVersionRecordResponse[]>(`/firmware/records${query}`);
      const mapped: FirmwareVersion[] = (res.data || []).map((d) => ({
        id: d.id,
        version: d.firmwareVersion,
        model: d.targetModel ?? '',
        filename: d.src?.split(/[\\/]/).pop() ?? d.src ?? '',
        fileSizeBytes: d.fileSizeBytes,
        sha256Hex: d.sha256,
        description: d.featureDescription ?? null,
        notes: null,
        uploadedAt: d.createdAt,
        isActive: d.isActive
      }));
      setAvailableVersions(mapped);
      if (mapped.length > 0 && !selectedVersion) {
        setSelectedVersion(mapped[0].version);
      }
    } catch {
      // Ignorar fallo de listado
    }
  }, [model, selectedVersion]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchStatus(), fetchVersions()]);
    setLoading(false);
  }, [fetchStatus, fetchVersions]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Suscripción a eventos SignalR en tiempo real para progreso de OTA
  useEffect(() => {
    const unsubscribe = signalRService.onOtaProgressUpdated((event: OtaProgressEvent) => {
      if (event.chipId.toLowerCase() === chipId.toLowerCase()) {
        setStatus((prev) => ({
          chipId: event.chipId,
          inProgress: !event.completed && !event.errorMessage,
          targetVersion: prev?.targetVersion || null,
          lastChunkSent: event.lastChunkSent,
          totalChunks: event.totalChunks,
          completed: event.completed,
          errorMessage: event.errorMessage,
          updatedAt: new Date().toISOString(),
          currentVersion: event.completed ? (prev?.targetVersion || prev?.currentVersion) : prev?.currentVersion
        }));

        if (event.completed) {
          setSuccessNotice(`¡Actualización OTA completada con éxito para ${chipId}!`);
          if (onVersionUpdated) onVersionUpdated();
        } else if (event.errorMessage) {
          setErrorNotice(`Fallo en OTA: ${event.errorMessage}`);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [chipId, onVersionUpdated]);

  // Si está en progreso, polling ligero de respaldo cada 3 segundos
  useEffect(() => {
    if (!status?.inProgress) return;
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, [status?.inProgress, fetchStatus]);

  const handleTriggerOta = async (versionToDeploy?: string) => {
    const ver = versionToDeploy || selectedVersion;
    if (!ver) {
      setErrorNotice('Seleccione una versión de firmware para iniciar la actualización.');
      return;
    }

    setTriggering(true);
    setErrorNotice(null);
    setSuccessNotice(null);

    try {
      // Backend: POST devices/{deviceId:guid}/start-ota con { firmwareVersion }. El troceado
      // (chunkSize/totalChunks) es propiedad del binario fijada al subirlo, no del arranque, así
      // que start-ota sólo recibe la versión y responde { message }.
      const res = await apiClient.post(`/firmware/devices/${deviceId}/start-ota`, {
        firmwareVersion: ver,
        chunkSizeBytes,
        chunkDelayMs
      });
      setShowTriggerModal(false);
      setSuccessNotice(res.data?.message ?? `Actualización OTA iniciada para v${ver}.`);
      await fetchStatus();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        || (err as Error).message
        || 'Error al iniciar OTA';
      setErrorNotice(msg);
    } finally {
      setTriggering(false);
    }
  };

  const handleRollback = async () => {
    if (!window.confirm(`¿Revertir firmware del dispositivo ${chipId} a la versión anterior o estado seguro?`)) {
      return;
    }

    setRollingBack(true);
    setErrorNotice(null);
    setSuccessNotice(null);

    try {
      // El rollback vive en el backend como POST devices/{deviceId:guid}/rollback (ruta
      // endurecida en MEDIUM-16). El panel ya recibe el deviceId (GUID) desde DeviceDetailPage,
      // así que se resuelve aquí en vez de mandar el chipId. Sin cuerpo = rollback a la versión
      // anterior; el backend responde { message }.
      const res = await apiClient.post(`/firmware/devices/${deviceId}/rollback`);
      setSuccessNotice(res.data?.message ?? 'Rollback de firmware iniciado.');
      await fetchStatus();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        || (err as Error).message
        || 'Error al solicitar rollback';
      setErrorNotice(msg);
    } finally {
      setRollingBack(false);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !uploadVersion) {
      setErrorNotice('Debe seleccionar un archivo .bin y especificar la versión.');
      return;
    }

    setUploading(true);
    setErrorNotice(null);
    setSuccessNotice(null);

    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      // Nombres de campo EXACTOS que lee FirmwareController.UploadFirmware desde el form
      // (firmwareVersion/targetModel/featureDescription), no version/model/description.
      formData.append('firmwareVersion', uploadVersion);
      formData.append('targetModel', uploadModel);
      if (uploadDescription) formData.append('featureDescription', uploadDescription);

      await apiClient.post('/firmware/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setSuccessNotice(`Firmware v${uploadVersion} subido exitosamente`);
      setShowUploadModal(false);
      setUploadFile(null);
      setUploadVersion('');
      setUploadDescription('');
      await fetchVersions();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        || (err as Error).message
        || 'Error al subir imagen de firmware';
      setErrorNotice(msg);
    } finally {
      setUploading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const progressPercent = status?.totalChunks && status.totalChunks > 0
    ? Math.min(100, Math.round((status.lastChunkSent / status.totalChunks) * 100))
    : 0;

  return (
    <Panel
      title="Actualización de Firmware (OTA)"
      subtitle="Distribución segura y verificada de nuevas versiones de firmware a tus equipos"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" icon={RefreshCw} loading={loading} onClick={refreshAll}>
            Refrescar
          </Button>
          <Button variant="secondary" size="sm" icon={Upload} onClick={() => setShowUploadModal(true)}>
            Subir .bin
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={DownloadCloud}
            onClick={() => setShowTriggerModal(true)}
            disabled={status?.inProgress}
          >
            Iniciar OTA
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Notificaciones */}
        {errorNotice && (
          <div className="flex items-center justify-between rounded-md border border-[var(--iot-danger)]/30 bg-[var(--iot-danger)]/10 px-3.5 py-2.5 text-xs text-[var(--iot-danger)]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              <span>{errorNotice}</span>
            </div>
            <button className="text-xs font-semibold hover:underline" onClick={() => setErrorNotice(null)}>
              Cerrar
            </button>
          </div>
        )}

        {successNotice && (
          <div className="flex items-center justify-between rounded-md border border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 px-3.5 py-2.5 text-xs text-[var(--iot-success)]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
              <span>{successNotice}</span>
            </div>
            <button className="text-xs font-semibold hover:underline" onClick={() => setSuccessNotice(null)}>
              Cerrar
            </button>
          </div>
        )}

        {/* Resumen de estado OTA */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
            <span className="block text-[11px] text-[var(--iot-ink-secondary)]">Firmware Actual</span>
            <span className="iot-mono iot-tabnum text-sm font-semibold text-[var(--iot-ink-primary)]">
              {currentFirmwareVersion || status?.currentVersion || 'Desconocido'}
            </span>
          </div>

          <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
            <span className="block text-[11px] text-[var(--iot-ink-secondary)]">Versión Objetivo OTA</span>
            <span className="iot-mono iot-tabnum text-sm font-semibold text-[var(--iot-accent-400)]">
              {status?.targetVersion || '—'}
            </span>
          </div>

          <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
            <span className="block text-[11px] text-[var(--iot-ink-secondary)]">Estado del Proceso</span>
            <div className="mt-0.5 flex items-center gap-1.5">
              {status?.inProgress ? (
                <StatusDot tone="degraded" label="Transmitiendo..." />
              ) : status?.completed ? (
                <StatusDot tone="online" label="Completado" />
              ) : status?.errorMessage ? (
                <StatusDot tone="error" label="Fallo" />
              ) : (
                <span className="text-xs text-[var(--iot-ink-tertiary)]">Inactivo</span>
              )}
            </div>
          </div>

          <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
            <span className="block text-[11px] text-[var(--iot-ink-secondary)]">Última Actividad</span>
            <span className="iot-tabnum inline-flex items-center gap-1 text-xs text-[var(--iot-ink-primary)]">
              <Clock className="h-3 w-3 text-[var(--iot-ink-tertiary)]" />
              {status?.updatedAt ? new Date(status.updatedAt).toLocaleTimeString() : '—'}
            </span>
          </div>
        </div>

        {/* Barra de progreso de transmisión */}
        {status?.inProgress && (
          <div className="rounded-md border border-[color:var(--iot-warning)]/30 bg-[color:var(--iot-warning)]/5 p-4">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <LiveDot />
                <span className="font-medium text-[var(--iot-ink-primary)]">
                  Transmitiendo imagen OTA a {chipId}
                </span>
              </div>
              <span className="iot-mono iot-tabnum font-semibold text-[var(--iot-warning)]">{progressPercent}%</span>
            </div>

            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--iot-surface-3)]">
              <div
                className="h-full bg-gradient-to-r from-[var(--iot-warning)] to-[var(--iot-success)] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--iot-ink-secondary)]">
              <span className="iot-tabnum">
                Bloque {status.lastChunkSent} de {status.totalChunks}
              </span>
              <span>Entrega segura</span>
            </div>
          </div>
        )}

        {/* Acciones de recuperación si hubo error o necesidad de rollback */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/50 px-3.5 py-2.5 text-xs">
          <span className="text-[var(--iot-ink-secondary)]">
            Acciones de contingencia y control de despliegue:
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              loading={rollingBack}
              onClick={handleRollback}
            >
              Solicitar Rollback
            </Button>
          </div>
        </div>

        {/* Repositorio de versiones disponibles para este modelo */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--iot-ink-primary)]">
            <Layers className="h-3.5 w-3.5 text-[var(--iot-accent-400)]" />
            Imágenes de Firmware Registradas ({availableVersions.length})
          </h4>

          {availableVersions.length === 0 ? (
            <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/30 p-6 text-center text-xs text-[var(--iot-ink-tertiary)]">
              No hay imágenes de firmware cargadas para el modelo <span className="font-semibold">{model || 'general'}</span>.
              Haz clic en <strong>Subir .bin</strong> para registrar la primera compilación.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-[var(--iot-surface-border)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[var(--iot-surface-2)] text-[11px] text-[var(--iot-ink-secondary)]">
                  <tr>
                    <th className="px-3.5 py-2 font-medium">Versión</th>
                    <th className="px-3.5 py-2 font-medium">Modelo</th>
                    <th className="px-3.5 py-2 font-medium">Archivo</th>
                    <th className="px-3.5 py-2 font-medium">Tamaño</th>
                    <th className="px-3.5 py-2 font-medium">Integridad</th>
                    <th className="px-3.5 py-2 font-medium">Fecha</th>
                    <th className="px-3.5 py-2 text-right font-medium">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--iot-surface-border)]">
                  {availableVersions.map((v) => (
                    <tr key={v.id} className="hover:bg-[var(--iot-surface-2)]/50">
                      <td className="px-3.5 py-2">
                        <span className="iot-mono iot-tabnum font-medium text-[var(--iot-ink-primary)]">
                          v{v.version}
                        </span>
                        {v.version === currentFirmwareVersion && (
                          <Badge tone="success" className="ml-1.5 text-[10px]">
                            Instalada
                          </Badge>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-[var(--iot-ink-secondary)]">{v.model}</td>
                      <td className="iot-mono px-3.5 py-2 text-[11px] text-[var(--iot-ink-secondary)]">
                        {v.filename}
                      </td>
                      <td className="iot-mono iot-tabnum px-3.5 py-2 text-[11px] text-[var(--iot-ink-secondary)]">
                        {(v.fileSizeBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="px-3.5 py-2">
                        <button
                          type="button"
                          className="iot-mono inline-flex items-center gap-1 rounded bg-[var(--iot-surface-3)] px-1.5 py-0.5 text-[10px] text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]"
                          onClick={() => copyToClipboard(v.sha256Hex)}
                          title="Copiar huella de integridad completa"
                        >
                          {copiedHash === v.sha256Hex ? (
                            <Check className="h-3 w-3 text-[var(--iot-success)]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{v.sha256Hex ? `${v.sha256Hex.slice(0, 10)}...` : '—'}</span>
                        </button>
                      </td>
                      <td className="iot-tabnum px-3.5 py-2 text-[var(--iot-ink-secondary)]">
                        {new Date(v.uploadedAt).toLocaleDateString()}
                      </td>
                      <td className="px-3.5 py-2 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Play}
                          disabled={status?.inProgress || v.version === currentFirmwareVersion}
                          onClick={() => handleTriggerOta(v.version)}
                        >
                          Flashear
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal para Iniciar OTA */}
      {showTriggerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-5 shadow-xl">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--iot-ink-primary)]">
              <DownloadCloud className="h-4 w-4 text-[var(--iot-accent-400)]" />
              Lanzar Actualización OTA
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
              Dispositivo destino: <strong className="iot-mono text-[var(--iot-ink-primary)]">{chipId}</strong>
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                  Versión de Firmware Objetivo
                </label>
                <select
                  className="w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--iot-accent-400)]"
                  value={selectedVersion}
                  onChange={(e) => setSelectedVersion(e.target.value)}
                >
                  {availableVersions.map((v) => (
                    <option key={v.id} value={v.version}>
                      v{v.version} — {v.filename} ({(v.fileSizeBytes / 1024).toFixed(0)} KB)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                    Tamaño de Bloque (Bytes)
                  </label>
                  <input
                    type="number"
                    className="iot-mono w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)]"
                    value={chunkSizeBytes}
                    onChange={(e) => setChunkSizeBytes(Number(e.target.value))}
                    step={256}
                    min={512}
                    max={4096}
                  />
                  <span className="mt-0.5 block text-[10px] text-[var(--iot-ink-tertiary)]">
                    Valor recomendado: 2048 B
                  </span>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                    Delay entre Bloques (ms)
                  </label>
                  <input
                    type="number"
                    className="iot-mono w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)]"
                    value={chunkDelayMs}
                    onChange={(e) => setChunkDelayMs(Number(e.target.value))}
                    step={10}
                    min={20}
                    max={1000}
                  />
                  <span className="mt-0.5 block text-[10px] text-[var(--iot-ink-tertiary)]">
                    Recomendado: 80 ms
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setShowTriggerModal(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Play}
                loading={triggering}
                onClick={() => handleTriggerOta()}
              >
                Iniciar Transmisión
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Subir Archivo .bin */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleUpload}
            className="w-full max-w-md rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-5 shadow-xl"
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--iot-ink-primary)]">
              <Upload className="h-4 w-4 text-[var(--iot-accent-400)]" />
              Subir Imagen de Firmware (.bin)
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
              Se verificará automáticamente la integridad del archivo de firmware.
            </p>

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                  Archivo Binario (.bin)
                </label>
                <input
                  type="file"
                  accept=".bin"
                  required
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-2 text-xs text-[var(--iot-ink-primary)] file:mr-2 file:rounded file:border-0 file:bg-[var(--iot-accent-500)] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                    Versión SemVer
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ej. 3.0.0"
                    value={uploadVersion}
                    onChange={(e) => setUploadVersion(e.target.value)}
                    className="w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)]"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                    Modelo de Hardware
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadModel}
                    onChange={(e) => setUploadModel(e.target.value)}
                    className="w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                  Descripción o Notas de Versión
                </label>
                <textarea
                  rows={2}
                  placeholder="Correcciones de telemetría y soporte OTA v5..."
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  className="w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 py-2 text-[var(--iot-ink-primary)]"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" type="button" onClick={() => setShowUploadModal(false)}>
                Cancelar
              </Button>
              <Button variant="primary" size="sm" icon={Upload} loading={uploading} type="submit">
                Subir y Registrar
              </Button>
            </div>
          </form>
        </div>
      )}
    </Panel>
  );
};
