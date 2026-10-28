import React, { useEffect, useRef, useState } from 'react';
import {
  Users,
  RefreshCw,
  AlertCircle,
  Lock,
  UserCheck,
  UserX,
  UserPlus,
  Check,
  X,
  Mail,
  Building2,
  Copy,
  KeyRound,
  ShieldCheck,
  Info,
  Link as LinkIcon
} from 'lucide-react';
import { api } from '../../services/api';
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
import type { Customer, CreateUserResponse, TenantUser } from '../../types';

type LoadState = 'loading' | 'error' | 'ready';

/**
 * Accesibilidad mínima para los modales hechos a mano de esta página (no existe un
 * <Modal>/<Dialog> reutilizable en shared/ui). Al abrir: guarda el disparador y mueve
 * el foco al diálogo (campo indicado por `initialFocusId`, o el primer foco disponible).
 * Mientras está abierto: Tab/Shift+Tab ciclan dentro del diálogo (trampa de foco) y, si
 * se pasa `onEscape`, la tecla Escape ejecuta un cierre deliberado. Al cerrar: restaura
 * el foco al elemento disparador.
 */
function useModalFocus(
  active: boolean,
  options?: { initialFocusId?: string; onEscape?: () => void }
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const escRef = useRef<(() => void) | undefined>(undefined);
  escRef.current = options?.onEscape;
  const initialFocusId = options?.initialFocusId;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    triggerRef.current = (document.activeElement as HTMLElement | null) ?? null;

    const getFocusable = () =>
      Array.from(
        container?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    const initial =
      (initialFocusId ? container?.querySelector<HTMLElement>(`#${initialFocusId}`) : null) ||
      getFocusable()[0] ||
      container;
    initial?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (escRef.current) {
          e.preventDefault();
          escRef.current();
        }
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        e.preventDefault();
        container?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;
      const inside = !!container && !!activeEl && container.contains(activeEl);
      if (e.shiftKey) {
        if (!inside || activeEl === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!inside || activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      triggerRef.current?.focus?.();
    };
  }, [active, initialFocusId]);

  return containerRef;
}

// Roles ASIGNABLES exactamente como los acepta el backend (UserRoles.Assignable: Admin/Operator/
// Viewer). La etiqueta es el concepto de negocio; el `value` es el nombre canónico que viaja al API.
// No se ofrece ningún rol fuera de este conjunto: el backend rechazaría cualquier otro.
const ASSIGNABLE_ROLES = [
  { value: 'Admin', label: 'Administrador', desc: 'Gestiona su organización: usuarios, dispositivos y políticas.' },
  { value: 'Operator', label: 'Operador', desc: 'Opera la flota: control y comandos a dispositivos.' },
  { value: 'Viewer', label: 'Lector', desc: 'Acceso de solo lectura para consulta y auditoría.' }
] as const;

// Matriz informativa de roles de la plataforma (UI.md §5). Describe capacidades conceptuales; el
// alta en runtime usa el conjunto cerrado ASSIGNABLE_ROLES de arriba.
const SYSTEM_ROLES = [
  {
    role: 'Administrador',
    desc: 'Administra su organización: usuarios, dispositivos y políticas de acceso',
    badge: 'accent' as const,
    perms: ['devices.*', 'telemetry.*', 'gps.*', 'automations.*', 'users.*', 'settings.manage']
  },
  {
    role: 'Operador',
    desc: 'Opera la flota: supervisión, control remoto y comandos a dispositivos',
    badge: 'neutral' as const,
    perms: ['devices.read', 'devices.command', 'telemetry.read', 'gps.*', 'alerts.read']
  },
  {
    role: 'Lector',
    desc: 'Acceso de solo lectura para consulta, reportes o auditoría',
    badge: 'neutral' as const,
    perms: ['devices.read', 'telemetry.read', 'gps.read', 'reports.read']
  }
];

export const UsersPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'roles'>('users');
  const [state, setState] = useState<LoadState>('loading');
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [error, setError] = useState<string>('');

  // Árbol de clientes/organizaciones para el selector de nodo destino del alta.
  const [customers, setCustomers] = useState<Customer[]>([]);

  // Modal de alta de usuario (formulario)
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFullName, setInviteFullName] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('Viewer');
  const [inviteCustomerId, setInviteCustomerId] = useState<string>(''); // '' = Mi organización (omitir)
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string>('');

  // Aviso de UN SOLO USO con la contraseña temporal. Vive sólo en memoria mientras el aviso está
  // abierto; al cerrarlo se pone a null y la contraseña se descarta del estado. NUNCA se persiste
  // (ni localStorage, ni log, ni estado posterior).
  const [createdUser, setCreatedUser] = useState<CreateUserResponse | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Accesibilidad de los dos modales de esta página.
  // Alta: foco inicial al primer campo; Escape cierra (no hay pérdida de datos).
  const inviteDialogRef = useModalFocus(isInviteModalOpen, {
    initialFocusId: 'invite-username',
    onEscape: () => {
      if (!inviteLoading) setIsInviteModalOpen(false);
    }
  });
  // Aviso de un solo uso: foco al botón de confirmación. SIN Escape a propósito —
  // la contraseña temporal sólo puede descartarse con el botón explícito, nunca por
  // una pulsación accidental de teclado ni por clic en el fondo.
  const createdDialogRef = useModalFocus(!!createdUser, {
    initialFocusId: 'created-user-confirm'
  });

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const list = await api.getUsers();
      setUsers(list);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar los usuarios.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  // El árbol de clientes alimenta el selector de nodo destino. Se carga aparte: si falla, el alta
  // sigue siendo posible contra "Mi organización" (el backend usa el nodo del invitador).
  useEffect(() => {
    let mounted = true;
    api
      .getCustomers()
      .then((list) => {
        if (mounted) setCustomers(list);
      })
      .catch(() => {
        if (mounted) setCustomers([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const resetInviteForm = () => {
    setInviteUsername('');
    setInviteEmail('');
    setInviteFullName('');
    setInviteRole('Viewer');
    setInviteCustomerId('');
    setInviteError('');
  };

  const openInviteModal = () => {
    resetInviteForm();
    setIsInviteModalOpen(true);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteLoading(true);
    setInviteError('');
    try {
      const created = await api.createUser({
        username: inviteUsername.trim(),
        email: inviteEmail.trim(),
        fullName: inviteFullName.trim(),
        roleName: inviteRole,
        // Omitir targetCustomerId cuando se elige "Mi organización": el backend asigna el usuario
        // al nodo del propio invitador.
        targetCustomerId: inviteCustomerId || undefined
      });
      // Cerrar el formulario y abrir el aviso de un solo uso con la contraseña temporal y link de invitación.
      setIsInviteModalOpen(false);
      resetInviteForm();
      setCopiedPwd(false);
      setCopiedLink(false);
      setCreatedUser(created);
      // Refrescar la lista para que aparezca el usuario recién creado.
      load();
    } catch (err) {
      // Mensaje de negocio del backend (username tomado, rol inválido, cliente fuera de alcance…).
      setInviteError((err as Error).message || 'No se pudo crear el usuario.');
    } finally {
      setInviteLoading(false);
    }
  };

  const copyTemporaryPassword = async () => {
    if (!createdUser) return;
    try {
      await navigator.clipboard.writeText(createdUser.temporaryPassword);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const copyInvitationLink = async () => {
    if (!createdUser?.invitationLink) return;
    try {
      await navigator.clipboard.writeText(createdUser.invitationLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      /* ignore */
    }
  };

  // Cerrar el aviso DESCARTA la contraseña del estado (appsec: no se conserva tras cerrar).
  const dismissCreatedUser = () => {
    setCreatedUser(null);
    setCopiedPwd(false);
    setCopiedLink(false);
  };

  const columns: Column<TenantUser>[] = [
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
      key: 'customer',
      header: 'Cliente',
      render: (u) =>
        u.customerName ? (
          <span className="flex items-center gap-1.5 text-xs text-[var(--iot-ink-primary)]">
            <Building2 className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />
            {u.customerName}
          </span>
        ) : (
          <span className="text-xs text-[var(--iot-ink-tertiary)]">—</span>
        )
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

            <Button variant="primary" size="sm" icon={UserPlus} onClick={openInviteModal}>
              Dar de Alta Usuario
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
                description="Da de alta nuevos miembros de tu organización para delegar responsabilidades."
                action={
                  <Button variant="primary" icon={UserPlus} onClick={openInviteModal}>
                    Dar de Alta al Primer Usuario
                  </Button>
                }
              />
            </Panel>
          )}

          {state === 'ready' && users.length > 0 && (
            <Panel padded={false} title="Cuentas con Acceso a la Organización">
              <DataTable columns={columns} rows={users} rowKey={(u) => u.id} />
            </Panel>
          )}
        </>
      ) : (
        /* Matriz de Roles y Permisos (UI.md §5) */
        <div className="space-y-4">
          <Panel title="Roles y Capacidades de Acceso">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {SYSTEM_ROLES.map((r) => (
                <div
                  key={r.role}
                  className="flex flex-col justify-between rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-4 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-[var(--iot-ink-primary)]">{r.role}</h4>
                      <Badge tone={r.badge}>Organización</Badge>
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

      {/* Modal: Alta de usuario (formulario real contra POST /api/v1/users) */}
      {isInviteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-user-title"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => !inviteLoading && setIsInviteModalOpen(false)}
          />
          <div
            ref={inviteDialogRef}
            tabIndex={-1}
            className="relative w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-xl focus:outline-none"
          >
            <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[var(--iot-primary)]" />
                <h3 id="invite-user-title" className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  Dar de Alta Usuario
                </h3>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                disabled={inviteLoading}
                className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="invite-username" className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Nombre de Usuario
                </label>
                <TextInput
                  id="invite-username"
                  placeholder="Ej. cmendoza"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  autoComplete="off"
                  required
                />
              </div>

              <div>
                <label htmlFor="invite-fullname" className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Nombre Completo
                </label>
                <TextInput
                  id="invite-fullname"
                  placeholder="Ej. Carlos Mendoza"
                  value={inviteFullName}
                  onChange={(e) => setInviteFullName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="invite-email" className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Correo
                </label>
                <TextInput
                  id="invite-email"
                  type="email"
                  placeholder="carlos@empresa.com"
                  icon={Mail}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>

              <div>
                <label htmlFor="invite-role" className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Rol
                </label>
                <SelectInput
                  id="invite-role"
                  className="w-full"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </SelectInput>
                <p className="mt-1 text-[11px] text-[var(--iot-ink-tertiary)]">
                  {ASSIGNABLE_ROLES.find((r) => r.value === inviteRole)?.desc}
                </p>
              </div>

              <div>
                <label htmlFor="invite-customer" className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                  Cliente / Organización
                </label>
                <SelectInput
                  id="invite-customer"
                  icon={Building2}
                  className="w-full"
                  value={inviteCustomerId}
                  onChange={(e) => setInviteCustomerId(e.target.value)}
                >
                  <option value="">Mi organización (por defecto)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id} disabled={!c.isActive}>
                      {'\u00A0\u00A0'.repeat(c.level)}
                      {c.name}
                      {c.isActive ? '' : ' (inactivo)'}
                    </option>
                  ))}
                </SelectInput>
                <p className="mt-1 text-[11px] text-[var(--iot-ink-tertiary)]">
                  El usuario pertenecerá a este cliente. Deja "Mi organización" para asignarlo a tu propio nivel.
                </p>
              </div>

              {inviteError && (
                <div
                  className="flex items-start gap-2 rounded-lg border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-2.5 text-xs text-[var(--iot-danger)]"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                  <span>{inviteError}</span>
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
                <Button type="submit" variant="primary" icon={UserPlus} loading={inviteLoading}>
                  Crear Usuario
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Aviso de UN SOLO USO: contraseña temporal del usuario recién creado */}
      {createdUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="created-user-title"
        >
          {/*
            Footgun de un solo uso: el fondo NO cierra el aviso. La contraseña temporal
            sólo puede descartarse con el botón explícito "Entendido, ya la guardé", para
            evitar perderla de forma irrecuperable por un clic accidental en el backdrop.
          */}
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
          <div
            ref={createdDialogRef}
            tabIndex={-1}
            className="relative w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-xl focus:outline-none"
          >
            <div className="flex items-center gap-2 border-b border-[var(--iot-surface-border)] pb-3">
              <ShieldCheck className="h-5 w-5 text-[var(--iot-success)]" />
              <h3 id="created-user-title" className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                Usuario creado
              </h3>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Usuario</span>
                  <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{createdUser.username}</code>
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Rol</span>
                  <span className="text-[var(--iot-ink-primary)]">{createdUser.roleName}</span>
                </div>
              </div>

              <div className="rounded-md border border-[color:var(--iot-warning)]/40 bg-[color:var(--iot-warning)]/10 p-3">
                <div className="mb-1.5 flex items-center gap-2">
                  <KeyRound className="h-3.5 w-3.5 text-[var(--iot-warning)]" />
                  <span className="text-xs font-medium text-[var(--iot-ink-primary)]">
                    Contraseña temporal (se muestra una sola vez)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <code className="iot-mono flex-1 select-all break-all rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 py-1.5 text-[13px] text-[var(--iot-ink-primary)]">
                    {createdUser.temporaryPassword}
                  </code>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copiedPwd ? Check : Copy}
                    onClick={copyTemporaryPassword}
                    title="Copiar contraseña"
                  >
                    {copiedPwd ? 'Copiado' : 'Copiar'}
                  </Button>
                </div>
              </div>

              {createdUser.invitationLink && (
                <div className="rounded-md border border-[var(--iot-primary)]/40 bg-[var(--iot-primary)]/10 p-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <LinkIcon className="h-3.5 w-3.5 text-[var(--iot-primary)]" />
                      <span className="text-xs font-medium text-[var(--iot-ink-primary)]">
                        Enlace de invitación (fijar contraseña)
                      </span>
                    </div>
                    <span className="text-[10px] text-[var(--iot-ink-secondary)]">Válido por 7 días</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <code
                      className="iot-mono flex-1 select-all truncate rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 py-1.5 text-[11px] text-[var(--iot-ink-primary)]"
                      title={createdUser.invitationLink}
                    >
                      {createdUser.invitationLink}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={copiedLink ? Check : Copy}
                      onClick={copyInvitationLink}
                      title="Copiar enlace de invitación"
                    >
                      {copiedLink ? 'Copiado' : 'Copiar'}
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 text-[11px] text-[var(--iot-ink-tertiary)]">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>
                  {createdUser.notice ||
                    'Esta contraseña temporal se muestra una sola vez. Entrégala al usuario por un canal seguro; deberá cambiarla al iniciar sesión.'}
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end border-t border-[var(--iot-surface-border)] pt-4">
              <Button id="created-user-confirm" variant="primary" onClick={dismissCreatedUser}>
                Entendido, ya la guardé
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsersPage;
