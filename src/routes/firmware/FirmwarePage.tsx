import React, { useState, useEffect } from 'react';
import {
  HardDriveDownload,
  Upload,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Plus
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  DataTable,
  Column,
  EmptyState,
  TextInput,
  SelectInput,
  cn
} from '../../shared/ui';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { apiClient } from '../../shared/api/client';

export interface FirmwareItem {
  id: string;
  name: string;
  version: string;
  model: string;
  sha256: string;
  size: string;
  releasedAt: string;
  compatibleChips: string[];
}

export interface OtaCampaign {
  id: string;
  name: string;
  targetFirmwareVersion: string;
  targetModel: string;
  status: 'In_Progress' | 'Completed' | 'Paused' | 'Failed';
  stage: 'Canary (10%)' | 'Rollout (50%)' | 'Full (100%)';
  totalDevices: number;
  updatedDevices: number;
  failedDevices: number;
  startedAt: string;
}

export const FirmwarePage: React.FC = () => {
  const { devices } = useDeviceStore();

  const [activeTab, setActiveTab] = useState<'binaries' | 'campaigns'>('binaries');
  const [binaries, setBinaries] = useState<FirmwareItem[]>([]);
  const [campaigns, setCampaigns] = useState<OtaCampaign[]>([]);
  const [loadingBinaries, setLoadingBinaries] = useState(true);
  const [binariesError, setBinariesError] = useState<string | null>(null);

  const fmtBytes = (n: number) =>
    n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

  // Inventario real de firmware desde el backend (GET /firmware/records). Las campañas OTA
  // aún no tienen endpoint de listado, así que esa pestaña queda en estado vacío.
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingBinaries(true);
        setBinariesError(null);
        const { data } = await apiClient.get<any[]>('/firmware/records');
        if (!mounted) return;
        setBinaries(
          (data || []).map((r) => ({
            id: r.id,
            name: r.featureDescription || `Firmware ${r.firmwareVersion}`,
            version: r.firmwareVersion,
            model: r.targetModel || 'Universal',
            sha256: r.sha256,
            size: fmtBytes(r.fileSizeBytes ?? 0),
            releasedAt: r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—',
            compatibleChips: r.targetModel ? [r.targetModel] : []
          }))
        );
      } catch (err: any) {
        if (mounted) setBinariesError(err?.response?.data?.error || 'No se pudieron cargar los firmwares.');
      } finally {
        if (mounted) setLoadingBinaries(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Upload modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [fwName, setFwName] = useState('');
  const [fwVersion, setFwVersion] = useState('');
  const [fwModel, setFwModel] = useState('ESP32_RELAY_WIFI');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(false);

  // New Campaign modal state
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [campName, setCampName] = useState('');
  const [campFwVersion, setCampFwVersion] = useState('v2.1.0');

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!fwName.trim() || !fwVersion.trim()) {
      setUploadError('Complete el nombre descriptivo y la versión del firmware.');
      return;
    }
    if (!selectedFile) {
      setUploadError('Seleccione un archivo binario (.bin, .hex o .dfu) para cargar.');
      return;
    }
    if (selectedFile.size > 32 * 1024 * 1024) {
      setUploadError('El archivo supera el límite máximo permitido de 32 MB.');
      return;
    }

    const normalizedVersion = fwVersion.trim().startsWith('v') ? fwVersion.trim() : `v${fwVersion.trim()}`;
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('firmwareVersion', normalizedVersion);
    formData.append('targetModel', fwModel);
    formData.append('featureDescription', fwName.trim());

    try {
      setUploadProgress(true);
      const { data: record } = await apiClient.post<any>('/firmware/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const uploaded = record?.firmware ?? record;
      const newFw: FirmwareItem = {
        id: uploaded?.id || `fw-${Date.now()}`,
        name: uploaded?.featureDescription || fwName.trim(),
        version: uploaded?.firmwareVersion || normalizedVersion,
        model: uploaded?.targetModel || fwModel,
        sha256: uploaded?.sha256 || '',
        size: fmtBytes(uploaded?.fileSizeBytes ?? selectedFile.size),
        releasedAt: uploaded?.createdAt
          ? new Date(uploaded.createdAt).toLocaleDateString()
          : new Date().toLocaleDateString(),
        compatibleChips: [uploaded?.targetModel || fwModel]
      };
      setBinaries((prev) => [newFw, ...prev]);
      setShowUploadModal(false);
      setFwName('');
      setFwVersion('');
      setSelectedFile(null);
    } catch (err: any) {
      setUploadError(
        err?.response?.data?.error ||
          err?.response?.data?.detail ||
          err?.message ||
          'Error al cargar y verificar el binario en el servidor.'
      );
    } finally {
      setUploadProgress(false);
    }
  };

  const handleCreateCampaign = () => {
    if (!campName.trim()) return;
    const selectedBin = binaries.find((b) => b.version === campFwVersion);
    const targetModel = selectedBin?.model || 'ESP32_RELAY_WIFI';
    const matchingDevices = devices.filter((d) => !targetModel || targetModel === 'Universal' || d.model === targetModel).length;
    const newCamp: OtaCampaign = {
      id: `cmp_${Date.now()}`,
      name: campName.trim(),
      targetFirmwareVersion: campFwVersion,
      targetModel,
      status: 'Paused',
      stage: 'Canary (10%)',
      totalDevices: Math.max(1, matchingDevices),
      updatedDevices: 0,
      failedDevices: 0,
      startedAt: 'Borrador local (vista previa)'
    };
    setCampaigns([newCamp, ...campaigns]);
    setShowCampaignModal(false);
    setCampName('');
  };

  const binaryColumns: Column<FirmwareItem>[] = [
    {
      key: 'name',
      header: 'Firmware & Modelo Compatible',
      render: (f) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{f.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{f.model}</span>
        </div>
      )
    },
    {
      key: 'version',
      header: 'Versión',
      render: (f) => (
        <Badge tone="accent">
          {f.version}
        </Badge>
      )
    },
    {
      key: 'hash',
      header: 'Firma de Integridad',
      render: (f) => (
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--iot-success)]" />
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]" title={f.sha256}>
            {f.sha256.slice(0, 16)}...
          </span>
        </div>
      )
    },
    {
      key: 'size',
      header: 'Tamaño',
      render: (f) => <span className="iot-tabnum text-xs text-[var(--iot-text-secondary)]">{f.size}</span>
    },
    {
      key: 'date',
      header: 'Fecha de Lanzamiento',
      render: (f) => <span className="iot-tabnum text-xs text-[var(--iot-text-secondary)]">{f.releasedAt}</span>
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Actualizaciones de equipos"
        subtitle="Gestión de versiones de software, verificación automática de integridad y despliegues progresivos seguros."
        icon={HardDriveDownload}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] p-1 text-xs">
              <button
                onClick={() => setActiveTab('binaries')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'binaries'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Binarios ({binaries.length})
              </button>
              <button
                onClick={() => setActiveTab('campaigns')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'campaigns'
                    ? 'bg-[var(--iot-surface)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
              >
                Campañas OTA ({campaigns.length})
              </button>
            </div>
            <Button
              variant="primary"
              icon={Upload}
              onClick={() => setShowUploadModal(true)}
            >
              Subir Binario
            </Button>
          </div>
        }
      />

      {/* Security notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[color:var(--iot-info)]/20 bg-[color:var(--iot-info)]/10 p-3.5 text-xs text-[var(--iot-info)]">
        <ShieldCheck className="h-4 w-4 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Protección de actualización:</span> Toda imagen enviada al equipo verifica automáticamente su firma de integridad antes de instalarse. El dispositivo descarta cualquier archivo incompleto o alterado.
        </div>
      </div>

      {activeTab === 'binaries' ? (
        <Panel title="Binarios de Firmware Registrados" subtitle="Imágenes oficiales para actualización OTA">
          <DataTable
            columns={binaryColumns}
            rows={binaries}
            rowKey={(f) => f.id}
            empty={
              loadingBinaries ? (
                <EmptyState icon={RefreshCw} title="Cargando firmwares…" />
              ) : binariesError ? (
                <EmptyState icon={AlertTriangle} title="Error al cargar firmwares" description={binariesError} />
              ) : (
                <EmptyState
                  icon={HardDriveDownload}
                  title="Sin firmwares registrados"
                  description="Sube archivos de firmware .bin validados para habilitar actualizaciones remotas OTA."
                />
              )
            }
          />
        </Panel>
      ) : (
        /* Campaigns Tab */
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <Badge tone="warning">Vista previa UI</Badge>
              <span className="text-xs text-[var(--iot-text-secondary)]">
                Borradores locales de despliegue canario (para enviar OTA real a un equipo usa el panel OTA en el detalle del dispositivo).
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon={Plus}
              onClick={() => setShowCampaignModal(true)}
            >
              Simular Campaña OTA
            </Button>
          </div>

          {campaigns.length === 0 ? (
            <Panel>
              <EmptyState
                icon={HardDriveDownload}
                title="Sin campañas OTA activas"
                description="Las campañas de actualización que lances aparecerán aquí con seguimiento canario de progreso."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Plus}
                    onClick={() => setShowCampaignModal(true)}
                  >
                    Crear primera campaña
                  </Button>
                }
              />
            </Panel>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {campaigns.map((camp) => {
                const progressPct = Math.round((camp.updatedDevices / camp.totalDevices) * 100);
                return (
                  <div
                    key={camp.id}
                    className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-sm font-semibold text-[var(--iot-text-primary)]">
                          {camp.name}
                        </h4>
                        <span className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--iot-text-secondary)]">
                          <span className="iot-mono">Versión <strong className="iot-tabnum text-[var(--iot-primary)]">{camp.targetFirmwareVersion}</strong></span>
                          <span className="h-3 w-px bg-[var(--iot-surface-border)]" aria-hidden="true" />
                          <span className="iot-mono">{camp.targetModel}</span>
                        </span>
                      </div>
                      <Badge tone={camp.status === 'Completed' ? 'success' : 'accent'}>
                        {camp.status === 'Completed' ? 'Completado' : 'En Despliegue'}
                      </Badge>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex justify-between text-xs text-[var(--iot-text-secondary)]">
                        <span>Etapa: <strong className="text-[var(--iot-text-primary)]">{camp.stage}</strong></span>
                        <span className="iot-mono iot-tabnum font-bold text-[var(--iot-primary)]">
                          {camp.updatedDevices} / {camp.totalDevices} ({progressPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[var(--iot-surface-secondary)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--iot-primary)] transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--iot-text-secondary)] border-t border-[var(--iot-border)] pt-2.5">
                      <span>Iniciado: {camp.startedAt}</span>
                      {camp.failedDevices > 0 ? (
                        <span className="text-[var(--iot-danger)] font-medium">
                          {camp.failedDevices} nodo(s) fallaron (Rollback preventivo)
                        </span>
                      ) : (
                        <span className="text-[var(--iot-success)] font-medium">0 fallos registrados</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Subir Binario de Firmware
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Carga un archivo compilado (.bin) con firma criptográfica.
            </p>

            <form onSubmit={handleUploadSubmit} className="my-4 space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nombre Descriptivo</span>
                <TextInput
                  placeholder="Ej: ESP32 Relay Switch Pro..."
                  value={fwName}
                  onChange={(e) => setFwName(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Versión Semántica</span>
                <TextInput
                  placeholder="v2.2.0"
                  value={fwVersion}
                  onChange={(e) => setFwVersion(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Modelo Receptor</span>
                <SelectInput value={fwModel} onChange={(e) => setFwModel(e.target.value)}>
                  <option value="ESP32_RELAY_WIFI">ESP32_RELAY_WIFI (Conmutador Relé)</option>
                  <option value="ESP32_GLP_PRESSURE">ESP32_GLP_PRESSURE (Telemetría de Gas)</option>
                  <option value="SEEWORLD_R12LF">SEEWORLD_R12LF (GPS Vehicular)</option>
                </SelectInput>
              </label>

              <label className="flex flex-col gap-1 cursor-pointer rounded-xl border-2 border-dashed border-[var(--iot-border)] p-4 text-center hover:border-[var(--iot-primary)] transition-colors">
                <Upload className="mx-auto h-6 w-6 text-[var(--iot-primary)]" />
                <span className="block mt-1 text-xs font-medium text-[var(--iot-text-primary)]">
                  {selectedFile ? selectedFile.name : 'Seleccionar archivo .bin, .hex o .dfu'}
                </span>
                <span className="flex items-center justify-center gap-1.5 text-[10px] text-[var(--iot-text-secondary)]">
                  {selectedFile ? (
                    <>
                      <span className="iot-tabnum">{fmtBytes(selectedFile.size)}</span>
                      <span className="h-2.5 w-px bg-[var(--iot-surface-border)]" aria-hidden="true" />
                      <span>SHA-256 calculado por el servidor al subir</span>
                    </>
                  ) : (
                    <span>Máximo 32 MB · Firma verificada en backend</span>
                  )}
                </span>
                <input
                  type="file"
                  accept=".bin,.hex,.dfu,application/octet-stream"
                  className="sr-only"
                  onChange={(e) => {
                    setSelectedFile(e.target.files?.[0] ?? null);
                    setUploadError(null);
                  }}
                />
              </label>

              {uploadError && (
                <div className="rounded-lg bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
                  {uploadError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setShowUploadModal(false);
                    setUploadError(null);
                  }}
                >
                  Cancelar
                </Button>
                <Button variant="primary" type="submit" loading={uploadProgress} disabled={!selectedFile}>
                  Validar y Almacenar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Campaign Modal */}
      {showCampaignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
              Lanzar Nueva Campaña OTA
            </h3>
            <p className="mt-1 text-xs text-[var(--iot-text-secondary)]">
              Programa un despliegue canario progresivo para minimizar riesgos de inoperabilidad.
            </p>

            <div className="my-4 space-y-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Nombre de la Campaña</span>
                <TextInput
                  placeholder="Ej: Rollout Q4 2026 Sensores de Presión..."
                  value={campName}
                  onChange={(e) => setCampName(e.target.value)}
                  required
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-medium text-[var(--iot-text-secondary)]">Firmware Destino</span>
                <SelectInput
                  value={campFwVersion}
                  onChange={(e) => setCampFwVersion(e.target.value)}
                >
                  {binaries.map((b) => (
                    <option key={b.id} value={b.version}>
                      {b.name} ({b.version})
                    </option>
                  ))}
                </SelectInput>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowCampaignModal(false)}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={handleCreateCampaign} disabled={!campName.trim()}>
                Iniciar Despliegue
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
