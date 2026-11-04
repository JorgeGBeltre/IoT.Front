import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { useUiStore } from '../../shared/store/uiStore';
import { useAuthStore } from '../../shared/store/authStore';
import { FleetMap } from '../../components/FleetMap';
import { SwitchControlCard } from '../../components/SwitchControlCard';
import { mapSwitchChannels } from '../../shared/mappers/switchChannelMapper';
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
  LiveDot,
  LiveSignal,
  PageHeader,
  Panel,
  StatCard,
  StatusDot,
  Switch,
  cn
} from '../../shared/ui';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient } from '../../shared/api/client';
import { describeConnectivity } from '../../shared/presentation/connectivity';

export const DashboardPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions, alerts, isConnected } = useRealtimeStore();
  const { activeCategory, setActiveCategory, openTelemetryDrawer } = useUiStore();
  const { currentTenantId, user } = useAuthStore();
  const navigate = useNavigate();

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

  // Relay devices for direct quick switch controls
  const relayDevices = devices.filter((d) =>
    (d.capabilities || []).some((c) => c.toLowerCase().includes('relay') || c.toLowerCase().includes('switch'))
  );

  const handleToggleSwitch = async (deviceId: string) => {
    setTogglingId(deviceId);
    const targetDev = devices.find((d) => d.id === deviceId);
    const current =
      switchStates[deviceId] ??
      (targetDev ? (mapSwitchChannels(targetDev).channels[0]?.state ?? false) : false);
    const nextState = !current;
    setSwitchStates((prev) => ({ ...prev, [deviceId]: nextState }));

    try {
      await apiClient.post(`/devices/${deviceId}/commands`, {
        commandName: 'SET_POWER',
        arguments: { state: nextState ? 'ON' : 'OFF', channel: 1 },
        payloadJson: JSON.stringify({ channel: 1, state: nextState ? 'ON' : 'OFF' }),
        allowOfflineQueueing: false
      });
    } catch {
      // rollback on error
      setSwitchStates((prev) => ({ ...prev, [deviceId]: current }));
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
        title="Panorama operativo"
        subtitle={`Supervisión integral de telemetría, conmutadores en tiempo real y activos GPS para ${user?.fullName || 'la Organización'}.`}
        icon={LayoutDashboard}
        actions={
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 py-1">
              {isConnected ? (
                <LiveDot label="Conectado en tiempo real" />
              ) : (
                <StatusDot tone="error" label="Reconectando…" />
              )}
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
        <StatCard
          label="Dispositivos Totales"
          value={devices.length}
          icon={Cpu}
          hint={`${onlineCount} en línea, ${offlineCount} fuera de línea`}
        />
        <StatCard
          label="Telemetría en Vivo"
          value={activePositionFeeds > 0 ? activePositionFeeds : isConnected ? 'En espera' : 'Desconectado'}
          unit={activePositionFeeds > 0 ? 'activos' : undefined}
          icon={Activity}
          tone="success"
          hint={isConnected ? 'Recepción activa' : 'Recepción en pausa'}
        />
        <StatCard
          label="Alertas Activas"
          value={alerts.length}
          icon={AlertTriangle}
          tone="warning"
          onClick={() => navigate('/alerts')}
          hint={
            alerts.length > 0
              ? `${criticalAlerts} crítica${criticalAlerts === 1 ? '' : 's'}, ${warningAlerts} advertencia${warningAlerts === 1 ? '' : 's'}`
              : 'Sin alertas registradas'
          }
        />
        <StatCard
          label="Disponibilidad en Vivo"
          value={isConnected ? '100' : '0'}
          unit="%"
          icon={CheckCircle2}
          tone={isConnected ? 'success' : 'warning'}
          hint={isConnected ? 'Servicio en línea' : 'Servicio reconectando'}
        />
      </div>

      {/* Direct Interactive Switches Strip */}
      {relayDevices.length > 0 && (
        <Panel
          title="Interruptores y Actuadores Rápidos"
          subtitle="Encendido y apagado instantáneo de tus equipos con control táctil"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {relayDevices.map((dev) => (
              <SwitchControlCard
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
            tone="hero"
            actions={
              <div className="flex items-center gap-3">
                {isConnected && <LiveSignal />}
                <Link to="/fleet">
                  <Button size="sm" variant="secondary" icon={Navigation}>
                    Módulo Flotas Completo
                  </Button>
                </Link>
              </div>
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
              subtitle={selectedDevice.model || 'Universal IoT'}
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
                <div className="iot-mono text-[11px] text-[var(--iot-ink-secondary)]">
                  {selectedDevice.chipId}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Velocidad
                    </span>
                    <span className="iot-tabnum font-bold text-[var(--iot-text-primary)]">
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
                    <span className="iot-tabnum font-bold text-[var(--iot-text-primary)]">
                      {selectedDevice.latestMetrics?.voltage ?? '12.6'} V
                    </span>
                  </div>

                  <div className="rounded-lg border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-2.5">
                    <span className="block text-[10px] text-[var(--iot-text-secondary)]">
                      Satélites GPS
                    </span>
                    <span className="iot-tabnum font-semibold text-[var(--iot-text-primary)]">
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
