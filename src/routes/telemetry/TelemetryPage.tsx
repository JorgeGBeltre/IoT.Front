import React, { useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, AlertCircle } from 'lucide-react';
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

interface TelemetrySample {
  recordedAt: string;
  metrics?: Record<string, number | string | boolean | null>;
}

interface MetricsResponse {
  deviceId: string;
  from: string;
  to: string;
  count: number;
  metrics: TelemetrySample[];
}

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type RangeKey = '1h' | '6h' | '24h' | '7d';

const rangeOptions: Record<RangeKey, { label: string; ms: number }> = {
  '1h': { label: 'Última hora', ms: 60 * 60 * 1000 },
  '6h': { label: 'Últimas 6 horas', ms: 6 * 60 * 60 * 1000 },
  '24h': { label: 'Último día', ms: 24 * 60 * 60 * 1000 },
  '7d': { label: 'Última semana', ms: 7 * 24 * 60 * 60 * 1000 }
};

export const TelemetryPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();

  const [state, setState] = useState<LoadState>('idle');
  const [samples, setSamples] = useState<TelemetrySample[]>([]);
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
      const res = await apiClient.get<MetricsResponse>(
        `/devices/${device.id}/metrics`,
        { params: { from: from.toISOString(), to: to.toISOString(), limit: 500 } }
      );
      setSamples(res.data?.metrics ?? []);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar las métricas.');
      setState('error');
    }
  };

  useEffect(() => {
    if (device) load();
  }, [device?.id, range]);

  // Extract numeric metric keys from samples
  const metricKeys = useMemo(() => {
    const keys = new Set<string>();
    samples.forEach((s) => {
      Object.entries(s.metrics ?? {}).forEach(([k, v]) => {
        if (typeof v === 'number' || (typeof v === 'string' && !Number.isNaN(Number(v)))) {
          keys.add(k);
        }
      });
    });
    return Array.from(keys).sort();
  }, [samples]);

  const [activeMetric, setActiveMetric] = useState<string>('');
  useEffect(() => {
    if (metricKeys.length > 0 && !metricKeys.includes(activeMetric)) {
      setActiveMetric(metricKeys[0]);
    }
  }, [metricKeys]);

  // Build chart data for activeMetric
  const chartData = useMemo(() => {
    if (!activeMetric) return [];
    return samples
      .map((s) => ({
        t: new Date(s.recordedAt).getTime(),
        v: Number(s.metrics?.[activeMetric] ?? NaN)
      }))
      .filter((p) => Number.isFinite(p.v))
      .sort((a, b) => a.t - b.t);
  }, [samples, activeMetric]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Telemetría histórica"
        subtitle="Serie temporal de métricas publicadas por el dispositivo seleccionado."
        icon={Activity}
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

        {metricKeys.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-[var(--iot-ink-secondary)]">
            <span>Métrica</span>
            <SelectInput value={activeMetric} onChange={(e) => setActiveMetric(e.target.value)}>
              {metricKeys.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </SelectInput>
          </label>
        )}
      </div>

      {!device && (
        <Panel>
          <EmptyState
            icon={Activity}
            title="No hay dispositivos registrados"
            description="Añade dispositivos desde el inventario para consultar su telemetría histórica."
          />
        </Panel>
      )}

      {device && state === 'loading' && (
        <Panel>
          <Skeleton className="h-64 w-full" />
        </Panel>
      )}

      {device && state === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudo cargar la telemetría"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {device && state === 'ready' && samples.length === 0 && (
        <Panel>
          <EmptyState
            icon={Activity}
            title="Sin datos en el rango seleccionado"
            description="Prueba a extender el rango temporal o verifica que el dispositivo esté publicando telemetría."
          />
        </Panel>
      )}

      {device && state === 'ready' && samples.length > 0 && (
        <>
          <Panel
            title={activeMetric ? `Serie: ${activeMetric}` : 'Serie temporal'}
            subtitle={`${chartData.length} muestras · desde ${new Date(chartData[0]?.t ?? 0).toLocaleString()}`}
          >
            <SimpleLineChart data={chartData} />
          </Panel>

          <Panel title="Muestras recientes" subtitle={`${samples.length} muestras recibidas`} padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-[var(--iot-surface-2)]/40 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Timestamp</th>
                    {metricKeys.slice(0, 6).map((k) => (
                      <th key={k} className="px-4 py-2.5 text-left font-medium">
                        {k}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {samples
                    .slice()
                    .reverse()
                    .slice(0, 30)
                    .map((s, i) => (
                      <tr key={`${s.recordedAt}-${i}`} className="border-t border-[var(--iot-surface-border)]">
                        <td className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                          {new Date(s.recordedAt).toLocaleString()}
                        </td>
                        {metricKeys.slice(0, 6).map((k) => (
                          <td key={k} className="iot-mono px-4 py-2 text-[var(--iot-ink-primary)]">
                            {s.metrics?.[k] === null || s.metrics?.[k] === undefined
                              ? '—'
                              : String(s.metrics[k])}
                          </td>
                        ))}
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

/* ========================================================================== */
/* Mini chart SVG — sin dependencias externas                                 */
/* ========================================================================== */
interface Point {
  t: number;
  v: number;
}

const SimpleLineChart: React.FC<{ data: Point[] }> = ({ data }) => {
  if (data.length === 0) return null;

  const width = 800;
  const height = 240;
  const padding = { top: 16, right: 16, bottom: 32, left: 48 };

  const minT = data[0].t;
  const maxT = data[data.length - 1].t;
  const values = data.map((d) => d.v);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const spanV = maxV - minV || 1;

  const x = (t: number) =>
    padding.left + ((t - minT) / Math.max(1, maxT - minT)) * (width - padding.left - padding.right);
  const y = (v: number) =>
    padding.top + (1 - (v - minV) / spanV) * (height - padding.top - padding.bottom);

  const path = data
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`)
    .join(' ');

  const yTicks = 4;

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[640px]">
        {/* Y grid */}
        {Array.from({ length: yTicks + 1 }).map((_, i) => {
          const yPos = padding.top + ((height - padding.top - padding.bottom) / yTicks) * i;
          const val = maxV - (spanV * i) / yTicks;
          return (
            <g key={i}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={yPos}
                y2={yPos}
                stroke="var(--iot-surface-border)"
                strokeDasharray="2 4"
              />
              <text
                x={padding.left - 6}
                y={yPos}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="10"
                fill="var(--iot-ink-tertiary)"
                fontFamily="var(--font-mono)"
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Line */}
        <path d={path} fill="none" stroke="var(--iot-accent-500)" strokeWidth="1.5" />

        {/* X axis labels (start/end) */}
        <text
          x={padding.left}
          y={height - 6}
          fontSize="10"
          fill="var(--iot-ink-tertiary)"
          fontFamily="var(--font-mono)"
        >
          {new Date(minT).toLocaleTimeString()}
        </text>
        <text
          x={width - padding.right}
          y={height - 6}
          fontSize="10"
          textAnchor="end"
          fill="var(--iot-ink-tertiary)"
          fontFamily="var(--font-mono)"
        >
          {new Date(maxT).toLocaleTimeString()}
        </text>
      </svg>
    </div>
  );
};
