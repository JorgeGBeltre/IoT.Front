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
        title="Centro de Diagnóstico, Salud y Pruebas de Red"
        subtitle="Estado de salud de la plataforma y guía de resolución de fallas."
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
          <span>Resolución de Fallas (O3)</span>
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
          <span>Referencia de Protocolos (O2)</span>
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
                      SignalR Hub
                    </span>
                    <Badge tone={isConnected ? 'success' : 'warning'}>
                      {isConnected ? 'En vivo' : 'Reconectando'}
                    </Badge>
                  </div>
                  <div className="mt-2 text-sm text-[var(--iot-ink-primary)]">
                    {isConnected ? 'Suscripción activa al hub de eventos' : 'Degradado a polling'}
                  </div>
                </Panel>
              </div>

              {/* Lista Detallada de Checks */}
              <Panel title="Verificación por componente" subtitle="Pruebas de conectividad y estado de subsistemas" padded={false}>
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
                                c.status === 'Degraded' ? 'text-[var(--iot-warning)]' : 'text-[var(--iot-danger)]'
                              )}
                            />
                          )}
                          <span className="iot-mono text-xs font-semibold text-[var(--iot-ink-primary)]">
                            {c.name}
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
                  ))}
                </ul>
              </Panel>
            </>
          )}
        </>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: ASISTENTE DE RESOLUCIÓN DE FALLAS (O3)                        */}
      {/* ==================================================================== */}
      {activeTab === 'troubleshooter' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Panel title="1. Fallos de Handshake TLS / Certificados" subtitle="Error SSL_ERROR_SYSCALL o x509: certificate expired">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                Si los dispositivos IoT no logran completar el cifrado MQTTS (puerto 8883), verifique que la fecha y hora interna del microcontrolador (RTC o NTP) esté sincronizada.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] iot-mono text-[var(--iot-ink-primary)]">
                Solución: Configurar servidor NTP pool.ntp.org en el firmware antes de iniciar WiFiClientSecure.
              </div>
            </div>
          </Panel>

          <Panel title="2. Parser Binario GPS Incompatible" subtitle="Error CRC Checksum Failure (Protocolo SEEWORLD R12L-F)">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                Ocurre cuando el paquete recibido tiene encabezado <code className="iot-mono text-[var(--iot-primary)]">0x78 0x78</code> pero el checksum CRC-16 no coincide con el cálculo del adaptador.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] iot-mono text-[var(--iot-ink-primary)]">
                Solución: Confirmar que el modelo del equipo coincide con el registrado; la plataforma selecciona el decodificador correcto automáticamente.
              </div>
            </div>
          </Panel>

          <Panel title="3. Desconexiones Frecuentes / LWT Disparado" subtitle="Mensaje de Last Will publicado en el broker sin corte de energía">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                Generalmente causado por un valor de <code className="iot-mono text-[var(--iot-primary)]">Keep Alive</code> demasiado bajo (ej. 15s) en conexiones 4G/GPRS con alta latencia de red.
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] iot-mono text-[var(--iot-ink-primary)]">
                Solución: Configurar un intervalo de reporte (keep-alive) de 60s o 120s en el firmware del dispositivo.
              </div>
            </div>
          </Panel>

          <Panel title="4. Dispositivo en Estado 'Offline' Persistente" subtitle="La telemetría no actualiza la presencia del dispositivo">
            <div className="space-y-2 text-xs text-[var(--iot-ink-secondary)] leading-relaxed">
              <p>
                La plataforma aplica una política estricta de presencia: no se marca un dispositivo como online únicamente por existir en la base de datos si supera el umbral de desconexión (10 min).
              </p>
              <div className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] iot-mono text-[var(--iot-ink-primary)]">
                Solución: Enviar un ping o comando de lectura de estado desde la vista del dispositivo.
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: GUÍA Y REFERENCIA DE PROTOCOLOS (O2)                          */}
      {/* ==================================================================== */}
      {activeTab === 'protocol_ref' && (
        <Panel title="Comparativa y Guía de Protocolos Admitidos" subtitle="Especificaciones de comunicación soportadas (UI.md §O2)">
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--iot-surface-border)] text-[var(--iot-ink-secondary)] font-semibold">
                  <th className="py-2.5 px-3">Protocolo</th>
                  <th className="py-2.5 px-3">Capa Transporte</th>
                  <th className="py-2.5 px-3">Casos de Uso Ideales</th>
                  <th className="py-2.5 px-3">Ventajas Clave</th>
                  <th className="py-2.5 px-3">Soporte Comandos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--iot-surface-border)] text-[var(--iot-ink-primary)]">
                <tr>
                  <td className="py-3 px-3 font-semibold text-[var(--iot-primary)]">MQTT 5.0</td>
                  <td className="py-3 px-3 iot-mono">TCP / TLS (1883 / 8883)</td>
                  <td className="py-3 px-3">Sensores industriales, actuadores Sonoff, ESP32</td>
                  <td className="py-3 px-3">Propiedades de usuario, LWT, alias de tópicos, QoS 0/1/2</td>
                  <td className="py-3 px-3"><Badge tone="success">Bidireccional</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">MQTT 3.1.1</td>
                  <td className="py-3 px-3 iot-mono">TCP / TLS (1883 / 8883)</td>
                  <td className="py-3 px-3">Hardware legado, módulos GSM SIM800L</td>
                  <td className="py-3 px-3">Bajo consumo de memoria RAM en microcontroladores</td>
                  <td className="py-3 px-3"><Badge tone="success">Bidireccional</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">TCP Socket GPS</td>
                  <td className="py-3 px-3 iot-mono">TCP Raw (5050)</td>
                  <td className="py-3 px-3">Rastreadores vehiculares SEEWORLD R12L-F, Queclink</td>
                  <td className="py-3 px-3">Tráfico ultra compacto en bytes binarios con CRC16</td>
                  <td className="py-3 px-3"><Badge tone="accent">Comandos SMS/TCP</Badge></td>
                </tr>
                <tr>
                  <td className="py-3 px-3 font-semibold">HTTP / REST Webhook</td>
                  <td className="py-3 px-3 iot-mono">HTTP/HTTPS (443)</td>
                  <td className="py-3 px-3">Gateways LoRaWAN TTN, ERP SAP, Webhooks externos</td>
                  <td className="py-3 px-3">Fácil integración sin mantener sockets de conexión abiertos</td>
                  <td className="py-3 px-3"><Badge tone="neutral">Unidireccional</Badge></td>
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
