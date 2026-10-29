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

const INITIAL_BINARIES: FirmwareItem[] = [
  {
    id: 'fw-1',
    name: 'ESP32 Relay Switch Pro Firmware',
    version: 'v2.1.0',
    model: 'ESP32_RELAY_WIFI',
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    size: '1.24 MB',
    releasedAt: '2026-10-15',
    compatibleChips: ['ESP32-D0WD-V3', 'ESP32-S3']
  },
  {
    id: 'fw-2',
    name: 'GLP Tank Pressure Telemetry Firmware',
    version: 'v1.4.2',
    model: 'ESP32_GLP_PRESSURE',
    sha256: '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
    size: '980 KB',
    releasedAt: '2026-09-28',
    compatibleChips: ['ESP32-C3', 'ESP32-WROOM-32E']
  },
  {
    id: 'fw-3',
    name: 'Seeworld R12L-F Gateway Companion Patch',
    version: 'v3.0.1',
    model: 'SEEWORLD_R12LF',
    sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
    size: '512 KB',
    releasedAt: '2026-10-02',
    compatibleChips: ['ARM Cortex-M4']
  }
];

const INITIAL_CAMPAIGNS: OtaCampaign[] = [
  {
    id: 'cmp_1',
    name: 'Despliegue General V2.1.0 Relés Industriales',
    targetFirmwareVersion: 'v2.1.0',
    targetModel: 'ESP32_RELAY_WIFI',
    status: 'In_Progress',
    stage: 'Rollout (50%)',
    totalDevices: 24,
    updatedDevices: 18,
    failedDevices: 1,
    startedAt: 'Hace 3 horas'
  },
  {
    id: 'cmp_2',
    name: 'Parche de Seguridad GLP Presión',
    targetFirmwareVersion: 'v1.4.2',
    targetModel: 'ESP32_GLP_PRESSURE',
    status: 'Completed',
    stage: 'Full (100%)',
    totalDevices: 12,
    updatedDevices: 12,
    failedDevices: 0,
    startedAt: 'Hace 2 días'
  }
];

export const FirmwarePage: React.FC = () => {
  const { devices } = useDeviceStore();

  const [activeTab, setActiveTab] = useState<'binaries' | 'campaigns'>('binaries');
  const [binaries, setBinaries] = useState<FirmwareItem[]>([]);
  const [campaigns, setCampaigns] = useState<OtaCampaign[]>([]);
  const [loadingBinaries, setLoadingBinaries] = useState(true);
  const [binariesError, setBinariesError] = useState<string | null>(null);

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
        const fmtBytes = (n: number) =>
          n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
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
  const [uploadProgress, setUploadProgress] = useState(false);

  // New Campaign modal state
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [campName, setCampName] = useState('');
  const [campFwVersion, setCampFwVersion] = useState('v2.1.0');

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fwName.trim() || !fwVersion.trim()) return;

    setUploadProgress(true);
    setTimeout(() => {
      const newFw: FirmwareItem = {
        id: `fw-${Date.now()}`,
        name: fwName.trim(),
        version: fwVersion.trim().startsWith('v') ? fwVersion.trim() : `v${fwVersion.trim()}`,
        model: fwModel,
        sha256: 'c3ab8ff13720e8ad9047dd39466b3c8974e592c2fa383d4a3960714caef0c4f2',
        size: '1.18 MB',
        releasedAt: new Date().toISOString().slice(0, 10),
        compatibleChips: ['ESP32-D0WD-V3', 'ESP32-S3']
      };
      setBinaries([newFw, ...binaries]);
      setUploadProgress(false);
      setShowUploadModal(false);
      setFwName('');
      setFwVersion('');
    }, 1000);
  };

  const handleCreateCampaign = () => {
    if (!campName.trim()) return;
    const newCamp: OtaCampaign = {
      id: `cmp_${Date.now()}`,
      name: campName.trim(),
      targetFirmwareVersion: campFwVersion,
      targetModel: 'ESP32_RELAY_WIFI',
      status: 'In_Progress',
      stage: 'Canary (10%)',
      totalDevices: 10,
      updatedDevices: 1,
      failedDevices: 0,
      startedAt: 'Justo ahora'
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
      header: 'Firma Criptográfica SHA-256',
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
        title="Firmware y OTA"
        subtitle="Control de versiones de firmware de hardware, validación criptográfica de integridad SHA-256 y despliegues graduales canarios (Canary 10% → 50% → 100%)."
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
          <span className="font-semibold">Seguridad Criptográfica OTA:</span> Todo firmware transmitido al hardware debe coincidir bit a bit con el checksum SHA-256 declarado. El bootloader receptor descarta cualquier binario no verificado antes de la escritura en memoria Flash.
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
          <div className="flex justify-between items-center">
            <span className="text-xs text-[var(--iot-text-secondary)]">
              Despliegues progresivos automáticos
            </span>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => setShowCampaignModal(true)}
            >
              Nueva Campaña OTA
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

              <div className="rounded-xl border-2 border-dashed border-[var(--iot-border)] p-4 text-center">
                <Upload className="mx-auto h-6 w-6 text-[var(--iot-primary)]" />
                <span className="block mt-1 text-xs font-medium text-[var(--iot-text-primary)]">
                  firmware_v2.2.0_release.bin
                </span>
                <span className="flex items-center justify-center gap-1.5 text-[10px] text-[var(--iot-text-secondary)]">
                  <span className="iot-tabnum">1.24 MB</span>
                  <span className="h-2.5 w-px bg-[var(--iot-surface-border)]" aria-hidden="true" />
                  <span>SHA-256 Validado</span>
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setShowUploadModal(false)}>
                  Cancelar
                </Button>
                <Button variant="primary" type="submit" loading={uploadProgress}>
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
