import React, { useEffect, useMemo, useState } from 'react';
import { History, RefreshCw, AlertCircle, MapPin } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useDeviceStore } from '../../shared/store/deviceStore';
import {
  Button,
  EmptyState,
  PageHeader,
  Panel,
  SelectInput,
  Skeleton
} from '../../shared/ui';

interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  satellites?: number | null;
}

interface PositionsResponse {
  deviceId: string;
  from: string;
  to: string;
  count: number;
  positions: HistoricalPosition[];
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

const rangeOptions = {
  '1h': { label: 'Última hora', ms: 60 * 60 * 1000 },
  '6h': { label: 'Últimas 6 horas', ms: 6 * 60 * 60 * 1000 },
  '24h': { label: 'Último día', ms: 24 * 60 * 60 * 1000 },
  '7d': { label: 'Última semana', ms: 7 * 24 * 60 * 60 * 1000 },
  '30d': { label: 'Último mes', ms: 30 * 24 * 60 * 60 * 1000 }
} as const;
type RangeKey = keyof typeof rangeOptions;

export const HistoryPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();

  const [state, setState] = useState<LoadState>('idle');
  const [positions, setPositions] = useState<HistoricalPosition[]>([]);
  const [range, setRange] = useState<RangeKey>('24h');
  const [error, setError] = useState<string>('');

  const device = devices.find((d) => d.id === selectedDeviceId) ?? devices[0];

  const load = async () => {
    if (!device) return;
    setState('loading');
    setError('');
    const to = new Date();
    const from = new Date(to.getTime() - rangeOptions[range].ms);
    try {
      const res = await apiClient.get<PositionsResponse>(`/devices/${device.id}/positions`, {
        params: { from: from.toISOString(), to: to.toISOString(), limit: 1000 }
      });
      setPositions(res.data?.positions ?? []);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudo cargar el historial.');
      setState('error');
    }
  };

  useEffect(() => {
    if (device) load();
  }, [device?.id, range]);

  const stats = useMemo(() => {
    if (positions.length === 0) return null;
    const speeds = positions
      .map((p) => p.speedKph ?? 0)
      .filter((v) => Number.isFinite(v)) as number[];
    const avgSpeed = speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
    const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;
    return { avgSpeed, maxSpeed, count: positions.length };
  }, [positions]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Historial de posiciones"
        subtitle="Trayectoria histórica persistida en PostgreSQL + PostGIS."
        icon={History}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} loading={state === 'loading'}>
            Actualizar
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-[var(--iot-ink-secondary)]">
          <span>Dispositivo</span>
          <SelectInput
            value={device?.id ?? ''}
            onChange={(e) => selectDevice(e.target.value)}
            className="min-w-[260px]"
          >
            {devices.length === 0 && <option value="">— sin dispositivos —</option>}
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.chipId}
              </option>
            ))}
          </SelectInput>
        </label>
        <label className="flex items-center gap-2 text-xs text-[var(--iot-ink-secondary)]">
          <span>Rango</span>
          <SelectInput value={range} onChange={(e) => setRange(e.target.value as RangeKey)}>
            {Object.entries(rangeOptions).map(([k, { label }]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </SelectInput>
        </label>
      </div>

      {!device && (
        <Panel>
          <EmptyState icon={History} title="No hay dispositivos" description="Añade dispositivos al inventario." />
        </Panel>
      )}

      {device && state === 'loading' && (
        <Panel>
          <Skeleton className="h-32 w-full" />
        </Panel>
      )}

      {device && state === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudo cargar el historial"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {device && state === 'ready' && positions.length === 0 && (
        <Panel>
          <EmptyState
            icon={MapPin}
            title="Sin posiciones registradas en el rango"
            description="Amplía el rango temporal o verifica que el dispositivo esté publicando GPS."
          />
        </Panel>
      )}

      {device && state === 'ready' && positions.length > 0 && (
        <>
          {stats && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Panel>
                <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  Posiciones
                </span>
                <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-ink-primary)]">
                  {stats.count}
                </div>
              </Panel>
              <Panel>
                <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  Velocidad promedio
                </span>
                <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-ink-primary)]">
                  {stats.avgSpeed.toFixed(1)}{' '}
                  <span className="text-xs text-[var(--iot-ink-secondary)]">km/h</span>
                </div>
              </Panel>
              <Panel>
                <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  Velocidad máxima
                </span>
                <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-ink-primary)]">
                  {stats.maxSpeed.toFixed(1)}{' '}
                  <span className="text-xs text-[var(--iot-ink-secondary)]">km/h</span>
                </div>
              </Panel>
            </div>
          )}

          <Panel title="Posiciones" subtitle={`${positions.length} registros`} padded={false}>
            <div className="max-h-[480px] overflow-y-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-[var(--iot-surface-2)]/95 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)] backdrop-blur">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Timestamp</th>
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
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {new Date(p.recordedAt).toLocaleString()}
                      </td>
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {p.latitude.toFixed(6)}
                      </td>
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {p.longitude.toFixed(6)}
                      </td>
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {p.speedKph !== null && p.speedKph !== undefined
                          ? `${p.speedKph.toFixed(1)} km/h`
                          : '—'}
                      </td>
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {p.heading !== null && p.heading !== undefined ? `${p.heading}°` : '—'}
                      </td>
                      <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                        {p.satellites ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
};
