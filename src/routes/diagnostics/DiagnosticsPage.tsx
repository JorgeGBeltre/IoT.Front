import React, { useEffect, useState } from 'react';
import {
  Radio,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  Terminal,
  Server,
  Zap,
  ShieldAlert,
  BookOpen,
  Send,
  Wifi,
  Check
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  TextInput,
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
type DiagnosticTab = 'health' | 'troubleshooter' | 'protocol_ref';

const statusTone = (status: string): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (status === 'Healthy') return 'success';
  if (status === 'Degraded') return 'warning';
  if (status === 'Unhealthy') return 'danger';
  return 'neutral';
};

/**
 * O1–O3. Centro de Diagnóstico Operativo, Ping en Vivo y Asistente de Conectividad (UI.md §5 O)
 */
export const DiagnosticsPage: React.FC = () => {
  const { isConnected } = useRealtimeStore();

  const [activeTab, setActiveTab] = useState<DiagnosticTab>('health');
  const [state, setState] = useState<LoadState>('loading');
  const [report, setReport] = useState<DiagnosticsReportDto | null>(null);
  const [error, setError] = useState<string>('');

  // Health checks runner
  const runHealth = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<DiagnosticsReportDto>('/diagnostics/health');
      setReport(res.data);
      setState('ready');
    } catch (e) {
      const err = e as { response?: { status?: number; data?: DiagnosticsReportDto } };
      // Un componente Degraded/Unhealthy llega como 503 con el reporte REAL en el body:
      // eso es un resultado válido (no un fallo de carga), así que se muestra tal cual.
      if (err.response?.data && Array.isArray(err.response.data.checks)) {
        setReport(err.response.data);
        setState('ready');
        return;
      }
      setReport(null);
      setError('No se pudo obtener el estado de salud de la plataforma.');
      setState('error');
    }
  };

  useEffect(() => {
    runHealth();
  }, []);

  const checkedAtFmt = report?.checkedAt ? new Date(report.checkedAt).toLocaleString() : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Diagnóstico y Salud Operativa"
        subtitle="Supervisión de componentes de la plataforma y guía de resolución de incidentes."
        icon={Radio}
        actions={
          activeTab === 'health' ? (
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={runHealth} loading={state === 'loading'}>
              Actualizar
            </Button>
          ) : undefined
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--iot-surface-border)] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('health')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
            activeTab === 'health'
              ? 'bg-[var(--iot-primary)] text-white shadow-sm'
              : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
          )}
        >
          <Server className="h-3.5 w-3.5" />
          <span>Salud de Componentes</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('troubleshooter')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
            activeTab === 'troubleshooter'
              ? 'bg-[var(--iot-primary)] text-white shadow-sm'
              : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
          )}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Guía de Diagnóstico y Conectividad</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('protocol_ref')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
            activeTab === 'protocol_ref'
              ? 'bg-[var(--iot-primary)] text-white shadow-sm'
              : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
          )}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Capacidades de Dispositivos</span>
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: SALUD DE COMPONENTES INTERNOS                                 */}
      {/* ==================================================================== */}
      {activeTab === 'health' && (
        <>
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
                title="No se pudo cargar la salud"
                description={error || 'Vuelve a intentarlo en unos momentos.'}
              />
            </Panel>
          )}

          {state === 'ready' && report && (
            <>
              {/* KPIs de Salud */}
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
                    Latencia total
                  </span>
                  <div className="mt-2 iot-mono text-xl font-semibold text-[var(--iot-ink-primary)]">
                    {report.totalDurationMs.toFixed(1)} ms
                  </div>
                  <span className="text-[11px] text-[var(--iot-ink-tertiary)]">tiempo de respuesta del cluster</span>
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
                      Eventos en Tiempo Real
                    </span>
                    <Badge tone={isConnected ? 'success' : 'warning'}>
                      {isConnected ? 'En vivo' : 'Reconectando'}
                    </Badge>
                  </div>
                  <div className="mt-2 text-sm text-[var(--iot-ink-primary)]">
                    {isConnected ? 'Sincronización activa de telemetría' : 'Degradado a actualización periódica'}
                  </div>
                </Panel>
              </div>

              {/* Lista Detallada de Checks */}
              <Panel title="Verificación por componente" subtitle="Pruebas de conectividad y estado de subsistemas funcionales" padded={false}>
                <ul className="divide-y divide-[var(--iot-surface-border)]">
                  {report.checks.map((c) => {
                    const functionalName =
                      c.name.toLowerCase() === 'postgres'
                        ? 'Motor de Base de Datos y Persistencia'
                        : c.name.toLowerCase() === 'redis'
                        ? 'Caché en Memoria y Mensajería Rápida'
                        : c.name;
                    return (
                      <li key={c.name} className="flex items-start justify-between gap-4 px-4 py-3">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            {c.status === 'Healthy' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                            ) : (
                              <XCircle
                                className={cn(
                                  'h-3.5 w-3.5',
                                  c.status === 'Degraded' ? 'text-[var(--iot-warning)]' : 'text-[var(--iot-danger)]'
                                )}
                              />
                            )}
                            <span className="text-xs font-semibold text-[var(--iot-ink-primary)]">
                              {functionalName}
                            </span>
                          </div>
                          {c.description && (
                            <span className="text-[11px] text-[var(--iot-ink-secondary)]">
                              {c.description}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 whitespace-nowrap">
                          <span className="iot-mono text-xs text-[var(--iot-ink-secondary)]">
                            {c.durationMs.toFixed(1)} ms
                          </span>
                          <Badge tone={statusTone(c.status)}>{c.status}</Badge>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            </>
          )}
        </>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: GUÍA DE DIAGNÓSTICO Y CONECTIVIDAD                             */}
      {/* ==================================================================== */}
      {activeTab === 'troubleshooter' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Panel title="1. Error de Sincronización o Cifrado Seguro" subtitle="El dispositivo no logra establecer el canal cifrado">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                <strong>Qué ocurre:</strong> La negociación del canal seguro se rechaza cuando el reloj interno del dispositivo tiene desfase de fecha/hora o el certificado requiere actualización.
              </p>
              <p>
                <strong>Impacto:</strong> El equipo no puede transmitir telemetría ni recibir comandos remotos.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-primary)]">
                <strong>Acción recomendada:</strong> Comprobar que el dispositivo cuente con conectividad a internet para sincronizar su reloj interno, o contactar a soporte para renovar las credenciales.
              </div>
            </div>
          </Panel>

          <Panel title="2. Discrepancia en el Formato de Reporte" subtitle="Datos recibidos no coinciden con el perfil registrado">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                <strong>Qué ocurre:</strong> El equipo transmite información en un formato distinto al esperado por el modelo asignado en la plataforma.
              </p>
              <p>
                <strong>Impacto:</strong> La posición geográfica o las variables de sensores no se actualizan en los tableros.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-primary)]">
                <strong>Acción recomendada:</strong> Verificar en la ficha del dispositivo que el modelo seleccionado coincida exactamente con la unidad física instalada.
              </div>
            </div>
          </Panel>

          <Panel title="3. Comunicación Intermitente o Pérdida de Señal" subtitle="Desconexiones reiteradas en la transmisión">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                <strong>Qué ocurre:</strong> La señal entre el equipo y la plataforma se pierde de forma repetitiva debido a baja cobertura o latencia de red móvil.
              </p>
              <p>
                <strong>Impacto:</strong> Los estados de presencia pueden alternar y los datos llegar con retraso temporal.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-primary)]">
                <strong>Acción recomendada:</strong> Revisar la cobertura del operador SIM en la zona y ajustar el intervalo de reporte a la calidad de la señal disponible.
              </div>
            </div>
          </Panel>

          <Panel title="4. Dispositivo sin Comunicación Prolongada" subtitle="Equipo marcado como desconectado">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                <strong>Qué ocurre:</strong> El equipo ha superado el tiempo de gracia configurado sin emitir señales de actividad o telemetría.
              </p>
              <p>
                <strong>Impacto:</strong> La plataforma marca la unidad como desconectada para reflejar con precisión su estado operativo.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-primary)]">
                <strong>Acción recomendada:</strong> Comprobar la alimentación eléctrica de la unidad y enviar un comando de ping desde la vista del dispositivo.
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: CAPACIDADES DE DISPOSITIVOS Y MODOS SOPORTADOS                 */}
      {/* ==================================================================== */}
      {activeTab === 'protocol_ref' && (
        <Panel title="Familias de Equipos y Capacidades Soportadas" subtitle="Resumen de capacidades operativas y modos de integración de la plataforma">
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--iot-surface-border)] text-[var(--iot-ink-secondary)] font-semibold">
                  <th className="py-2.5 px-3">Familia de Dispositivo</th>
                  <th className="py-2.5 px-3">Modo de Comunicación</th>
                  <th className="py-2.5 px-3">Aplicaciones Principales</th>
                  <th className="py-2.5 px-3">Capacidades Operativas</th>
                  <th className="py-2.5 px-3">Control Remoto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--iot-surface-border)] text-[var(--iot-ink-primary)]">
                <tr>
                  <td className="py-3 px-3 font-semibold text-[var(--iot-primary)]">Sensores y Actuadores</td>
                  <td className="py-3 px-3">Transmisión en tiempo real</td>
                  <td className="py-3 px-3">Tanques de combustible, temperatura, interruptores y salas técnicas</td>
                  <td className="py-3 px-3">Telemetría continua, alarmas instantáneas y conmutación de estado</td>
                  <td className="py-3 px-3"><Badge tone="success">Bidireccional</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">Rastreadores Vehiculares GPS</td>
                  <td className="py-3 px-3">Rastreo satelital GPS</td>
                  <td className="py-3 px-3">Flotas vehiculares, camiones de carga, motocicletas y maquinaria pesada</td>
                  <td className="py-3 px-3">Ubicación en mapa en tiempo real, odómetro, paradas y velocidad</td>
                  <td className="py-3 px-3"><Badge tone="accent">Corte de ignición</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">Rastreadores de Activos Autónomos</td>
                  <td className="py-3 px-3">Rastreo periódico por eventos</td>
                  <td className="py-3 px-3">Contenedores de carga, remolques y activos de bajo consumo</td>
                  <td className="py-3 px-3">Batería de larga duración, geocercas y reportes programados</td>
                  <td className="py-3 px-3"><Badge tone="neutral">Monitoreo</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">Integraciones de Sistemas</td>
                  <td className="py-3 px-3">Integración por servicios web</td>
                  <td className="py-3 px-3">Pasarelas LoRaWAN, sistemas ERP externos y plataformas asociadas</td>
                  <td className="py-3 px-3">Sincronización periódica por lotes y recepción automatizada</td>
                  <td className="py-3 px-3"><Badge tone="neutral">Recepción de datos</Badge></td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
};

export default DiagnosticsPage;
