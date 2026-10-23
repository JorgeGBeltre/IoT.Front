import React, { useEffect } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Activity,
  Terminal,
  Bell,
  FileCode,
  Network,
  History,
  ShieldCheck,
  Users,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Radio,
  Layers,
  Wifi,
  WifiOff
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useUiStore } from '../shared/store/uiStore';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { api } from '../services/api';
import { signalRService } from '../services/signalr';
import { TelemetryDrawer } from '../components/TelemetryDrawer';
import { BleProvisioningModal } from '../components/BleProvisioningModal';
import { DeviceCredentialsModal } from '../components/DeviceCredentialsModal';
import { RegisterDeviceModal } from '../components/RegisterDeviceModal';
import { ThemeToggle } from '../components/ui/theme-toggle';
import { cn } from '../shared/ui';

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Dispositivos', icon: Cpu },
  { to: '/telemetry', label: 'Telemetría', icon: Activity },
  { to: '/commands', label: 'Comandos', icon: Terminal },
  { to: '/events', label: 'Eventos', icon: Bell },
  { to: '/history', label: 'Historial', icon: History },
  { to: '/profiles', label: 'Perfiles', icon: FileCode },
  { to: '/brokers', label: 'Brokers', icon: Network },
  { to: '/diagnostics', label: 'Diagnóstico', icon: Radio },
  { to: '/users', label: 'Usuarios', icon: Users },
  { to: '/audit', label: 'Auditoría', icon: ShieldCheck },
  { to: '/settings', label: 'Configuración', icon: Settings }
];

export const RootLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const { user, currentTenantId, tenants, setTenants, logout } = useAuthStore();
  const {
    sidebarCollapsed,
    toggleSidebar,
    isBleModalOpen,
    setBleModalOpen,
    isCredentialsModalOpen,
    setCredentialsModalOpen,
    isRegisterDeviceModalOpen,
    setRegisterDeviceModalOpen,
    isTelemetryDrawerOpen,
    closeTelemetryDrawer,
    selectedDeviceIdForDrawer
  } = useUiStore();


  const { isConnected } = useRealtimeStore();
  const { devices, setDevices, selectDevice, selectedDeviceId } = useDeviceStore();

  // Cargar tenants permitidos al usuario (del backend, no hardcoded)
  useEffect(() => {
    let isMounted = true;
    if (tenants.length === 0) {
      api.getTenants().then((loaded) => {
        if (isMounted) setTenants(loaded);
      });
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Cargar dispositivos
  useEffect(() => {
    let isMounted = true;
    if (!currentTenantId) return;
    api.getDevices(currentTenantId).then((devs) => {
      if (!isMounted) return;
      setDevices(devs);
      if (devs.length > 0 && !selectedDeviceId) selectDevice(devs[0].id);
    });
    signalRService.connect(currentTenantId);
    return () => {
      isMounted = false;
    };
  }, [currentTenantId]);

  const currentTenant = tenants.find((t) => t.id === currentTenantId);
  const userInitial =
    user?.fullName?.charAt(0).toUpperCase() ??
    user?.email?.charAt(0).toUpperCase() ??
    user?.username?.charAt(0).toUpperCase() ??
    '?';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--iot-surface-0)] text-[var(--iot-ink-primary)]">
      {/* ================================================================== */}
      {/* SIDEBAR                                                            */}
      {/* ================================================================== */}
      <aside
        className={cn(
          'flex flex-col border-r border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] transition-[width] duration-200',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-[var(--iot-surface-border)] px-3">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-accent-300)]">
              <Layers className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-semibold text-[var(--iot-ink-primary)]">IoT Platform</span>
                <span className="truncate text-[10px] uppercase tracking-wider text-[var(--iot-ink-tertiary)]">
                  Device Management
                </span>
              </div>
            )}
          </div>
          <button
            onClick={toggleSidebar}
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
            title={sidebarCollapsed ? 'Expandir' : 'Colapsar'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/dashboard'}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors',
                        isActive
                          ? 'bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)]'
                          : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]/70 hover:text-[var(--iot-ink-primary)]'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="border-t border-[var(--iot-surface-border)] p-2">
          <button
            onClick={handleLogout}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]',
              sidebarCollapsed && 'justify-center'
            )}
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
            {!sidebarCollapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* ================================================================== */}
      {/* MAIN                                                               */}
      {/* ================================================================== */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="flex h-14 flex-shrink-0 items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-6">
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-medium text-[var(--iot-ink-primary)]">
              {currentTenant?.name ?? 'Sin tenant'}
            </span>
            <span className="truncate text-[11px] text-[var(--iot-ink-tertiary)]">
              {devices.length} {devices.length === 1 ? 'dispositivo registrado' : 'dispositivos registrados'}
              {currentTenant?.code && (
                <>
                  {' · '}
                  <span className="iot-mono">{currentTenant.code}</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Theme toggle: Claro, Oscuro, Sistema (patrón Ecf.Front) */}
            <ThemeToggle />

            {/* Realtime indicator — honesto, sin pulsos neón */}
            <div
              className={cn(
                'flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px]',
                isConnected
                  ? 'border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]'
                  : 'border-[color:var(--iot-warning)]/30 bg-[color:var(--iot-warning)]/10 text-[var(--iot-warning)]'
              )}
              title={isConnected ? 'Suscripción SignalR activa' : 'SignalR desconectado — datos en polling'}
            >
              {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span>{isConnected ? 'En vivo' : 'Reconectando'}</span>
            </div>

            {/* User identity (desde claim JWT — no editable aquí) */}
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-xs font-semibold text-[var(--iot-ink-primary)]">
                {userInitial}
              </div>
              <div className="hidden flex-col leading-tight sm:flex">
                <span className="text-xs font-medium text-[var(--iot-ink-primary)]">
                  {user?.fullName ?? user?.username ?? user?.email ?? 'Sesión'}
                </span>
                <span className="text-[10px] uppercase tracking-wide text-[var(--iot-ink-tertiary)]">
                  {user?.role ?? '—'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto bg-[var(--iot-surface-0)]">
          <div className="mx-auto max-w-[1400px] px-6 py-6">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Modales / Drawer globales */}
      {isRegisterDeviceModalOpen && (
        <RegisterDeviceModal
          isOpen={isRegisterDeviceModalOpen}
          onClose={() => setRegisterDeviceModalOpen(false)}
        />
      )}
      {isBleModalOpen && (
        <BleProvisioningModal
          isOpen={isBleModalOpen}
          onClose={() => setBleModalOpen(false)}
          currentTenantId={currentTenantId}
          onDeviceProvisioned={() => setBleModalOpen(false)}
        />
      )}
      {isCredentialsModalOpen && devices.length > 0 && (

        <DeviceCredentialsModal
          device={devices.find((d) => d.id === selectedDeviceIdForDrawer) || devices[0]}
          onClose={() => setCredentialsModalOpen(false)}
        />
      )}
      {isTelemetryDrawerOpen && selectedDeviceIdForDrawer && (
        <TelemetryDrawer
          device={devices.find((d) => d.id === selectedDeviceIdForDrawer) || devices[0]}
          tenantId={currentTenantId}
          onClose={closeTelemetryDrawer}
          onLoadTrail={() => {}}
          isTrailActive={false}
        />
      )}
    </div>
  );
};
