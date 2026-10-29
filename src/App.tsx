import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './shared/theme/theme-provider';
import { useAuthStore } from './shared/store/authStore';
import { isAdminRole, isSuperAdminRole } from './shared/auth/roles';

/**
 * Guard de rutas: exige sesión válida (token no vencido).
 * Sin sesión redirige a /login (preservando el destino).
 */
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
};

/**
 * Guard de rutas de ADMINISTRACIÓN: además de la sesión, exige rol admin. Un
 * usuario autenticado sin rol admin se redirige a /dashboard. Es una barrera de
 * UX/navegación (impide llegar por URL a páginas que no le corresponden); la
 * autorización real de cada endpoint la sigue aplicando el backend.
 */
const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.user?.role);
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!isAdminRole(role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

/**
 * Guard de rutas de SUPERADMIN (plataforma/sistema): además de la sesión, exige rol
 * superadmin. Un usuario autenticado sin ese rol se redirige a /dashboard. Es gating
 * de UX para páginas de infraestructura (p. ej. pasarelas de conexión); la autorización
 * real de cada endpoint la sigue aplicando el backend.
 */
const RequireSuperAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.user?.role);
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (!isSuperAdminRole(role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

/* ========================================================================== */
/* Lazy-loaded routes                                                         */
/* ========================================================================== */
const RootLayout = lazy(() =>
  import('./routes/_layout').then((m) => ({ default: m.RootLayout }))
);
const LoginPage = lazy(() =>
  import('./routes/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const OnboardingPage = lazy(() =>
  import('./routes/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);


// 14 Módulos Canónicos (UI.md §4)
const DashboardPage = lazy(() =>
  import('./routes/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const InventoryPage = lazy(() =>
  import('./routes/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const DeviceDetailPage = lazy(() =>
  import('./routes/devices/DeviceDetailPage').then((m) => ({ default: m.DeviceDetailPage }))
);
const MonitoringPage = lazy(() =>
  import('./routes/monitoring/MonitoringPage').then((m) => ({ default: m.MonitoringPage }))
);
const FleetPage = lazy(() =>
  import('./routes/fleet/FleetPage').then((m) => ({ default: m.FleetPage }))
);
const MapsPage = lazy(() =>
  import('./routes/maps/MapsPage').then((m) => ({ default: m.MapsPage }))
);
const AutomationsPage = lazy(() =>
  import('./routes/automations/AutomationsPage').then((m) => ({ default: m.AutomationsPage }))
);
const AlertsPage = lazy(() =>
  import('./routes/alerts/AlertsPage').then((m) => ({ default: m.AlertsPage }))
);
const TelemetryPage = lazy(() =>
  import('./routes/telemetry/TelemetryPage').then((m) => ({ default: m.TelemetryPage }))
);
const GroupsPage = lazy(() =>
  import('./routes/groups/GroupsPage').then((m) => ({ default: m.GroupsPage }))
);
const IntegrationsPage = lazy(() =>
  import('./routes/integrations/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage }))
);
const FirmwarePage = lazy(() =>
  import('./routes/firmware/FirmwarePage').then((m) => ({ default: m.FirmwarePage }))
);
const ReportsPage = lazy(() =>
  import('./routes/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const UsersPage = lazy(() =>
  import('./routes/users/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const CustomersPage = lazy(() =>
  import('./routes/customers/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const SettingsPage = lazy(() =>
  import('./routes/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

// Vistas complementarias
const CommandsPage = lazy(() =>
  import('./routes/commands/CommandsPage').then((m) => ({ default: m.CommandsPage }))
);
const EventsPage = lazy(() =>
  import('./routes/events/EventsPage').then((m) => ({ default: m.EventsPage }))
);
const ProfilesPage = lazy(() =>
  import('./routes/profiles/ProfilesPage').then((m) => ({ default: m.ProfilesPage }))
);
const BrokersPage = lazy(() =>
  import('./routes/brokers/BrokersPage').then((m) => ({ default: m.BrokersPage }))
);
const HistoryPage = lazy(() =>
  import('./routes/history/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const DiagnosticsPage = lazy(() =>
  import('./routes/diagnostics/DiagnosticsPage').then((m) => ({ default: m.DiagnosticsPage }))
);
const AuditPage = lazy(() =>
  import('./routes/audit/AuditPage').then((m) => ({ default: m.AuditPage }))
);

/* ========================================================================== */
/* Fallback de carga mientras llega el chunk de la ruta                        */
/* ========================================================================== */
const RouteLoadingFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen }) => (
  <div
    className={
      fullScreen
        ? 'flex min-h-screen w-screen items-center justify-center bg-[var(--iot-surface-0)]'
        : 'flex h-full min-h-[320px] w-full items-center justify-center'
    }
    role="status"
    aria-live="polite"
  >
    <div className="flex items-center gap-2.5 text-sm text-[var(--iot-ink-secondary)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--iot-primary)]" />
      <span>Cargando interfaz…</span>
    </div>
  </div>
);

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<RouteLoadingFallback />}>{node}</Suspense>
);

/** Igual que withSuspense pero sólo para roles admin (si no, redirige a /dashboard). */
const withAdmin = (node: React.ReactNode) => (
  <RequireAdmin>{withSuspense(node)}</RequireAdmin>
);

/** Igual que withSuspense pero sólo para superadmin de plataforma/sistema (infra). */
const withSuperAdmin = (node: React.ReactNode) => (
  <RequireSuperAdmin>{withSuspense(node)}</RequireSuperAdmin>
);

/* ========================================================================== */
/* App Router                                                                 */
/* ========================================================================== */
export const App: React.FC = () => {
  return (
    <ThemeProvider defaultTheme="system">
      <BrowserRouter>
        <Suspense fallback={<RouteLoadingFallback fullScreen />}>
          <Routes>
            {/* Rutas de autenticación y bienvenida */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/onboarding" element={<RequireAuth>{withSuspense(<OnboardingPage />)}</RequireAuth>} />

            {/* Shell protegido (requiere sesión válida) */}
            <Route
              path="/"
              element={
                <RequireAuth>
                  <RootLayout />
                </RequireAuth>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />

              {/* 14 Módulos canónicos */}
              <Route path="dashboard" element={withSuspense(<DashboardPage />)} />
              <Route path="devices" element={withSuspense(<InventoryPage />)} />
              <Route path="inventory" element={<Navigate to="/devices" replace />} />
              <Route path="devices/:id" element={withSuspense(<DeviceDetailPage />)} />
              <Route path="monitoring" element={withSuspense(<MonitoringPage />)} />
              <Route path="fleet" element={withSuspense(<FleetPage />)} />
              <Route path="maps" element={withSuspense(<MapsPage />)} />
              <Route path="automations" element={withAdmin(<AutomationsPage />)} />
              <Route path="alerts" element={withSuspense(<AlertsPage />)} />
              <Route path="telemetry" element={withSuspense(<TelemetryPage />)} />
              <Route path="groups" element={withAdmin(<GroupsPage />)} />
              <Route path="integrations" element={withAdmin(<IntegrationsPage />)} />
              <Route path="firmware" element={withAdmin(<FirmwarePage />)} />
              <Route path="reports" element={withSuspense(<ReportsPage />)} />
              <Route path="users" element={withAdmin(<UsersPage />)} />
              <Route path="customers" element={withAdmin(<CustomersPage />)} />
              <Route path="settings" element={withSuspense(<SettingsPage />)} />

              {/* Vistas técnicas complementarias */}
              <Route path="commands" element={withAdmin(<CommandsPage />)} />
              <Route path="events" element={withSuspense(<EventsPage />)} />
              <Route path="profiles" element={withAdmin(<ProfilesPage />)} />
              {/* Gestión de brokers: rol ADMIN del tenant (coherente con Integraciones y con el
                  gate BrokerManage del backend, cuyo default efectivo admite Admin). Antes estaba
                  tras withSuperAdmin, pero el modelo de roles asignables es cerrado (Admin/Operator/
                  Viewer): ningún rol satisfacía isSuperAdminRole, así que la página quedaba
                  inalcanzable para todos. withSuperAdmin/RequireSuperAdmin/isSuperAdminRole quedan
                  RESERVADOS para un futuro nivel superadmin de plataforma (ADR-013); re-restringir
                  esta ruta es volver a withSuperAdmin. */}
              <Route path="brokers" element={withAdmin(<BrokersPage />)} />
              <Route path="history" element={withSuspense(<HistoryPage />)} />
              <Route path="diagnostics" element={withAdmin(<DiagnosticsPage />)} />
              <Route path="audit" element={withAdmin(<AuditPage />)} />
            </Route>

            {/* Fallback general */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default App;
