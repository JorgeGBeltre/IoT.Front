import React, { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Activity,
  Navigation,
  Map,
  Workflow,
  Bell,
  LineChart,
  FolderTree,
  Network,
  HardDriveDownload,
  FileSpreadsheet,
  Users,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  WifiOff,
  Search,
  Plus,
  HelpCircle,
  Menu,
  X,
  Building2,
  Check,
  Terminal,
  Radio,
  ShieldCheck
} from 'lucide-react';
import { useAuthStore } from '../shared/store/authStore';
import { useUiStore } from '../shared/store/uiStore';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { isAdminRole } from '../shared/auth/roles';
import { apiClient } from '../shared/api/client';
import { api } from '../services/api';
import { signalRService } from '../services/signalr';
import { TelemetryDrawer } from '../components/TelemetryDrawer';
import { BleProvisioningModal } from '../components/BleProvisioningModal';
import { DeviceCredentialsModal } from '../components/DeviceCredentialsModal';
import { RegisterDeviceModal } from '../components/RegisterDeviceModal';
import { NotificationDrawer } from '../components/NotificationDrawer';
import { ThemeToggle } from '../components/ui/theme-toggle';
import { Breadcrumbs, BreadcrumbItem, LiveDot, cn } from '../shared/ui';

/* ========================================================================== */
/* 14 MÓDULOS DEL MENÚ PRINCIPAL (UI.md §4)                                   */
/* ========================================================================== */
// adminOnly: módulos de administración/operación que se ocultan a los no-admins.
// Es gating de UX; la autorización real de cada ruta y operación la aplica el backend.
const navItems: Array<{ to: string; label: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }> = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/devices', label: 'Devices', icon: Cpu },
  { to: '/monitoring', label: 'Live Monitoring', icon: Activity },
  { to: '/fleet', label: 'GPS & Fleet', icon: Navigation },
  { to: '/maps', label: 'Maps', icon: Map },
  { to: '/automations', label: 'Automations', icon: Workflow, adminOnly: true },
  { to: '/alerts', label: 'Alerts & Events', icon: Bell },
  { to: '/telemetry', label: 'Telemetry', icon: LineChart },
  { to: '/groups', label: 'Device Groups', icon: FolderTree, adminOnly: true },
  { to: '/integrations', label: 'Connections', icon: Network, adminOnly: true },
  { to: '/firmware', label: 'Firmware & OTA', icon: HardDriveDownload, adminOnly: true },
  { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
  { to: '/users', label: 'Users & Access', icon: Users, adminOnly: true },
  { to: '/customers', label: 'Clientes', icon: Building2, adminOnly: true },
  { to: '/settings', label: 'Settings', icon: Settings }
];

export const RootLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const { user, currentTenantId, tenants, setTenants, setTenantId, logout } = useAuthStore();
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

  const { isConnected, alerts } = useRealtimeStore();
  const unreadAlertsCount = alerts.filter((a) => !a.read).length;
  const { devices, setDevices, selectDevice, selectedDeviceId } = useDeviceStore();

  const isAdmin = isAdminRole(user?.role);
  const visibleNavItems = navItems.filter((i) => isAdmin || !i.adminOnly);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tenantDropdownOpen, setTenantDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationDrawerOpen, setNotificationDrawerOpen] = useState(false);

  // Cargar tenants autorizados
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

  // Cargar dispositivos del tenant activo y aislar estado en tiempo real entre organizaciones
  useEffect(() => {
    let isMounted = true;
    if (!currentTenantId) return;
    useRealtimeStore.getState().resetRealtime();
    api.getDevices(currentTenantId).then((devs) => {
      if (!isMounted) return;
      setDevices(devs);
      const activeSelected = useDeviceStore.getState().selectedDeviceId;
      if (devs.length > 0 && !devs.some((d) => d.id === activeSelected)) {
        selectDevice(devs[0].id);
      }
    });
    signalRService.connect(currentTenantId);
    return () => {
      isMounted = false;
    };
  }, [currentTenantId]);

  // Cerrar menús al cambiar de ruta
  useEffect(() => {
    setMobileMenuOpen(false);
    setTenantDropdownOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const clearClientSession = () => {
      void signalRService.disconnect();
      useDeviceStore.getState().clearDevices();
      useRealtimeStore.getState().resetRealtime();
      useAuthStore.getState().logout();
      navigate('/login');
    };

    const onStorageSync = (ev: StorageEvent) => {
      if (
        (ev.key === 'iot_auth_token' || ev.key === 'iot_token' || ev.key === 'iot-auth-storage') &&
        (!ev.newValue || ev.newValue.includes('"token":null'))
      ) {
        clearClientSession();
      }
    };

    window.addEventListener('iot:unauthorized', clearClientSession);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener('iot:unauthorized', clearClientSession);
      window.removeEventListener('storage', onStorageSync);
    };
  }, [navigate]);

  const currentTenant = tenants.find((t) => t.id === currentTenantId);
  const userInitial =
    user?.fullName?.charAt(0).toUpperCase() ??
    user?.email?.charAt(0).toUpperCase() ??
    user?.username?.charAt(0).toUpperCase() ??
    'U';

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Continuar con limpieza local aunque falle la red
    }
    await signalRService.disconnect();
    useDeviceStore.getState().clearDevices();
    useRealtimeStore.getState().resetRealtime();
    logout();
    navigate('/login');
  };

  // Generar breadcrumbs dinámicos
  const getBreadcrumbs = (): BreadcrumbItem[] => {
    const path = location.pathname;
    const currentNav = navItems.find((n) => path.startsWith(n.to));

    const crumbs: BreadcrumbItem[] = [
      { label: currentTenant?.name || 'Organización', href: '/dashboard' }
    ];

    if (currentNav) {
      crumbs.push({ label: currentNav.label, href: currentNav.to, icon: currentNav.icon });
    } else if (path.startsWith('/inventory')) {
      crumbs.push({ label: 'Devices', href: '/devices', icon: Cpu });
    } else if (path.startsWith('/audit')) {
      crumbs.push({ label: 'Auditoría', href: '/audit' });
    } else if (path.startsWith('/diagnostics')) {
      crumbs.push({ label: 'Diagnóstico', href: '/diagnostics' });
    } else {
      crumbs.push({ label: 'Detalle' });
    }

    return crumbs;
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--iot-surface-0)] text-[var(--iot-ink-primary)]">
      {/* ================================================================== */}
      {/* SIDEBAR DESKTOP                                                    */}
      {/* ================================================================== */}
      <aside
        className={cn(
          'hidden flex-col border-r border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] transition-[width] duration-200 md:flex z-20',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        {/* Brand Header */}
        <div className="flex h-14 items-center justify-between border-b border-[var(--iot-surface-border)] px-3">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-primary)] text-white shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-semibold tracking-tight text-[var(--iot-ink-primary)]">
                  IoT Nexus
                </span>
                <span className="truncate text-[11px] text-[var(--iot-ink-secondary)]">
                  Plataforma IoT y GPS
                </span>
              </div>
            )}
          </div>
          <button
            onClick={toggleSidebar}
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)] transition-colors"
            title={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* 14 Main Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-0.5">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/dashboard'}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] font-semibold'
                          : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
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

        {/* Sidebar Footer */}
        <div className="border-t border-[var(--iot-surface-border)] p-2">
          <button
            onClick={handleLogout}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-danger)] transition-colors',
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
      {/* MOBILE DRAWER BACKDROP & SIDEBAR                                   */}
      {/* ================================================================== */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex w-72 flex-col bg-[var(--iot-surface-1)] shadow-xl border-r border-[var(--iot-surface-border)]">
            <div className="flex h-14 items-center justify-between border-b border-[var(--iot-surface-border)] px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)] text-white">
                  <Layers className="h-4 w-4" />
                </div>
                <span className="font-semibold text-sm">IoT Nexus</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-[var(--iot-ink-secondary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4">
              <ul className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                              : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]'
                          )
                        }
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="border-t border-[var(--iot-surface-border)] p-3">
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--iot-danger)] hover:bg-[var(--iot-surface-2)]"
              >
                <LogOut className="h-4 w-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MAIN CONTENT AREA                                                  */}
      {/* ================================================================== */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* ================================================================ */}
        {/* TOPBAR INTERACTIVO (UI.md §4)                                     */}
        {/* ================================================================ */}
        <header className="flex h-14 flex-shrink-0 items-center justify-between border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-4 sm:px-6 z-10">
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--iot-surface-border)] text-[var(--iot-ink-secondary)] md:hidden hover:bg-[var(--iot-surface-2)]"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Breadcrumbs dinámicos */}
            <div className="hidden sm:block">
              <Breadcrumbs items={getBreadcrumbs()} />
            </div>

            {/* Selector de Tenant / Organización */}
            <div className="relative">
              <button
                onClick={() => setTenantDropdownOpen(!tenantDropdownOpen)}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--iot-ink-primary)] hover:border-[var(--iot-primary)] transition-colors"
              >
                <Building2 className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                <span className="max-w-[130px] truncate sm:max-w-[180px]">
                  {currentTenant?.name || 'Seleccionar Org'}
                </span>
                <ChevronDown className="h-3 w-3 text-[var(--iot-ink-tertiary)]" />
              </button>

              {tenantDropdownOpen && (
                <div className="absolute left-0 mt-1 w-56 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-1 shadow-lg z-50">
                  <div className="px-2 py-1.5 text-[11px] font-semibold text-[var(--iot-ink-secondary)]">
                    Espacios de trabajo
                  </div>
                  {tenants.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        if (t.id !== currentTenantId) {
                          useRealtimeStore.getState().resetRealtime();
                          useDeviceStore.getState().clearDevices();
                          setTenantId(t.id);
                        }
                        setTenantDropdownOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                        t.id === currentTenantId
                          ? 'bg-[var(--iot-primary-soft)] text-[var(--iot-primary)] font-medium'
                          : 'text-[var(--iot-ink-primary)] hover:bg-[var(--iot-surface-2)]'
                      )}
                    >
                      <span className="truncate">{t.name}</span>
                      {t.id === currentTenantId && <Check className="h-3.5 w-3.5 text-[var(--iot-primary)]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Topbar Right Actions */}
          <div className="flex items-center gap-2.5">
            {/* Buscador global con atajo */}
            <div className="relative hidden lg:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--iot-ink-tertiary)]" />
              <input
                type="text"
                placeholder="Buscar dispositivo o activo... (⌘K)"
                className="h-8 w-60 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] pl-8 pr-2.5 text-xs text-[var(--iot-ink-primary)] placeholder-[var(--iot-ink-tertiary)] focus:border-[var(--iot-primary)] focus:outline-none transition-colors"
              />
            </div>

            {/* Quick Action: Registrar Dispositivo */}
            <button
              onClick={() => setRegisterDeviceModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--iot-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--iot-primary-hover)] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Registrar</span>
            </button>

            {/* Indicador de conexión — señal viva sólo cuando está genuinamente en vivo */}
            {isConnected ? (
              <div
                className="flex items-center gap-1.5 rounded-lg border border-[color:var(--iot-live)]/30 bg-[var(--iot-live-soft)] px-2 py-1 text-[11px] font-medium"
                style={{ color: 'var(--iot-live-strong)' }}
                title="Conectado en tiempo real"
              >
                <LiveDot />
                <span className="hidden xl:inline">En vivo</span>
              </div>
            ) : (
              <div
                className="flex items-center gap-1.5 rounded-lg border border-[color:var(--iot-warning)]/30 bg-[var(--iot-warning-soft)] px-2 py-1 text-[11px] font-medium text-[var(--iot-warning)]"
                title="Reconectando con la plataforma…"
              >
                <WifiOff className="h-3 w-3" />
                <span className="hidden xl:inline">Reconectando</span>
              </div>
            )}

            {/* Theme Toggle (Claro / Oscuro) */}
            <ThemeToggle />

            {/* Botón Centro de Notificaciones (UI.md §4 & §H) */}
            <button
              onClick={() => setNotificationDrawerOpen(true)}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--iot-surface-border)] text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] transition-colors"
              title="Centro de notificaciones y alertas en tiempo real"
            >
              <Bell className="h-4 w-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--iot-danger)] text-[9px] font-bold text-white ring-2 ring-[var(--iot-surface-1)]">
                  {unreadAlertsCount > 9 ? '9+' : unreadAlertsCount}
                </span>
              )}
            </button>

            {/* Menú de Perfil de Usuario */}
            <div className="relative">
              <button
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 rounded-lg border border-[var(--iot-surface-border)] p-1 hover:border-[var(--iot-primary)] transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--iot-primary-soft)] text-xs font-bold text-[var(--iot-primary)]">
                  {userInitial}
                </div>
                <div className="hidden flex-col text-left leading-tight sm:flex">
                  <span className="max-w-[100px] truncate text-xs font-medium text-[var(--iot-ink-primary)]">
                    {user?.fullName || user?.username || 'Usuario'}
                  </span>
                  <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
                    {user?.role || 'Admin'}
                  </span>
                </div>
                <ChevronDown className="hidden h-3 w-3 text-[var(--iot-ink-tertiary)] sm:block" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-1 w-48 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-1 shadow-lg z-50">
                  <div className="border-b border-[var(--iot-surface-border)] px-3 py-2 text-xs">
                    <p className="font-semibold text-[var(--iot-ink-primary)]">{user?.fullName || 'Usuario'}</p>
                    <p className="truncate text-[10px] text-[var(--iot-ink-tertiary)]">{user?.email}</p>
                  </div>
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/settings');
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    <span>Configuración</span>
                  </button>
                  {isAdmin && (
                    <>
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigate('/commands');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]"
                      >
                        <Terminal className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                        <span>Consola de Comandos</span>
                      </button>
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigate('/diagnostics');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]"
                      >
                        <Radio className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                        <span>Diagnóstico de Salud</span>
                      </button>
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigate('/audit');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                        <span>Registro de Auditoría</span>
                      </button>
                    </>
                  )}
                  <div className="my-1 border-t border-[var(--iot-surface-border)]" />
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs text-[var(--iot-danger)] hover:bg-[var(--iot-danger-soft)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ================================================================ */}
        {/* MAIN BODY ROUTE CONTAINER                                         */}
        {/* ================================================================ */}
        <main className="flex-1 overflow-y-auto bg-[var(--iot-surface-0)]">
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
            <Outlet />
          </div>
        </main>
      </div>

      {/* ================================================================== */}
      {/* GLOBAL MODALS & DRAWERS                                            */}
      {/* ================================================================== */}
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
      <NotificationDrawer
        isOpen={notificationDrawerOpen}
        onClose={() => setNotificationDrawerOpen(false)}
      />
    </div>
  );
};
