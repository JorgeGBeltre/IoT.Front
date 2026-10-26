import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { useUiStore } from '../../shared/store/uiStore';
import { useAuthStore } from '../../shared/store/authStore';
import { FleetMap } from '../../components/FleetMap';
import { ActuatorsDashboard } from '../../components/ActuatorsDashboard';
import { SonoffSwitchCard } from '../../components/SonoffSwitchCard';
import {
  LayoutDashboard,
  Map,
  Sliders,
  Activity,
  AlertTriangle,
  Zap,
  Power,
  TrendingUp,
  Radio,
  CheckCircle2,
  Plus,
  Terminal,
  ArrowRight,
  Clock,
  ShieldAlert,
  Cpu,
  Navigation,
  Compass
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Switch,
  cn
} from '../../shared/ui';
import { Link } from 'react-router-dom';
import { apiClient } from '../../shared/api/client';
import { describeConnectivity } from '../../shared/presentation/connectivity';

export const DashboardPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions, alerts, isConnected } = useRealtimeStore();
  const { activeCategory, setActiveCategory, openTelemetryDrawer } = useUiStore();
  const { currentTenantId, user } = useAuthStore();

  const [activeView, setActiveView] = useState<'overview' | 'actuators'>('overview');
  const [switchStates, setSwitchStates] = useState<Record<string, boolean>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Filter devices based on category
  const filteredDevices = devices.filter((d) => {
    if (activeCategory === 'all') return true;
    const caps = (d.capabilities || []).map((c) => c.toLowerCase());
    if (activeCategory === 'moving') return d.operationalStatus === 'Online' || d.operationalStatus === 'Moving';
    if (activeCategory === 'glp') return caps.some((c) => c.includes('level') || c.includes('pressure'));
    if (activeCategory === 'switches') return caps.some((c) => c.includes('switch') || c.includes('relay'));
    return true;
  });

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) || devices[0];
  const selectedPosition = selectedDeviceId ? positions[selectedDeviceId] : null;

  // Relay devices for direct Sonoff quick switch controls
  const relayDevices = devices.filter((d) =>
    (d.capabilities || []).some((c) => c.toLowerCase().includes('relay') || c.toLowerCase().includes('switch'))
  );

  const handleToggleSwitch = async (deviceId: string) => {
    setTogglingId(deviceId);
    const nextState = !switchStates[deviceId];
    setSwitchStates((prev) => ({ ...prev, [deviceId]: nextState }));

    try {
      await apiClient.post(`/devices/${deviceId}/commands`, {
        commandName: 'SET_POWER',
        arguments: { state: nextState ? 'ON' : 'OFF', channel: 1 },
        payloadJson: JSON.stringify({ state: nextState ? 'ON' : 'OFF' }),
        allowOfflineQueueing: false
      });
    } catch {
      // rollback on error
      setSwitchStates((prev) => ({ ...prev, [deviceId]: !nextState }));
    } finally {
      setTogglingId(null);
    }
  };

  const onlineCount = devices.filter((d) => d.operationalStatus === 'Online' || d.operationalStatus === 'Moving').length;
  const offlineCount = devices.filter((d) => d.operationalStatus === 'Offline').length;
  const inAlertCount = devices.filter((d) => d.operationalStatus === 'InAlert' || d.operationalStatus === 'Error').length;
  const criticalAlerts = alerts.filter((a) => a.severity === 'critical').length;
  const warningAlerts = alerts.filter((a) => a.severity === 'warning').length;
  const activePositionFeeds = Object.keys(positions).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Control & Panorama Operativo"
        subtitle={`Supervisión integral de telemetría, conmutadores en tiempo real y activos GPS para ${user?.fullName || 'la Organización'}.`}
        icon={LayoutDashboard}
        actions={
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full border border-[var(--iot-border)] bg-[var(--iot-surface)] px-3 py-1 text-xs text-[var(--iot-text-secondary)]">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  isConnected ? 'bg-[var(--iot-success)] animate-pulse' : 'bg-[var(--iot-danger)]'
                )}
              />
              {isConnected ? 'Conectado en tiempo real' : 'Reconectando…'}
            </span>
            <Link to="/commands">
              <Button size="sm" variant="secondary" icon={Terminal}>
                Comandos
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Stats Ribbon */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {/* Total Devices */}
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Dispositivos Totales
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--iot-primary)]/10 text-[var(--iot-primary)]">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-text-primary)]">
              {devices.length}
            </span>
            <span className="text-xs text-[var(--iot-success)] font-medium">
              {onlineCount} en línea
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--iot-text-tertiary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--iot-success)]" />
            <span>{onlineCount} activos</span>
            <span className="mx-1">·</span>
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--iot-ink-tertiary)]" />
            <span>{offlineCount} offline</span>
          </div>
        </div>

        {/* Ingestion & Telemetry Traffic */}
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Telemetría en Vivo
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-success)]">
              {activePositionFeeds > 0 ? `${activePositionFeeds} activos` : (isConnected ? 'En espera' : 'Desconectado')}
            </span>
            <span className="text-xs text-[var(--iot-text-tertiary)] font-medium">
              {isConnected ? 'En vivo' : 'Reconectando'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--iot-text-tertiary)]">
            <span className="text-[var(--iot-success)] font-semibold">{isConnected ? 'Recepción activa' : 'Recepción en pausa'}</span>
          </div>
        </div>

        {/* Active Alerts */}
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Alertas Activas
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--iot-warning)]/10 text-[var(--iot-warning)]">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-warning)]">
              {alerts.length}
            </span>
            <Link to="/alerts" className="text-xs text-[var(--iot-primary)] font-medium hover:underline">
              Ver detalle →
            </Link>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--iot-text-tertiary)]">
            {alerts.length > 0 ? (
              <>
                <span>{criticalAlerts} crítica{criticalAlerts === 1 ? '' : 's'}</span>
                <span className="mx-1">·</span>
                <span>{warningAlerts} advertencia{warningAlerts === 1 ? '' : 's'}</span>
              </>
            ) : (
              <span>Sin alertas registradas</span>
            )}
          </div>
        </div>

        {/* Global SLA */}
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--iot-text-secondary)]">
              Disponibilidad en Vivo
            </span>
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--iot-primary)]/10 text-[var(--iot-primary)]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="iot-mono text-2xl font-bold text-[var(--iot-text-primary)]">
              {isConnected ? '100%' : '0%'}
            </span>
            <Badge tone={isConnected ? 'success' : 'warning'}>{isConnected ? 'En Línea' : 'Offline'}</Badge>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--iot-text-tertiary)]">
            <span>{isConnected ? 'Servicio en línea' : 'Servicio reconectando'}</span>
          </div>
        </div>
      </div>

      {/* Sonoff Direct Interactive Switches Strip */}
      {relayDevices.length > 0 && (
        <Panel
          title="Interruptores y Actuadores Rápidos"
          subtitle="Encendido y apagado instantáneo de tus equipos con control táctil"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relayDevices.map((dev) => (
              <SonoffSwitchCard
                key={dev.id}
                device={dev}
                isSelected={selectedDeviceId === dev.id}
                onSelect={selectDevice}
              />
            ))}
          </div>
        </Panel>
      )}

      {/* Main Content Area: Map and Active Telemetry */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Map */}
        <div className="space-y-4 lg:col-span-8">
          <Panel
            title="Mapa en Vivo de la Flota & Dispositivos"
            subtitle="Localización GPS en tiempo real con orientación y telemetría por activo"
            actions={
              <Link to="/fleet">
                <Button size="sm" variant="secondary" icon={Navigation}>
                  Módulo Flotas Completo
                </Button>
              </Link>
            }
            padded={false}
          >
            <div className="relative h-[560px] w-full bg-[var(--iot-surface-secondary)] overflow-hidden">
              <FleetMap
                devices={filteredDevices}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={(id) => selectDevice(id)}
              />
            </div>
          </Panel>
        </div>

        {/* Right: Selected Device Live Card & Incident Feed */}
        <div className="space-y-4 lg:col-span-4">
          {selectedDevice ? (
            <Panel
              title={selectedDevice.name}
              subtitle={`${selectedDevice.model || 'Universal IoT'} · ${selectedDevice.chipId}`}
              actions={
                <Badge
                  tone={
                    selectedDevice.operationalStatus === 'Moving'
                      ? 'accent'
                      : selectedDevice.operationalStatus === 'Online'
                      ? 'success'
                      : 'neutral'
                  }
                >
                  {selectedDevice.operationalStatus}
                </Badge>
              }
            >
              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Velocidad
                    </span>
                    <span className="iot-mono font-bold text-[var(--iot-text-primary)]">
                      {Math.round(
                        positions[selectedDevice.id]?.speedKph ??
                          selectedDevice.latestPosition?.speedKph ??
                          0
                      )}{' '}
                      km/h
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Batería / Voltaje
                    </span>
                    <span className="iot-mono font-bold text-[var(--iot-text-primary)]">
                      {selectedDevice.latestMetrics?.voltage ?? '12.6'} V
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Satélites GPS
                    </span>
                    <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
                      {selectedDevice.latestPosition?.satellites ?? 12} Fijo
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Conexión
                    </span>
                    <span className="font-semibold text-[var(--iot-primary)]">
                      {describeConnectivity(selectedDevice.model).label}
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <Link to={`/devices/${selectedDevice.id}`}>
                    <Button variant="primary" className="w-full" icon={Activity}>
                      Ver Ficha Operativa del Dispositivo
                    </Button>
                  </Link>
                </div>
              </div>
            </Panel>
          ) : (
            <Panel>
              <EmptyState
                icon={Activity}
                title="Sin dispositivo seleccionado"
                description="Selecciona un dispositivo en el mapa o inventario para inspeccionar sus métricas."
              />
            </Panel>
          )}

          {/* Recent Live Events & Incidents */}
          <Panel
            title="Actividad Reciente del Sistema"
            subtitle="Conexiones, desconexiones y eventos de telemetría"
          >
            {alerts.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="Sin actividad reciente"
                description="Las alertas y eventos recibidos en tiempo real aparecerán aquí."
              />
            ) : (
              <div className="space-y-3 text-xs">
                {alerts.slice(0, 6).map((a, i) => (
                  <div
                    key={a.id}
                    className={cn(
                      'flex items-start gap-2.5',
                      i > 0 && 'border-t border-[var(--iot-border)] pt-2.5'
                    )}
                  >
                    <span
                      className={cn(
                        'h-2 w-2 rounded-full mt-1 flex-shrink-0',
                        a.severity === 'critical'
                          ? 'bg-[var(--iot-danger)]'
                          : a.severity === 'warning'
                          ? 'bg-[var(--iot-warning)]'
                          : a.severity === 'info'
                          ? 'bg-[var(--iot-info)]'
                          : 'bg-[var(--iot-success)]'
                      )}
                    />
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--iot-text-primary)] block">
                        {a.deviceName || a.alertType}
                      </span>
                      <span className="text-[11px] text-[var(--iot-text-secondary)]">
                        {a.message}
                      </span>
                      <span className="block iot-mono text-[10px] text-[var(--iot-text-tertiary)] mt-0.5">
                        {a.timestamp}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
