import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './shared/theme/theme-provider';
import { useAuthStore } from './shared/store/authStore';

/**
 * Guard de rutas: exige sesión válida (token no vencido, ver authStore). Sin ella
 * redirige a /login (preservando el destino). Al recargar con el token persistido la
 * sesión sobrevive; si expiró o no hay token, se cae limpiamente al login.
 */
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
};

/* ========================================================================== */
/* Lazy-loaded routes                                                         */
/* --------------------------------------------------------------------------- */
/* Cada import() crea un chunk independiente.                                  */
/* En /login el usuario NO descarga map-vendor (~540 KB gzip) ni realtime.    */
/* ========================================================================== */
const RootLayout = lazy(() =>
  import('./routes/_layout').then((m) => ({ default: m.RootLayout }))
);
const LoginPage = lazy(() =>
  import('./routes/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const DashboardPage = lazy(() =>
  import('./routes/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const InventoryPage = lazy(() =>
  import('./routes/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const DeviceDetailPage = lazy(() =>
  import('./routes/devices/DeviceDetailPage').then((m) => ({ default: m.DeviceDetailPage }))
);
const TelemetryPage = lazy(() =>
  import('./routes/telemetry/TelemetryPage').then((m) => ({ default: m.TelemetryPage }))
);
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
const UsersPage = lazy(() =>
  import('./routes/users/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const AuditPage = lazy(() =>
  import('./routes/audit/AuditPage').then((m) => ({ default: m.AuditPage }))
);
const SettingsPage = lazy(() =>
  import('./routes/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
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
      <Loader2 className="h-4 w-4 animate-spin text-[var(--iot-accent-500)]" />
      <span>Cargando…</span>
    </div>
  </div>
);

const withSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<RouteLoadingFallback />}>{node}</Suspense>
);

/* ========================================================================== */
/* App                                                                        */
/* ========================================================================== */
export const App: React.FC = () => {
  return (
    <ThemeProvider defaultTheme="system">
      <BrowserRouter>
        <Suspense fallback={<RouteLoadingFallback fullScreen />}>
          <Routes>
            {/* Public auth route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected dashboard shell (requiere sesión válida) */}
            <Route path="/" element={<RequireAuth><RootLayout /></RequireAuth>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={withSuspense(<DashboardPage />)} />
              <Route path="inventory" element={withSuspense(<InventoryPage />)} />
              <Route path="devices/:id" element={withSuspense(<DeviceDetailPage />)} />
              <Route path="telemetry" element={withSuspense(<TelemetryPage />)} />
              <Route path="commands" element={withSuspense(<CommandsPage />)} />
              <Route path="events" element={withSuspense(<EventsPage />)} />
              <Route path="profiles" element={withSuspense(<ProfilesPage />)} />
              <Route path="brokers" element={withSuspense(<BrokersPage />)} />
              <Route path="history" element={withSuspense(<HistoryPage />)} />
              <Route path="diagnostics" element={withSuspense(<DiagnosticsPage />)} />
              <Route path="users" element={withSuspense(<UsersPage />)} />
              <Route path="audit" element={withSuspense(<AuditPage />)} />
              <Route path="settings" element={withSuspense(<SettingsPage />)} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  );
};

export default App;
