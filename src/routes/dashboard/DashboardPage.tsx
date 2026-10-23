import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { useRealtimeStore } from '../../shared/store/realtimeStore';
import { useUiStore } from '../../shared/store/uiStore';
import { useAuthStore } from '../../shared/store/authStore';
import { FleetMap } from '../../components/FleetMap';
import { ActuatorsDashboard } from '../../components/ActuatorsDashboard';
import { KpiStatsBar } from '../../components/KpiStatsBar';
import { LayoutDashboard, Map, Sliders, Activity, AlertTriangle } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  StatusDot,
  cn
} from '../../shared/ui';

export const DashboardPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const { positions, alerts, isConnected } = useRealtimeStore();
  const { activeCategory, setActiveCategory, openTelemetryDrawer } = useUiStore();
  const { currentTenantId } = useAuthStore();

  const [activeView, setActiveView] = useState<'map' | 'actuators'>('map');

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

  // Helper: pintar métrica real o "—" (nunca un hardcoded)
  const fmt = (val: unknown, suffix = ''): string => {
    if (val === null || val === undefined || val === '') return '—';
    const n = Number(val);
    return Number.isFinite(n) ? `${n}${suffix}` : '—';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panorama de la flota"
        subtitle="Supervisión en tiempo real de dispositivos, telemetría y actuadores de la organización activa."
        icon={LayoutDashboard}
      />

      {/* KPI row */}
      <KpiStatsBar
        devices={devices}
        isSignalRConnected={isConnected}
        activeCategory={activeCategory}
        onFilterCategory={setActiveCategory}
      />

      {/* View toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex overflow-hidden rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]">
          <button
            onClick={() => setActiveView('map')}
            className={cn(
              'flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeView === 'map'
                ? 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)]'
                : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]/50'
            )}
          >
            <Map className="h-3.5 w-3.5" />
            Mapa de flota
          </button>
          <button
            onClick={() => setActiveView('actuators')}
            className={cn(
              'flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium transition-colors',
              activeView === 'actuators'
                ? 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)]'
                : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]/50'
            )}
          >
            <Sliders className="h-3.5 w-3.5" />
            Actuadores
          </button>
        </div>
        {activeView === 'map' && (
          <div className="text-xs text-[var(--iot-ink-secondary)]">
            Mostrando {filteredDevices.length} de {devices.length} dispositivos
          </div>
        )}
      </div>

      {activeView === 'map' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
          {/* Map */}
          <Panel padded={false} className="lg:col-span-3">
            <div className="h-[560px] overflow-hidden rounded-lg">
              <FleetMap
                devices={filteredDevices}
                selectedDeviceId={selectedDeviceId}
                onSelectDevice={(id) => selectDevice(id)}
              />
            </div>
          </Panel>

          {/* Side panel */}
          <div className="flex flex-col gap-5">
            {selectedDevice ? (
              <Panel
                title={selectedDevice.name}
                subtitle={`${selectedDevice.model} · ${selectedDevice.manufacturer}`}
                actions={
                  <StatusDot
                    tone={selectedDevice.operationalStatus === 'Online' ? 'online' : 'offline'}
                    label={selectedDevice.operationalStatus}
                  />
                }
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--iot-surface-border)] pb-2 text-xs">
                    <span className="text-[var(--iot-ink-secondary)]">Chip ID</span>
                    <span className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">
                      {selectedDevice.chipId}
                    </span>
                  </div>

                  <dl className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-[var(--iot-ink-secondary)]">Voltaje batería</dt>
                      <dd className="iot-mono text-[var(--iot-ink-primary)]">
                        {fmt(selectedDevice.latestMetrics?.voltage ?? selectedDevice.latestMetrics?.battery_v, ' V')}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[var(--iot-ink-secondary)]">Velocidad</dt>
                      <dd className="iot-mono text-[var(--iot-ink-primary)]">
                        {fmt(selectedPosition?.speed ?? selectedDevice.latestMetrics?.speed, ' km/h')}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[var(--iot-ink-secondary)]">Satélites GPS</dt>
                      <dd className="iot-mono text-[var(--iot-ink-primary)]">
                        {fmt(selectedPosition?.satellites ?? selectedDevice.latestMetrics?.satellites)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[var(--iot-ink-secondary)]">Presión</dt>
                      <dd className="iot-mono text-[var(--iot-ink-primary)]">
                        {fmt(selectedDevice.latestMetrics?.pressure_bar, ' bar')}
                      </dd>
                    </div>
                  </dl>

                  <Button
                    variant="primary"
                    size="md"
                    icon={Activity}
                    onClick={() => openTelemetryDrawer(selectedDevice.id)}
                    className="w-full"
                  >
                    Ver telemetría completa
                  </Button>
                </div>
              </Panel>
            ) : (
              <Panel>
                <EmptyState
                  icon={Activity}
                  title="Sin dispositivo seleccionado"
                  description="Selecciona un dispositivo del mapa o del inventario para inspeccionar su telemetría."
                />
              </Panel>
            )}

            {alerts.length > 0 && (
              <Panel title="Alerta reciente" actions={<Badge tone="warning">Último evento</Badge>}>
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--iot-warning)]" />
                  <div className="flex flex-col gap-0.5">
                    <p className="text-xs text-[var(--iot-ink-primary)]">{alerts[0].message}</p>
                    <span className="text-[11px] text-[var(--iot-ink-tertiary)]">{alerts[0].timestamp}</span>
                  </div>
                </div>
              </Panel>
            )}
          </div>
        </div>
      ) : (
        <ActuatorsDashboard
          devices={devices}
          tenantId={currentTenantId}
          onSelectDevice={(devId) => openTelemetryDrawer(devId)}
        />
      )}
    </div>
  );
};
