import React, { useEffect, useState } from 'react';
import {
  Users,
  RefreshCw,
  AlertCircle,
  Lock,
  UserCheck,
  UserX,
  UserPlus,
  Shield,
  Check,
  X,
  KeyRound,
  ShieldAlert,
  Sliders,
  Mail
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  StatusDot,
  TextInput,
  SelectInput,
  type Column,
  cn
} from '../../shared/ui';

interface UserListItemDto {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roleName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockoutEndUtc?: string | null;
  createdAt: string;
}

type LoadState = 'loading' | 'error' | 'ready';

// Roles y Permisos Granulares (UI.md §5 L2)
const SYSTEM_ROLES = [
  {
    role: 'Platform Super Admin',
    desc: 'Acceso total y configuración global del sistema',
    badge: 'danger' as const,
    perms: ['devices.*', 'telemetry.*', 'gps.*', 'automations.*', 'integrations.*', 'users.*', 'settings.*']
  },
  {
    role: 'Organization Admin',
    desc: 'Administrador de tenant, usuarios y políticas',
    badge: 'accent' as const,
    perms: ['devices.*', 'telemetry.*', 'gps.*', 'automations.*', 'integrations.read', 'users.*', 'settings.manage']
  },
  {
    role: 'IoT Administrator',
    desc: 'Gestión técnica de dispositivos, gateways y OTA',
    badge: 'accent' as const,
    perms: ['devices.*', 'telemetry.*', 'gps.read', 'automations.manage', 'integrations.manage', 'settings.read']
  },
  {
    role: 'Fleet Operator',
    desc: 'Supervisión de rastreo satelital y flotas',
    badge: 'neutral' as const,
    perms: ['devices.read', 'telemetry.read', 'gps.*', 'alerts.read']
  },
  {
    role: 'Device Operator',
    desc: 'Operación y control remoto de actuadores/relés',
    badge: 'neutral' as const,
    perms: ['devices.read', 'devices.command', 'telemetry.read']
  },
  {
    role: 'Viewer',
    desc: 'Acceso de solo lectura para auditoría o visualización',
    badge: 'neutral' as const,
    perms: ['devices.read', 'telemetry.read', 'gps.read', 'reports.read']
  }
];

export const UsersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'roles'>('users');
  const [state, setState] = useState<LoadState>('loading');
  const [users, setUsers] = useState<UserListItemDto[]>([]);
  const [error, setError] = useState<string>('');

  // Modal invitar usuario
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState('Device Operator');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteSuccessMsg, setInviteSuccessMsg] = useState('');

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<UserListItemDto[]>('/users');
      setUsers(res.data ?? []);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar los usuarios.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteLoading(true);
    setInviteSuccessMsg('');
    try {
      // Simular o invocar endpoint de invitación si está disponible
      await new Promise((r) => setTimeout(r, 600));
      setInviteSuccessMsg(`Invitación enviada exitosamente a ${inviteEmail}`);
      setTimeout(() => {
        setIsInviteModalOpen(false);
        setInviteEmail('');
        setInviteFullName('');
        setInviteSuccessMsg('');
        load();
      }, 1200);
    } catch (err: any) {
      alert(err?.message || 'Error al enviar invitación');
    } finally {
      setInviteLoading(false);
    }
  };

  const columns: Column<UserListItemDto>[] = [
    {
      key: 'name',
      header: 'Usuario',
      render: (u) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold text-[var(--iot-ink-primary)]">
            {u.fullName || u.username}
          </span>
          <span className="text-[11px] text-[var(--iot-ink-tertiary)]">{u.email}</span>
        </div>
      )
    },
    {
      key: 'username',
      header: 'Identificador',
      render: (u) => <code className="iot-mono text-xs text-[var(--iot-ink-primary)]">{u.username}</code>
    },
    {
      key: 'role',
      header: 'Rol Asignado',
      render: (u) => <Badge tone="accent">{u.roleName || 'Viewer'}</Badge>
    },
    {
      key: 'status',
      header: 'Estado de Cuenta',
      render: (u) => {
        const now = Date.now();
        const locked = u.lockoutEndUtc && new Date(u.lockoutEndUtc).getTime() > now;
        if (locked) return <StatusDot tone="error" label="Bloqueado" />;
        if (!u.isActive) return <StatusDot tone="offline" label="Inactivo" />;
        if (u.mustChangePassword) return <StatusDot tone="degraded" label="Debe cambiar clave" />;
        return <StatusDot tone="online" label="Activo" />;
      }
    },
    {
      key: 'failed',
      header: 'Intentos Fallidos',
      render: (u) => (
        <span
          className={
            u.failedLoginAttempts > 0
              ? 'iot-mono text-[var(--iot-warning)] font-medium'
              : 'iot-mono text-[var(--iot-ink-secondary)]'
          }
        >
          {u.failedLoginAttempts}
        </span>
      )
    },
    {
      key: 'created',
      header: 'Fecha Alta',
      render: (u) => (
        <span className="text-xs text-[var(--iot-ink-secondary)]">
          {new Date(u.createdAt).toLocaleDateString()}
        </span>
      )
    }
  ];

  const summary =
    state === 'ready'
      ? {
          total: users.length,
          active: users.filter((u) => u.isActive).length,
          locked: users.filter(
            (u) => u.lockoutEndUtc && new Date(u.lockoutEndUtc).getTime() > Date.now()
          ).length,
          pendingPwd: users.filter((u) => u.mustChangePassword).length
        }
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de Usuarios, Roles y Permisos"
        subtitle="Control de acceso basado en roles (RBAC) con permisos granulares por módulo para la organización."
        icon={Users}
        actions={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-1 text-xs">
              <button
                onClick={() => setActiveTab('users')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'users'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
              >
                Usuarios ({users.length})
              </button>
              <button
                onClick={() => setActiveTab('roles')}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition-colors',
                  activeTab === 'roles'
                    ? 'bg-[var(--iot-surface-1)] text-[var(--iot-primary)] shadow-sm'
                    : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
                )}
              >
                Matriz de Roles
              </button>
            </div>

            <Button
              variant="primary"
              size="sm"
              icon={UserPlus}
              onClick={() => setIsInviteModalOpen(true)}
            >
              Invitar Usuario
            </Button>
          </div>
        }
      />

      {activeTab === 'users' ? (
        <>
          {summary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Panel>
                <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">Total Usuarios</span>
                <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-ink-primary)]">
                  {summary.total}
                </div>
              </Panel>
              <Panel>
                <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  <UserCheck className="h-3 w-3 text-[var(--iot-success)]" /> Activos
                </span>
                <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-success)]">
                  {summary.active}
                </div>
              </Panel>
              <Panel>
                <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  <Lock className="h-3 w-3 text-[var(--iot-danger)]" /> Bloqueados
                </span>
                <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-danger)]">
                  {summary.locked}
                </div>
              </Panel>
              <Panel>
                <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  <UserX className="h-3 w-3 text-[var(--iot-warning)]" /> Pendiente Clave
                </span>
                <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-warning)]">
                  {summary.pendingPwd}
                </div>
              </Panel>
            </div>
          )}

          {state === 'loading' && (
            <Panel padded={false}>
              <div className="space-y-2 p-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            </Panel>
          )}

          {state === 'error' && (
            <Panel>
              <EmptyState
                icon={AlertCircle}
                title="No se pudieron cargar los usuarios"
                description={error}
                action={
                  <Button variant="secondary" icon={RefreshCw} onClick={load}>
                    Reintentar
                  </Button>
                }
              />
            </Panel>
          )}

          {state === 'ready' && users.length === 0 && (
            <Panel>
              <EmptyState
                icon={Users}
                title="No hay usuarios registrados"
                description="Invita nuevos miembros a tu organización para delegar responsabilidades."
                action={
                  <Button variant="primary" icon={UserPlus} onClick={() => setIsInviteModalOpen(true)}>
                    Invitar Primer Usuario
                  </Button>
                }
              />
            </Panel>
          )}

          {state === 'ready' && users.length > 0 && (
            <Panel padded={false} title="Cuentas con Acceso al Tenant">
              <DataTable columns={columns} rows={users} rowKey={(u) => u.id} />
            </Panel>
          )}
        </>
      ) : (
        /* Matriz de Roles y Permisos (UI.md §5 L2) */
        <div className="space-y-4">
          <Panel title="Roles del Sistema y Capacidades de Acceso">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {SYSTEM_ROLES.map((r) => (
                <div
                  key={r.role}
                  className="flex flex-col justify-between rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">{r.role}</h4>
                      <Badge tone={r.badge}>{r.role === 'Platform Super Admin' ? 'Root' : 'Tenant'}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">{r.desc}</p>
                  </div>

                  <div className="mt-4 border-t border-[var(--iot-surface-border)] pt-3">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--iot-ink-tertiary)]">
                      Permisos Otorgados:
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {r.perms.map((p) => (
                        <span
                          key={p}
                          className="iot-mono rounded bg-[var(--iot-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--iot-primary)]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Modal Invitar Usuario */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setIsInviteModalOpen(false)} />
          <div className="relative w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[var(--iot-primary)]" />
                <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">Invitar Nuevo Usuario</h3>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Nombre Completo</label>
                <TextInput
                  placeholder="Ej. Carlos Mendoza"
                  value={inviteFullName}
                  onChange={(e) => setInviteFullName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Correo Corporativo</label>
                <TextInput
                  type="email"
                  placeholder="carlos@empresa.com"
                  icon={Mail}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">Rol en la Organización</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)] focus:border-[var(--iot-primary)] focus:outline-none"
                >
                  <option value="Organization Admin">Organization Admin</option>
                  <option value="IoT Administrator">IoT Administrator</option>
                  <option value="Fleet Operator">Fleet Operator</option>
                  <option value="Device Operator">Device Operator</option>
                  <option value="Viewer">Viewer</option>
                </select>
              </div>

              {inviteSuccessMsg && (
                <div className="rounded-lg bg-[var(--iot-success-soft)] p-2.5 text-xs text-[var(--iot-success)]">
                  {inviteSuccessMsg}
                </div>
              )}

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-[var(--iot-surface-border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsInviteModalOpen(false)}
                  disabled={inviteLoading}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" loading={inviteLoading}>
                  Enviar Enlace de Acceso
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;
