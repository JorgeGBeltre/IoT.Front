import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Cpu,
  ChevronLeft,
  Activity,
  Terminal,
  Key,
  Clock,
  MapPin,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useUiStore } from '../../shared/store/uiStore';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  StatusDot
} from '../../shared/ui';
import { DeviceOtaPanel } from '../../components/DeviceOtaPanel';

interface DeviceDetail {
  id: string;
  tenantId: string;
  chipId: string;
  macAddress?: string | null;
  name: string;
  model: string;
  manufacturer: string;
  adminStatus: string;
  operationalStatus: string;
  createdAt: string;
  lastCommunication?: string | null;
  capabilities?: string[];
  latestMetrics?: Record<string, unknown>;
  firmwareVersion?: string | null;
}

interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  satellites?: number | null;
}

type LoadState = 'loading' | 'notfound' | 'error' | 'ready';

export const DeviceDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { openTelemetryDrawer, setCredentialsModalOpen } = useUiStore();

  const [state, setState] = useState<LoadState>('loading');
  const [device, setDevice] = useState<DeviceDetail | null>(null);
  const [positions, setPositions] = useState<HistoricalPosition[]>([]);
  const [error, setError] = useState<string>('');

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const [deviceRes, posRes] = await Promise.all([
        apiClient.get<DeviceDetail>(`/devices/${id}`),
        apiClient
          .get<{ positions: HistoricalPosition[] }>(`/devices/${id}/positions?limit=50`)
          .catch(() => ({ data: { positions: [] } }))
      ]);
      setDevice(deviceRes.data);
      setPositions(posRes.data?.positions ?? []);
      setState('ready');
    } catch (e) {
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404) {
        setState('notfound');
        return;
      }
      setError((e as Error).message || 'No se pudo cargar el dispositivo.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const fmt = (v: unknown, unit = ''): string => {
    if (v === null || v === undefined || v === '') return '—';
    const n = Number(v);
    return Number.isFinite(n) ? `${n}${unit}` : String(v);
  };

  if (state === 'loading') {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-56 lg:col-span-2" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }

  if (state === 'notfound') {
    return (
      <Panel>
        <EmptyState
          icon={Cpu}
          title="Dispositivo no encontrado"
          description="El dispositivo solicitado no existe o no pertenece al tenant actual."
          action={
            <Button variant="secondary" icon={ChevronLeft} onClick={() => navigate('/inventory')}>
              Volver al inventario
            </Button>
          }
        />
      </Panel>
    );
  }

  if (state === 'error' || !device) {
    return (
      <Panel>
        <EmptyState
          icon={AlertCircle}
          title="No se pudo cargar el dispositivo"
          description={error}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={load}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={device.name}
        subtitle={`${device.model} · ${device.manufacturer}`}
        icon={Cpu}
        actions={
          <>
            <Link to="/inventory">
              <Button variant="ghost" size="sm" icon={ChevronLeft}>
                Inventario
              </Button>
            </Link>
            <Button variant="secondary" size="sm" icon={Activity} onClick={() => openTelemetryDrawer(device.id)}>
              Telemetría
            </Button>
            <Button variant="secondary" size="sm" icon={Key} onClick={() => setCredentialsModalOpen(true)}>
              Credenciales
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Terminal}
              onClick={() => navigate('/commands')}
            >
              Enviar comando
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Identificación" subtitle="Datos registrales del dispositivo">
          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--iot-ink-secondary)]">Nombre</dt>
              <dd className="text-[var(--iot-ink-primary)]">{device.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--iot-ink-secondary)]">Chip ID</dt>
              <dd className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.chipId}</dd>
            </div>
            {device.macAddress && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--iot-ink-secondary)]">MAC</dt>
                <dd className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.macAddress}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--iot-ink-secondary)]">Fabricante</dt>
              <dd className="text-[var(--iot-ink-primary)]">{device.manufacturer}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--iot-ink-secondary)]">Modelo</dt>
              <dd className="text-[var(--iot-ink-primary)]">{device.model}</dd>
            </div>
            {device.firmwareVersion && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--iot-ink-secondary)]">Firmware</dt>
                <dd className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.firmwareVersion}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--iot-ink-secondary)]">Alta</dt>
              <dd className="text-[var(--iot-ink-primary)]">
                {new Date(device.createdAt).toLocaleString()}
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Estado operativo" subtitle="Estado administrativo y conectividad">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--iot-ink-secondary)]">Estado admin</span>
              <Badge tone={device.adminStatus === 'Active' ? 'success' : 'warning'}>
                {device.adminStatus}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-[var(--iot-ink-secondary)]">Estado operativo</span>
              <StatusDot
                tone={device.operationalStatus === 'Online' ? 'online' : 'offline'}
                label={device.operationalStatus}
              />
            </div>
            {device.lastCommunication && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--iot-ink-secondary)]">Última comunicación</span>
                <span className="inline-flex items-center gap-1 text-[var(--iot-ink-primary)]">
                  <Clock className="h-3 w-3 text-[var(--iot-ink-tertiary)]" />
                  {new Date(device.lastCommunication).toLocaleString()}
                </span>
              </div>
            )}
            <div>
              <span className="mb-2 block text-[11px] font-medium uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                Capacidades
              </span>
              <div className="flex flex-wrap gap-1">
                {device.capabilities && device.capabilities.length > 0 ? (
                  device.capabilities.map((c) => (
                    <Badge key={c} tone="neutral">
                      {c}
                    </Badge>
                  ))
                ) : (
                  <span className="text-[11px] text-[var(--iot-ink-tertiary)]">Sin capacidades</span>
                )}
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="Última telemetría" subtitle="Métricas más recientes del dispositivo">
          {device.latestMetrics && Object.keys(device.latestMetrics).length > 0 ? (
            <dl className="space-y-2 text-xs">
              {Object.entries(device.latestMetrics).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <dt className="iot-mono text-[11px] text-[var(--iot-ink-secondary)]">{k}</dt>
                  <dd className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">
                    {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-[var(--iot-ink-tertiary)]">Sin métricas disponibles.</p>
          )}
        </Panel>
      </div>

      <DeviceOtaPanel
        deviceId={device.id}
        chipId={device.chipId}
        model={device.model}
        currentFirmwareVersion={device.firmwareVersion}
        onVersionUpdated={load}
      />

      <Panel
        title="Últimas posiciones registradas"
        subtitle={`Mostrando ${positions.length} posiciones (máx. 50 más recientes).`}
        padded={false}
      >
        {positions.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="Sin histórico de posiciones"
            description="El dispositivo todavía no ha reportado posiciones o no tiene capacidad GPS."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="bg-[var(--iot-surface-2)]/40 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">Fecha</th>
                  <th className="px-4 py-2.5 text-left font-medium">Latitud</th>
                  <th className="px-4 py-2.5 text-left font-medium">Longitud</th>
                  <th className="px-4 py-2.5 text-left font-medium">Velocidad</th>
                  <th className="px-4 py-2.5 text-left font-medium">Rumbo</th>
                  <th className="px-4 py-2.5 text-left font-medium">Satélites</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p, i) => (
                  <tr key={`${p.recordedAt}-${i}`} className="border-t border-[var(--iot-surface-border)]">
                    <td className="px-4 py-2 text-[var(--iot-ink-primary)]">
                      {new Date(p.recordedAt).toLocaleString()}
                    </td>
                    <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                      {p.latitude.toFixed(6)}
                    </td>
                    <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                      {p.longitude.toFixed(6)}
                    </td>
                    <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                      {fmt(p.speedKph, ' km/h')}
                    </td>
                    <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">{fmt(p.heading, '°')}</td>
                    <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">{fmt(p.satellites)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
};
