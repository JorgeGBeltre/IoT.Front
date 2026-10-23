import React, { useMemo } from 'react';
import { Navigation, Activity, Gauge, Zap, Wifi } from 'lucide-react';
import { Device } from '../types';
import { StatCard } from '../shared/ui';

interface KpiStatsBarProps {
  devices: Device[];
  isSignalRConnected: boolean;
  activeCategory?: string;
  onFilterCategory?: (category: string) => void;
}

/**
 * KPIs sobrios derivados exclusivamente del store — sin valores demo hardcoded.
 * Si un métrica no tiene datos reales suficientes, muestra "—" en vez de inventar.
 */
export const KpiStatsBar: React.FC<KpiStatsBarProps> = ({
  devices,
  isSignalRConnected,
  activeCategory = 'all',
  onFilterCategory
}) => {
  const stats = useMemo(() => {
    const online = devices.filter((d) => d.operationalStatus === 'Online').length;
    const moving = devices.filter((d) => d.operationalStatus === 'Moving' || d.operationalStatus === 'Online').length;

    const glpDevices = devices.filter((d) => d.capabilities?.includes('LevelTelemetry'));
    const glpSamples = glpDevices
      .map((d) => Number(d.latestMetrics?.tank_level_percentage ?? d.latestMetrics?.volume_percent))
      .filter((v) => Number.isFinite(v)) as number[];
    const avgGlp = glpSamples.length > 0
      ? Math.round(glpSamples.reduce((a, b) => a + b, 0) / glpSamples.length)
      : null;

    const switches = devices.filter((d) => d.capabilities?.includes('Switch'));
    const switchesOn = switches.filter((d) => Boolean(d.latestMetrics?.relay_state_1)).length;

    return {
      total: devices.length,
      online,
      moving,
      glpCount: glpDevices.length,
      avgGlp,
      switches: switches.length,
      switchesOn
    };
  }, [devices]);

  const onlinePct = stats.total > 0 ? Math.round((stats.online / stats.total) * 100) : 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <StatCard
        label="Flota"
        value={stats.total}
        hint={stats.total > 0 ? `${stats.online} activos · ${onlinePct}%` : 'Sin dispositivos'}
        icon={Navigation}
        active={activeCategory === 'all'}
        onClick={onFilterCategory ? () => onFilterCategory('all') : undefined}
      />
      <StatCard
        label="En movimiento"
        value={stats.moving}
        hint={stats.moving > 0 ? 'Reportando posición activa' : 'Flota en reposo'}
        icon={Gauge}
        active={activeCategory === 'moving'}
        onClick={onFilterCategory ? () => onFilterCategory('moving') : undefined}
      />
      <StatCard
        label="Nivel GLP promedio"
        value={stats.avgGlp !== null ? `${stats.avgGlp}` : '—'}
        unit={stats.avgGlp !== null ? '%' : undefined}
        hint={stats.glpCount > 0 ? `${stats.glpCount} tanques instrumentados` : 'Sin tanques'}
        icon={Activity}
        tone={stats.avgGlp !== null && stats.avgGlp < 30 ? 'warning' : 'default'}
        active={activeCategory === 'glp'}
        onClick={onFilterCategory ? () => onFilterCategory('glp') : undefined}
      />
      <StatCard
        label="Actuadores"
        value={stats.switches > 0 ? `${stats.switchesOn}/${stats.switches}` : '—'}
        hint={stats.switches > 0 ? `${stats.switchesOn} relés encendidos` : 'Sin actuadores'}
        icon={Zap}
        active={activeCategory === 'switches'}
        onClick={onFilterCategory ? () => onFilterCategory('switches') : undefined}
      />
      <StatCard
        label="Pipeline"
        value={isSignalRConnected ? 'En vivo' : 'Reconectando'}
        hint={isSignalRConnected ? 'Suscripción SignalR activa' : 'Degradado a polling'}
        icon={Wifi}
        tone={isSignalRConnected ? 'success' : 'warning'}
      />
    </div>
  );
};
