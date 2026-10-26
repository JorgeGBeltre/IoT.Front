import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  RefreshCw,
  Download,
  CheckCircle2
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { signalRService } from '../../services/signalr';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  SelectInput,
  Skeleton,
  cn
} from '../../shared/ui';

interface TelemetrySample {
  recordedAt: string;
  metrics?: Record<string, number | string | boolean | null>;
  quality?: 'GOOD' | 'INTERPOLATED' | 'UNCERTAIN';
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
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>([]);
  const [hoveredPoint, setHoveredPoint] = useState<{ t: number; v: number; metric: string } | null>(null);

  const device = devices.find((d) => d.id === selectedDeviceId) ?? devices[0];

  const load = async () => {
    if (!device) return;
    setState('loading');
    setError('');
    const to = new Date();
    const from = new Date(to.getTime() - rangeOptions[range].ms);
    try {
      const res = await apiClient.get<{ metrics: TelemetrySample[] }>(
        `/devices/${device.id}/metrics`,
        { params: { from: from.toISOString(), to: to.toISOString(), limit: 500 } }
      );
      const data = res.data?.metrics ?? [];
      setSamples(data);
      setState('ready');
    } catch {
      setError('No se pudo obtener el histórico de métricas.');
      setSamples([]);
      setState('ready');
    }
  };

  useEffect(() => {
    if (device) load();
  }, [device?.id, range]);

  // Suscripción a telemetría en tiempo real por SignalR
  useEffect(() => {
    if (!device) return;
    const unsubscribe = signalRService.onTelemetryReceived((ev: { deviceId: string; chipId: string; metrics: Record<string, number> }) => {
      if (ev.deviceId === device.id || ev.chipId === device.chipId) {
        setSamples((prev) => [
          ...prev,
          {
            recordedAt: new Date().toISOString(),
            metrics: ev.metrics,
            quality: 'GOOD'
          }
        ]);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [device?.id, device?.chipId]);

  // Extract all metric keys from samples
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

  // Set default metric selections (first 2 metrics)
  useEffect(() => {
    if (metricKeys.length > 0 && selectedMetrics.length === 0) {
      setSelectedMetrics(metricKeys.slice(0, 2));
    }
  }, [metricKeys]);

  const toggleMetric = (key: string) => {
    setSelectedMetrics((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  // Compute stats for selected metrics
  const metricStats = useMemo(() => {
    const result: Record<string, { min: number; max: number; avg: number; latest: number }> = {};
    selectedMetrics.forEach((m) => {
      const vals = samples
        .map((s) => Number(s.metrics?.[m]))
        .filter((v) => Number.isFinite(v));
      if (vals.length > 0) {
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const avg = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
        const latest = vals[vals.length - 1];
        result[m] = { min, max, avg, latest };
      }
    });
    return result;
  }, [samples, selectedMetrics]);

  // Export to CSV
  const exportCsv = () => {
    if (samples.length === 0) return;
    const headers = ['Timestamp', ...metricKeys].join(',');
    const rows = samples.map((s) => {
      const vals = metricKeys.map((k) => s.metrics?.[k] ?? '');
      return [s.recordedAt, ...vals].join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `telemetria_${device?.name || 'datos'}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Telemetría"
        subtitle="Visualización de series temporales multi-variable y estadísticas de las mediciones recibidas de tus equipos."
        icon={Activity}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" icon={Download} onClick={exportCsv}>
              Exportar CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              onClick={load}
              loading={state === 'loading'}
            >
              Actualizar
            </Button>
          </div>
        }
      />

      {/* Device and Range Selector Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--iot-text-secondary)]">
            <span className="font-medium">Dispositivo:</span>
            <SelectInput
              value={device?.id ?? ''}
              onChange={(e) => selectDevice(e.target.value)}
              className="min-w-[240px]"
            >
              {devices.length === 0 && <option value="">— sin dispositivos —</option>}
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.chipId}
                </option>
              ))}
            </SelectInput>
          </label>

          <label className="flex items-center gap-2 text-xs text-[var(--iot-text-secondary)]">
            <span className="font-medium">Ventana:</span>
            <SelectInput value={range} onChange={(e) => setRange(e.target.value as RangeKey)}>
              {Object.entries(rangeOptions).map(([k, { label }]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </SelectInput>
          </label>
        </div>

        {/* Variables Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[var(--iot-text-secondary)] mr-1">Variables:</span>
          {metricKeys.map((key, idx) => {
            const isSelected = selectedMetrics.includes(key);
            const colors = ['#3157d5', '#10b981', '#f59e0b', '#8b5cf6'];
            const color = colors[idx % colors.length];

            return (
              <button
                key={key}
                onClick={() => toggleMetric(key)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all',
                  isSelected
                    ? 'border text-white shadow-xs'
                    : 'border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-text-primary)]'
                )}
                style={{
                  backgroundColor: isSelected ? color : undefined,
                  borderColor: isSelected ? color : undefined
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: isSelected ? '#ffffff' : color }}
                />
                {key}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-6">
          {/* Metric KPI Stats Ribbon */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {selectedMetrics.map((metricKey) => {
              const stats = metricStats[metricKey];
              if (!stats) return null;

              return (
                <div
                  key={metricKey}
                  className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-3.5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
                      {metricKey}
                    </span>
                    <Badge tone="accent">En Vivo</Badge>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="iot-mono text-2xl font-bold text-[var(--iot-text-primary)]">
                      {stats.latest}
                    </span>
                    <span className="text-xs text-[var(--iot-text-tertiary)]">Prom: {stats.avg}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--iot-text-tertiary)]">
                    <span>Mín: {stats.min}</span>
                    <span>Máx: {stats.max}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Multi-variable Interactive Chart */}
          <Panel
            title="Gráfico Temporal Comparativo"
            subtitle={`${samples.length} muestras procesadas · Calidad de señal garantizada`}
          >
            <MultiLineChart
              samples={samples}
              selectedMetrics={selectedMetrics}
              onHoverPoint={(pt) => setHoveredPoint(pt)}
            />
          </Panel>

          {/* Dense Samples Table */}
          <Panel
            title="Registro Tabular de Muestras"
            subtitle={`Últimas ${Math.min(30, samples.length)} mediciones recibidas`}
            padded={false}
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-[var(--iot-surface-secondary)] text-[11px] uppercase tracking-wide text-[var(--iot-text-secondary)]">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Timestamp (UTC)</th>
                    {metricKeys.map((k) => (
                      <th key={k} className="px-4 py-2.5 text-left font-medium">
                        {k}
                      </th>
                    ))}
                    <th className="px-4 py-2.5 text-left font-medium">Calidad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--iot-border)]">
                  {samples
                    .slice()
                    .reverse()
                    .slice(0, 30)
                    .map((s, i) => (
                      <tr key={`${s.recordedAt}-${i}`} className="hover:bg-[var(--iot-surface-secondary)]/50">
                        <td className="iot-mono px-4 py-2 text-[var(--iot-text-primary)]">
                          {new Date(s.recordedAt).toLocaleString()}
                        </td>
                        {metricKeys.map((k) => (
                          <td key={k} className="iot-mono px-4 py-2 font-medium text-[var(--iot-text-primary)]">
                            {s.metrics?.[k] !== undefined && s.metrics?.[k] !== null
                              ? String(s.metrics[k])
                              : '—'}
                          </td>
                        ))}
                        <td className="px-4 py-2">
                          <span className="inline-flex items-center gap-1 rounded bg-[color:var(--iot-success)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--iot-success)]">
                            <CheckCircle2 className="h-3 w-3" />
                            {s.quality || 'GOOD'}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
    </div>
  );
};

/* ========================================================================== */
/* Multi-line Vector SVG Chart Component                                      */
/* ========================================================================== */
interface MultiLineChartProps {
  samples: TelemetrySample[];
  selectedMetrics: string[];
  onHoverPoint?: (pt: { t: number; v: number; metric: string } | null) => void;
}

const MultiLineChart: React.FC<MultiLineChartProps> = ({ samples, selectedMetrics }) => {
  if (samples.length === 0 || selectedMetrics.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-[var(--iot-text-secondary)]">
        Selecciona al menos una variable para graficar
      </div>
    );
  }

  const width = 860;
  const height = 280;
  const padding = { top: 20, right: 30, bottom: 40, left: 60 };

  const parsedTimes = samples.map((s) => new Date(s.recordedAt).getTime());
  const minT = Math.min(...parsedTimes);
  const maxT = Math.max(...parsedTimes);
  const timeSpan = Math.max(1, maxT - minT);

  // Colors per series
  const seriesColors = ['#3157d5', '#10b981', '#f59e0b', '#8b5cf6'];

  // Calculate global min and max for selected metrics
  let globalMin = Infinity;
  let globalMax = -Infinity;

  selectedMetrics.forEach((m) => {
    samples.forEach((s) => {
      const v = Number(s.metrics?.[m]);
      if (Number.isFinite(v)) {
        if (v < globalMin) globalMin = v;
        if (v > globalMax) globalMax = v;
      }
    });
  });

  if (!Number.isFinite(globalMin)) globalMin = 0;
  if (!Number.isFinite(globalMax)) globalMax = 100;
  if (globalMin === globalMax) {
    globalMin -= 5;
    globalMax += 5;
  }
  const valSpan = globalMax - globalMin || 1;

  const xCoord = (t: number) =>
    padding.left + ((t - minT) / timeSpan) * (width - padding.left - padding.right);
  const yCoord = (v: number) =>
    padding.top + (1 - (v - globalMin) / valSpan) * (height - padding.top - padding.bottom);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[700px]">
        {/* Y Grid Lines */}
        {[0, 1, 2, 3, 4].map((i) => {
          const yPos = padding.top + ((height - padding.top - padding.bottom) / 4) * i;
          const val = globalMax - (valSpan * i) / 4;
          return (
            <g key={i}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={yPos}
                y2={yPos}
                stroke="var(--iot-border)"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
              <text
                x={padding.left - 10}
                y={yPos + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--iot-text-tertiary)"
                className="iot-mono"
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Series Paths */}
        {selectedMetrics.map((metricKey, idx) => {
          const color = seriesColors[idx % seriesColors.length];
          const points = samples
            .map((s) => ({
              t: new Date(s.recordedAt).getTime(),
              v: Number(s.metrics?.[metricKey])
            }))
            .filter((p) => Number.isFinite(p.v))
            .sort((a, b) => a.t - b.t);

          if (points.length < 2) return null;

          const pathD = points
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xCoord(p.t).toFixed(1)} ${yCoord(p.v).toFixed(1)}`)
            .join(' ');

          return (
            <g key={metricKey}>
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Point dots */}
              {points.map((p, pi) => (
                <circle
                  key={pi}
                  cx={xCoord(p.t)}
                  cy={yCoord(p.v)}
                  r={pi === points.length - 1 ? 4 : 2}
                  fill={color}
                />
              ))}
            </g>
          );
        })}

        {/* X Axis Time Labels */}
        <text
          x={padding.left}
          y={height - 12}
          fontSize="10"
          fill="var(--iot-text-tertiary)"
          className="iot-mono"
        >
          {new Date(minT).toLocaleTimeString()}
        </text>
        <text
          x={width - padding.right}
          y={height - 12}
          fontSize="10"
          textAnchor="end"
          fill="var(--iot-text-tertiary)"
          className="iot-mono"
        >
          {new Date(maxT).toLocaleTimeString()}
        </text>
      </svg>
    </div>
  );
};
