import React from 'react';
import { Tenant } from '../types';
import { Activity, Radio, Building2, Zap, Server, MapPin, Grid, Terminal, Bluetooth, ChevronRight, Sparkles, Shield, User } from 'lucide-react';

interface HeaderProps {
  tenants: Tenant[];
  currentTenantId: string;
  onTenantChange: (tenantId: string) => void;
  isSignalRConnected: boolean;
  totalUnits: number;
  movingUnits: number;
  activeView: 'fleet' | 'devices' | 'activity';
  onViewChange: (view: 'fleet' | 'devices' | 'activity') => void;
  onOpenBleModal: () => void;
  currentUser: { username: string; email: string; fullName?: string; role?: string } | null;
  onOpenAuthModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  tenants,
  currentTenantId,
  onTenantChange,
  isSignalRConnected,
  totalUnits,
  movingUnits,
  activeView,
  onViewChange,
  onOpenBleModal,
  currentUser,
  onOpenAuthModal
}) => {
  const currentTenant = tenants.find(t => t.id === currentTenantId);

  return (
    <header className="app-header">
      {/* Brand & Breadcrumbs */}
      <div className="brand-section">
        <div className="brand-icon-wrapper">
          <Activity size={22} />
        </div>
        <div className="brand-info">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h1 className="brand-title">IoT Nexus Enterprise</h1>
            <span className="brand-badge-pro">Telemetría & Flotas</span>
          </div>
          <div className="breadcrumbs-row">
            <span className="crumb-org">{currentTenant ? currentTenant.name : 'Organización'}</span>
            <ChevronRight size={12} style={{ color: 'var(--text-dim)' }} />
            <span className="crumb-active">
              {activeView === 'fleet' ? 'Flota Vehicular & GPS' : activeView === 'devices' ? 'Salas & Actuadores' : 'Auditoría & Logs'}
            </span>
          </div>
        </div>
      </div>

      {/* Pestañas de navegación central (Flota / Actuadores / Logs) */}
      <div className="view-mode-tabs">
        <button
          className={`view-tab-btn ${activeView === 'fleet' ? 'active' : ''}`}
          onClick={() => onViewChange('fleet')}
        >
          <MapPin size={15} />
          <span>Flota GPS</span>
          <span className="tab-pill">{movingUnits}/{totalUnits}</span>
        </button>

        <button
          className={`view-tab-btn ${activeView === 'devices' ? 'active' : ''}`}
          onClick={() => onViewChange('devices')}
        >
          <Grid size={15} />
          <span>Salas & Actuadores</span>
        </button>

        <button
          className={`view-tab-btn ${activeView === 'activity' ? 'active' : ''}`}
          onClick={() => onViewChange('activity')}
        >
          <Terminal size={15} />
          <span>Auditoría & Logs</span>
        </button>
      </div>

      {/* Header Actions */}
      <div className="header-actions">
        {/* Security & Multi-Tenant Login Button */}
        <button className="btn-auth-user" onClick={onOpenAuthModal} title="Seguridad, Login y Multi-Tenancy">
          <Shield size={14} style={{ color: currentUser ? '#10B981' : '#00F2FE' }} />
          <span>{currentUser ? (currentUser.fullName || currentUser.username) : 'Seguridad & Login'}</span>
        </button>

        {/* Botón de aprovisionamiento BLE */}
        <button className="btn-ble-sync" onClick={onOpenBleModal}>
          <Bluetooth size={15} />
          <span>Vincular BLE</span>
        </button>

        {/* Multi-Tenant Switcher */}
        <div className="tenant-selector">
          <Building2 size={15} style={{ color: 'var(--cyan-primary)' }} />
          <select
            className="tenant-select"
            value={currentTenantId}
            onChange={e => onTenantChange(e.target.value)}
          >
            {tenants.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        {/* SignalR Live Connection State */}
        <div className={`status-badge ${isSignalRConnected ? 'connected' : 'disconnected'}`}>
          <div className={`pulse-dot ${isSignalRConnected ? '' : 'disconnected'}`} />
          <span>{isSignalRConnected ? 'SignalR En Vivo' : 'Reconectando...'}</span>
        </div>
      </div>

      <style>{`
        .btn-auth-user {
          display: flex;
          align-items: center;
          gap: 7px;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid rgba(0, 242, 254, 0.3);
          color: #E2E8F0;
          font-size: 0.78rem;
          font-weight: 600;
          padding: 7px 12px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .btn-auth-user:hover {
          background: rgba(0, 242, 254, 0.12);
          border-color: #00F2FE;
          color: #FFF;
          box-shadow: 0 0 14px rgba(0, 242, 254, 0.3);
        }
        .brand-badge-pro {
          font-size: 0.65rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          padding: 2px 7px;
          border-radius: 6px;
          background: linear-gradient(135deg, rgba(127, 39, 255, 0.25) 0%, rgba(0, 242, 254, 0.25) 100%);
          color: #FFF;
          border: 1px solid rgba(127, 39, 255, 0.4);
        }

        .breadcrumbs-row {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.72rem;
          margin-top: 2px;
        }

        .crumb-org {
          color: var(--text-dim);
          font-weight: 500;
        }

        .crumb-active {
          color: var(--cyan-primary);
          font-weight: 600;
        }

        .tab-pill {
          font-size: 0.65rem;
          padding: 1px 5px;
          border-radius: 999px;
          background: rgba(0, 242, 254, 0.15);
          color: #00F2FE;
          font-weight: 700;
          margin-left: 4px;
        }

        .btn-ble-sync {
          display: flex;
          align-items: center;
          gap: 7px;
          background: linear-gradient(135deg, rgba(127, 39, 255, 0.2) 0%, rgba(57, 18, 115, 0.3) 100%);
          border: 1px solid rgba(127, 39, 255, 0.4);
          color: #E2E8F0;
          font-size: 0.78rem;
          font-weight: 600;
          padding: 7px 13px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .btn-ble-sync:hover {
          background: linear-gradient(135deg, #7F27FF 0%, #391273 100%);
          color: #FFF;
          box-shadow: 0 0 16px rgba(127, 39, 255, 0.4);
          transform: translateY(-1px);
        }
      `}</style>
    </header>
  );
};
