import React, { useState } from 'react';
import { Device } from '../types';
import { Search, Navigation, Gauge, Cpu, CheckCircle2, AlertCircle, Key, Radio, Layers, Crosshair, BatteryCharging, Signal, ChevronRight, Zap } from 'lucide-react';

interface SidebarProps {
  devices: Device[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onQuickTrack?: (deviceId: string) => void;
  onOpenTelemetry?: (deviceId: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  devices,
  selectedDeviceId,
  onSelectDevice,
  searchQuery,
  onSearchChange,
  onQuickTrack,
  onOpenTelemetry
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'moving' | 'sensors' | 'actuators'>('all');

  const filteredDevices = devices.filter(d => {
    const matchesSearch =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.chipId.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (activeTab === 'moving') return d.operationalStatus === 'Moving';
    if (activeTab === 'sensors') return d.capabilities.includes('LevelTelemetry');
    if (activeTab === 'actuators') return d.capabilities.includes('Switch');

    return true;
  });

  return (
    <aside className="sidebar">
      {/* Header with Search and Grouping */}
      <div className="sidebar-header">
        <div className="sidebar-title-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} style={{ color: 'var(--cyan-primary)' }} />
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-bright)' }}>
              Lista de Unidades
            </span>
          </div>
          <span className="unit-count-badge">
            {filteredDevices.length} / {devices.length}
          </span>
        </div>

        {/* Search */}
        <div className="search-box">
          <Search size={15} style={{ color: 'var(--text-dim)' }} />
          <input
            type="text"
            className="search-input"
            placeholder="Buscar por unidad o número de serie..."
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
          />
          <kbd className="search-shortcut">⌘K</kbd>
        </div>

        {/* Filter Tabs */}
        <div className="filter-tabs">
          <button
            className={`filter-tab ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            Todos ({devices.length})
          </button>
          <button
            className={`filter-tab ${activeTab === 'moving' ? 'active' : ''}`}
            onClick={() => setActiveTab('moving')}
          >
            Móvil ({devices.filter(d => d.operationalStatus === 'Moving').length})
          </button>
          <button
            className={`filter-tab ${activeTab === 'sensors' ? 'active' : ''}`}
            onClick={() => setActiveTab('sensors')}
          >
            GLP ({devices.filter(d => d.capabilities.includes('LevelTelemetry')).length})
          </button>
          <button
            className={`filter-tab ${activeTab === 'actuators' ? 'active' : ''}`}
            onClick={() => setActiveTab('actuators')}
          >
            Relés ({devices.filter(d => d.capabilities.includes('Switch')).length})
          </button>
        </div>
      </div>

      {/* Device List */}
      <div className="device-list">
        {filteredDevices.map(device => {
          const isSelected = device.id === selectedDeviceId;
          const isMoving = device.operationalStatus === 'Moving';
          const ignitionOn = isMoving || (device.latestPosition?.speedKph ?? 0) > 0;
          const isGlp = device.capabilities.includes('LevelTelemetry');
          const isRelay = device.capabilities.includes('Switch');

          return (
            <div
              key={device.id}
              className={`device-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onSelectDevice(device.id)}
            >
              {/* Card Header */}
              <div className="device-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {/* Status Indicator */}
                  <span className={`status-pill ${isMoving ? 'moving' : 'idle'}`}>
                    <span className="dot" />
                    {isMoving ? 'En Marcha' : 'Detenido'}
                  </span>

                  {/* Indicador de ignición (ACC) */}
                  <span
                    className={`ignition-key-badge ${ignitionOn ? 'acc-on' : 'acc-off'}`}
                    title={ignitionOn ? 'ACC ON: Motor Encendido' : 'ACC OFF: Motor Apagado'}
                  >
                    <Key size={12} />
                    <span>{ignitionOn ? 'ACC ON' : 'ACC OFF'}</span>
                  </span>
                </div>

                {/* Battery & Signal (from Fligo_Web hardware specs) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-dim)', fontSize: '0.7rem' }}>
                  <Signal size={12} style={{ color: 'var(--emerald-primary)' }} />
                  <BatteryCharging size={12} style={{ color: 'var(--cyan-primary)' }} />
                </div>
              </div>

              {/* Title & Serial */}
              <div className="device-name-row">
                <h3 className="device-name">{device.name}</h3>
              </div>
              <div className="device-meta">
                <span>Serie: {device.chipId}</span>
                <span className="dot-sep">•</span>
                <span>{device.model}</span>
              </div>

              {/* Specific Sensor Data Preview */}
              {device.latestPosition && (
                <div className="telemetry-compact-row">
                  <div className="telemetry-pill">
                    <Gauge size={13} style={{ color: 'var(--cyan-primary)' }} />
                    <span>{Math.round(device.latestPosition.speedKph || 0)} km/h</span>
                  </div>
                  <div className="telemetry-pill">
                    <Navigation
                      size={13}
                      style={{
                        transform: `rotate(${device.latestPosition.heading || 0}deg)`,
                        color: 'var(--purple-light)'
                      }}
                    />
                    <span>{Math.round(device.latestPosition.heading || 0)}°</span>
                  </div>
                  {device.latestPosition.satellites != null && (
                    <div className="telemetry-pill">
                      <Radio size={13} style={{ color: 'var(--emerald-primary)' }} />
                      <span>{device.latestPosition.satellites} sat</span>
                    </div>
                  )}
                </div>
              )}

              {/* GLP Level Preview */}
              {isGlp && device.latestMetrics && (
                <div className="glp-progress-bar-container">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '3px' }}>
                    <span style={{ color: 'var(--text-dim)' }}>Nivel del tanque</span>
                    <span style={{ color: '#FBBF24', fontWeight: 700 }}>
                      {Math.round(Number(device.latestMetrics.tank_level_percentage ?? device.latestMetrics.level_pct ?? 0))}%
                    </span>
                  </div>
                  <div className="glp-progress-track">
                    <div
                      className="glp-progress-fill"
                      style={{ width: `${Math.min(100, Math.max(0, Number(device.latestMetrics.tank_level_percentage ?? device.latestMetrics.level_pct ?? 0)))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Relay Actuator Preview */}
              {isRelay && device.latestMetrics && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.72rem', background: 'rgba(255,255,255,0.03)', padding: '4px 8px', borderRadius: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-dim)' }}>
                    <Zap size={12} style={{ color: '#F59E0B' }} />
                    <span>Relé Principal:</span>
                  </div>
                  <span style={{ fontWeight: 700, color: device.latestMetrics.relay_state_1 ? 'var(--emerald-primary)' : 'var(--text-dim)' }}>
                    {device.latestMetrics.relay_state_1 ? 'ENCENDIDO' : 'APAGADO'}
                  </span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="device-card-actions">
                {onQuickTrack && device.latestPosition && (
                  <button
                    className="action-pill-btn"
                    title="Centrar en el mapa"
                    onClick={e => {
                      e.stopPropagation();
                      onQuickTrack(device.id);
                    }}
                  >
                    <Crosshair size={12} />
                    <span>Centrar</span>
                  </button>
                )}

                {onOpenTelemetry && (
                  <button
                    className="action-pill-btn primary"
                    title="Ver telemetría detallada"
                    onClick={e => {
                      e.stopPropagation();
                      onOpenTelemetry(device.id);
                    }}
                  >
                    <span>Métricas</span>
                    <ChevronRight size={12} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredDevices.length === 0 && (
          <div className="empty-state">
            <AlertCircle size={32} style={{ color: 'var(--text-dim)', marginBottom: '8px' }} />
            <p>No se encontraron unidades para los filtros aplicados</p>
          </div>
        )}
      </div>

      <style>{`
        .sidebar-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .unit-count-badge {
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--cyan-primary);
          background: rgba(0, 242, 254, 0.1);
          padding: 2px 7px;
          border-radius: 999px;
          border: 1px solid rgba(0, 242, 254, 0.2);
        }

        .search-shortcut {
          font-size: 0.65rem;
          padding: 2px 5px;
          border-radius: 4px;
          background: rgba(255, 255, 255, 0.08);
          color: var(--text-dim);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }

        .glp-progress-bar-container {
          margin-top: 8px;
        }

        .glp-progress-track {
          width: 100%;
          height: 5px;
          background: rgba(255, 255, 255, 0.08);
          border-radius: 999px;
          overflow: hidden;
        }

        .glp-progress-fill {
          height: 100%;
          background: linear-gradient(90deg, #F59E0B 0%, #10B981 100%);
          border-radius: 999px;
          transition: width 0.4s ease;
        }

        .device-card-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 6px;
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.05);
        }

        .action-pill-btn {
          display: flex;
          align-items: center;
          gap: 4px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.08);
          color: var(--text-dim);
          font-size: 0.72rem;
          font-weight: 600;
          padding: 4px 8px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.2s;
        }

        .action-pill-btn:hover {
          background: rgba(0, 242, 254, 0.15);
          color: var(--cyan-primary);
          border-color: rgba(0, 242, 254, 0.3);
        }

        .action-pill-btn.primary {
          background: rgba(127, 39, 255, 0.15);
          color: #C084FC;
          border-color: rgba(127, 39, 255, 0.3);
        }

        .action-pill-btn.primary:hover {
          background: #7F27FF;
          color: #FFF;
        }
      `}</style>
    </aside>
  );
};
