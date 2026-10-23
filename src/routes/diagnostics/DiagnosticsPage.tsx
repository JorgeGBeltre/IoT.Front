import React, { useEffect, useState } from 'react';
import { Radio, RefreshCw, AlertCircle, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  StatusDot,
  cn
} from '../../shared/ui';

type HealthStatus = 'Healthy' | 'Degraded' | 'Unhealthy';

interface HealthEntryDto {
  name: string;
  status: HealthStatus | string;
  durationMs: number;
  description?: string | null;
  data?: Record<string, unknown> | null;
}

interface DiagnosticsReportDto {
  overallStatus: HealthStatus | string;
  totalDurationMs: number;
  checkedAt: string;
  checks: HealthEntryDto[];
}

type LoadState = 'loading' | 'error' | 'ready';

const statusTone = (status: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (status === 'Healthy') return 'success';
  if (status === 'Degraded') return 'warning';
  if (status === 'Unhealthy') return 'danger';
  return 'neutral';
};

export const DiagnosticsPage: React.FC = () => {
  const { isConnected } = useRealtimeStore();

  const [state, setState] = useState<LoadState>('loading');
  const [report, setReport] = useState<DiagnosticsReportDto | null>(null);
  const [error, setError] = useState<string>('');

  const run = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<DiagnosticsReportDto>('/diagnostics/health');
      setReport(res.data);
      setState('ready');
    } catch (e) {
      // 503 todavía trae payload — intentamos leerlo
      const err = e as { response?: { status?: number; data?: DiagnosticsReportDto } };
      if (err.response?.data && Array.isArray(err.response.data.checks)) {
        setReport(err.response.data);
        setState('ready');
        return;
      }
      const message =
        err.response?.status === 404
          ? 'El endpoint /diagnostics/health no está disponible en el backend desplegado.'
          : (e as Error).message || 'No se pudo obtener el estado de salud.';
      setError(message);
      setState('error');
    }
  };

  useEffect(() => {
    run();
  }, []);

  const checkedAtFmt = report?.checkedAt ? new Date(report.checkedAt).toLocaleString() : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diagnóstico operativo"
        subtitle="Estado real de los componentes de infraestructura: base de datos, caché y canal de tiempo real."
        icon={Radio}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={run} loading={state === 'loading'}>
            Actualizar
          </Button>
        }
      />

      {state === 'loading' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Panel key={i}>
              <Skeleton className="mb-2 h-4 w-1/2" />
              <Skeleton className="h-8 w-3/4" />
            </Panel>
          ))}
        </div>
      )}

      {state === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudo evaluar el estado"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={run}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {state === 'ready' && report && (
        <>
          {/* Resumen */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Panel>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  Estado global
                </span>
                <Badge tone={statusTone(report.overallStatus)}>{report.overallStatus}</Badge>
              </div>
              <div className="mt-2 text-xl font-semibold text-[var(--iot-ink-primary)]">
                {report.checks.length} {report.checks.length === 1 ? 'componente' : 'componentes'}
              </div>
            </Panel>

            <Panel>
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                Tiempo total
              </span>
              <div className="mt-2 iot-mono text-xl font-semibold text-[var(--iot-ink-primary)]">
                {report.totalDurationMs.toFixed(1)} ms
              </div>
              <span className="text-[11px] text-[var(--iot-ink-tertiary)]">latencia agregada del check</span>
            </Panel>

            <Panel>
              <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                Verificado
              </span>
              <div className="mt-2 flex items-center gap-1.5 text-sm text-[var(--iot-ink-primary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />
                {checkedAtFmt ?? '—'}
              </div>
            </Panel>

            <Panel>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  SignalR
                </span>
                <Badge tone={isConnected ? 'success' : 'warning'}>
                  {isConnected ? 'En vivo' : 'Reconectando'}
                </Badge>
              </div>
              <div className="mt-2 text-sm text-[var(--iot-ink-primary)]">
                {isConnected ? 'Suscripción activa al hub de flota' : 'Degradado a polling'}
              </div>
            </Panel>
          </div>

          {/* Checks detallados */}
          <Panel title="Verificación por componente" padded={false}>
            <ul className="divide-y divide-[var(--iot-surface-border)]">
              {report.checks.map((c) => (
                <li key={c.name} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      {c.status === 'Healthy' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                      ) : (
                        <XCircle
                          className={cn(
                            'h-3.5 w-3.5',
                            c.status === 'Degraded'
                              ? 'text-[var(--iot-warning)]'
                              : 'text-[var(--iot-danger)]'
                          )}
                        />
                      )}
                      <span className="iot-mono text-xs font-medium text-[var(--iot-ink-primary)]">
                        {c.name}
                      </span>
                    </div>
                    {c.description && (
                      <span className="text-[11px] text-[var(--iot-ink-secondary)]">
                        {c.description}
                      </span>
                    )}
                    {c.data && Object.keys(c.data).length > 0 && (
                      <code className="iot-mono mt-1 text-[10px] text-[var(--iot-ink-tertiary)]">
                        {JSON.stringify(c.data)}
                      </code>
                    )}
                  </div>
                  <div className="flex items-center gap-3 whitespace-nowrap">
                    <span className="iot-mono text-xs text-[var(--iot-ink-secondary)]">
                      {c.durationMs.toFixed(1)} ms
                    </span>
                    <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
};
