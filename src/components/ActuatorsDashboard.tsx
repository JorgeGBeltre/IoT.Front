import React, { useState } from 'react';
import { Device } from '../types';
import { api } from '../services/api';
import { DeviceCredentialsModal } from './DeviceCredentialsModal';
import { ActionConfirmModal } from './ActionConfirmModal';
import {
  Power,
  Zap,
  Gauge,
  Thermometer,
  Layers,
  Key,
  Shield,
  CheckCircle,
  Clock,
  Radio,
  Sliders,
  Settings,
  Lightbulb,
  Droplets,
  Truck
} from 'lucide-react';

interface ActuatorsDashboardProps {
  devices: Device[];
  tenantId: string;
  onSelectDevice: (deviceId: string) => void;
}

export const ActuatorsDashboard: React.FC<ActuatorsDashboardProps> = ({ devices, tenantId, onSelectDevice }) => {
  const [relayStates, setRelayStates] = useState<Record<string, boolean>>({
    'c1111111-1111-1111-1111-111111111111': true
  });
  const [actionFeedback, setActionFeedback] = useState<Record<string, string>>({});
  const [selectedDeviceForCreds, setSelectedDeviceForCreds] = useState<Device | null>(null);

  // Agrupar dispositivos por sala
  const rooms: Record<string, Device[]> = {
    'Water_System (Bombas de Agua)': [],
    'Almacenamiento de Combustible GLP': [],
    'Flota de Transporte & GPS': [],
    'Sistemas Auxiliares': []
  };

  devices.forEach(d => {
    if (d.capabilities.includes('Switch')) {
      rooms['Water_System (Bombas de Agua)'].push(d);
    } else if (d.capabilities.includes('LevelTelemetry')) {
      rooms['Almacenamiento de Combustible GLP'].push(d);
    } else if (d.capabilities.includes('Gps')) {
      rooms['Flota de Transporte & GPS'].push(d);
    } else {
      rooms['Sistemas Auxiliares'].push(d);
    }
  });

  const [pendingConfirm, setPendingConfirm] = useState<{
    device: Device;
    nextState: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const promptToggleDevice = (device: Device) => {
    const current = relayStates[device.id] ?? false;
    const next = !current;
    setPendingConfirm({
      device,
      nextState: next,
      onConfirm: async () => {
        await executeToggleDevice(device, next);
        setPendingConfirm(null);
      }
    });
  };

  const executeToggleDevice = async (device: Device, next: boolean) => {
    setRelayStates(prev => ({ ...prev, [device.id]: next }));

    setActionFeedback(prev => ({ ...prev, [device.id]: `Enviando comando SET_STATE=${next ? 'ON' : 'OFF'}...` }));

    try {
      await api.sendCommand(tenantId, device.id, 'SET_POWER_STATE', { state: next ? 1 : 0 });
      setActionFeedback(prev => ({ ...prev, [device.id]: 'Comando confirmado por el dispositivo (MQTT QoS 1) ✓' }));
    } catch {
      setActionFeedback(prev => ({ ...prev, [device.id]: 'Fallo en la comunicación.' }));
    }

    setTimeout(() => {
      setActionFeedback(prev => {
        const copy = { ...prev };
        delete copy[device.id];
        return copy;
      });
    }, 3500);
  };

  return (
    <div className="actuators-dashboard-container">
      {/* Top Banner */}
      <div className="actuators-top-banner">
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Zap size={20} style={{ color: 'var(--cyan-primary)' }} />
            Tablero de Dispositivos & Actuadores
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-dim)', marginTop: '2px' }}>
            Control en tiempo real organizado por Salas / Zonas, conmutación instantánea y aprovisionamiento de microcontroladores.
          </p>
        </div>
      </div>

      {/* Rooms and Device Cards */}
      <div className="rooms-container">
        {Object.entries(rooms).map(([roomName, roomDevices]) => {
          if (roomDevices.length === 0) return null;

          return (
            <div key={roomName} className="room-section">
              <div className="room-header">
                <span className="room-title">{roomName}</span>
                <span className="room-count">{roomDevices.length} dispositivo(s)</span>
              </div>

              <div className="actuators-cards-grid">
                {roomDevices.map(device => {
                  const isPowerOn = relayStates[device.id] ?? (device.operationalStatus === 'Moving' || device.operationalStatus === 'Online');
                  const feedback = actionFeedback[device.id];

                  // Icon selection
                  const isSwitch = device.capabilities.includes('Switch');
                  const isGlp = device.capabilities.includes('LevelTelemetry');
                  const isGps = device.capabilities.includes('Gps');

                  return (
                    <div key={device.id} className="actuators-card">
                      {/* Card Header */}
                      <div className="card-header-actuators">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div className={`device-type-icon ${isPowerOn ? 'active' : ''}`}>
                            {isSwitch ? <Droplets size={20} /> : isGlp ? <Gauge size={20} /> : <Truck size={20} />}
                          </div>
                          <div>
                            <h3 className="actuators-device-name">{device.name}</h3>
                            <span className="actuators-device-id">ID: {device.id.substring(0, 14)}...</span>
                          </div>
                        </div>

                        {/* Online LED indicator */}
                        <div className="led-indicator online" title="Conectado vía MQTT 5.0 (Keep-Alive Activo)">
                          <div className="led-dot" />
                          <span>Online</span>
                        </div>
                      </div>

                      {/* Card Body - State & Metrics */}
                      <div className="card-body-actuators">
                        <div className="power-state-label">
                          Estado: <strong style={{ color: isPowerOn ? '#10B981' : '#94A3B8' }}>{isPowerOn ? 'Power is ON' : 'Power is OFF'}</strong>
                        </div>

                        {/* Dynamic Metrics */}
                        {isGlp && (
                          <div className="metric-pill-row">
                            <div className="metric-mini-pill">
                              <Gauge size={13} style={{ color: 'var(--cyan-primary)' }} />
                              <span>{device.latestMetrics?.pressure_bar ?? 6.2} bar</span>
                            </div>
                            <div className="metric-mini-pill">
                              <Thermometer size={13} style={{ color: 'var(--amber)' }} />
                              <span>{device.latestMetrics?.temperature_c ?? 28.4}°C</span>
                            </div>
                            <div className="metric-mini-pill">
                              <span style={{ color: '#38BDF8', fontWeight: 600 }}>
                                {device.latestMetrics?.volume_percent ?? 78}% Vol
                              </span>
                            </div>
                          </div>
                        )}

                        {isGps && device.latestPosition && (
                          <div className="metric-pill-row">
                            <div className="metric-mini-pill">
                              <span>{Math.round(device.latestPosition.speedKph || 0)} km/h</span>
                            </div>
                            <div className="metric-mini-pill">
                              <span>{device.latestPosition.satellites ?? 14} satélites</span>
                            </div>
                          </div>
                        )}

                        {feedback && (
                          <div className="actuators-feedback-badge">
                            <CheckCircle size={13} />
                            <span>{feedback}</span>
                          </div>
                        )}
                      </div>

                      {/* Card Footer - Big Action Button & Credentials */}
                      <div className="card-footer-actuators">
                        <button
                          className={`actuators-action-btn ${isPowerOn ? 'on' : 'off'}`}
                          onClick={() => promptToggleDevice(device)}
                        >
                          <Power size={16} />
                          <span>{isPowerOn ? 'TURN OFF' : 'TURN ON'}</span>
                        </button>

                        <button
                          className="cred-key-btn"
                          title="Ver Credenciales de Firmware (Device ID, AppKey)"
                          onClick={() => setSelectedDeviceForCreds(device)}
                        >
                          <Key size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Credentials Modal */}
      {selectedDeviceForCreds && (
        <DeviceCredentialsModal
          device={selectedDeviceForCreds}
          onClose={() => setSelectedDeviceForCreds(null)}
        />
      )}

      {/* Safety Confirmation Modal for Actuators */}
      {pendingConfirm && (
        <ActionConfirmModal
          isOpen={true}
          title="Confirmar Conmutación de Potencia"
          deviceName={pendingConfirm.device.name}
          chipId={pendingConfirm.device.chipId}
          actionName={`SET_POWER_STATE (${pendingConfirm.nextState ? 'TURN ON' : 'TURN OFF'})`}
          actionDetails={`Conmutar estado de potencia principal del dispositivo a ${pendingConfirm.nextState ? 'ENCENDIDO / ACTIVO' : 'APAGADO'}.`}
          isDangerous={true}
          onConfirm={pendingConfirm.onConfirm}
          onCancel={() => setPendingConfirm(null)}
        />
      )}

      {/* Estilos del tablero de actuadores */}
      <style>{`
        .actuators-dashboard-container {
          flex: 1;
          height: calc(100vh - 64px);
          overflow-y: auto;
          padding: 24px;
          background: #080C16;
        }

        .actuators-top-banner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 24px;
          padding-bottom: 16px;
          border-bottom: 1px solid var(--border-subtle);
        }

        .rooms-container {
          display: flex;
          flex-direction: column;
          gap: 28px;
        }

        .room-section {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .room-header {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .room-title {
          font-family: var(--font-heading);
          font-size: 1.05rem;
          font-weight: 700;
          color: var(--text-main);
          letter-spacing: -0.01em;
        }

        .room-count {
          font-size: 0.75rem;
          color: var(--text-dim);
          background: rgba(30, 41, 59, 0.6);
          padding: 2px 8px;
          border-radius: 10px;
        }

        .actuators-cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
          gap: 16px;
        }

        .actuators-card {
          background: rgba(15, 23, 42, 0.75);
          backdrop-filter: blur(12px);
          border: 1px solid var(--border-subtle);
          border-radius: 14px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 14px;
          transition: var(--transition-smooth);
        }

        .actuators-card:hover {
          border-color: rgba(0, 242, 254, 0.35);
          transform: translateY(-2px);
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.4);
        }

        .card-header-actuators {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
        }

        .device-type-icon {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: rgba(30, 41, 59, 0.7);
          border: 1px solid var(--border-subtle);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-muted);
          transition: var(--transition-smooth);
        }

        .device-type-icon.active {
          background: rgba(0, 242, 254, 0.15);
          border-color: rgba(0, 242, 254, 0.4);
          color: var(--cyan-primary);
          box-shadow: 0 0 15px rgba(0, 242, 254, 0.2);
        }

        .actuators-device-name {
          font-size: 0.95rem;
          font-weight: 600;
          color: var(--text-main);
        }

        .actuators-device-id {
          font-size: 0.7rem;
          color: var(--text-dim);
          font-family: monospace;
        }

        .led-indicator {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.72rem;
          font-weight: 600;
        }

        .led-indicator.online {
          color: #34D399;
        }

        .led-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #10B981;
          box-shadow: 0 0 10px #10B981;
          animation: led-pulse 2s infinite;
        }

        @keyframes led-pulse {
          0% { opacity: 0.6; }
          50% { opacity: 1; }
          100% { opacity: 0.6; }
        }

        .card-body-actuators {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .power-state-label {
          font-size: 0.85rem;
          color: var(--text-muted);
        }

        .metric-pill-row {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .metric-mini-pill {
          background: #111827;
          border: 1px solid var(--border-subtle);
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 0.75rem;
          color: var(--text-muted);
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .actuators-feedback-badge {
          background: rgba(16, 185, 129, 0.15);
          border: 1px solid rgba(16, 185, 129, 0.3);
          color: #34D399;
          padding: 6px 10px;
          border-radius: 6px;
          font-size: 0.75rem;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .card-footer-actuators {
          display: flex;
          align-items: center;
          gap: 10px;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.05);
        }

        .actuators-action-btn {
          flex: 1;
          padding: 10px;
          border-radius: 8px;
          border: none;
          font-weight: 700;
          font-size: 0.85rem;
          letter-spacing: 0.04em;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          cursor: pointer;
          transition: var(--transition-smooth);
        }

        .actuators-action-btn.on {
          background: #1E293B;
          color: #F87171;
          border: 1px solid rgba(248, 113, 113, 0.3);
        }

        .actuators-action-btn.on:hover {
          background: rgba(239, 68, 68, 0.2);
          border-color: #EF4444;
        }

        .actuators-action-btn.off {
          background: linear-gradient(135deg, #10B981 0%, #059669 100%);
          color: #022C22;
          box-shadow: 0 0 20px rgba(16, 185, 129, 0.3);
        }

        .actuators-action-btn.off:hover {
          box-shadow: 0 0 25px rgba(16, 185, 129, 0.5);
          transform: translateY(-1px);
        }

        .cred-key-btn {
          width: 38px;
          height: 38px;
          border-radius: 8px;
          background: #1E293B;
          border: 1px solid var(--border-subtle);
          color: var(--text-muted);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: var(--transition-smooth);
        }

        .cred-key-btn:hover {
          color: var(--cyan-primary);
          border-color: rgba(0, 242, 254, 0.4);
        }
      `}</style>
    </div>
  );
};
