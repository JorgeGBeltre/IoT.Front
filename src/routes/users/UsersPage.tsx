import React, { useEffect, useState } from 'react';
import { Users, RefreshCw, AlertCircle, Lock, UserCheck, UserX } from 'lucide-react';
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
  type Column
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

export const UsersPage: React.FC = () => {
  const [state, setState] = useState<LoadState>('loading');
  const [users, setUsers] = useState<UserListItemDto[]>([]);
  const [error, setError] = useState<string>('');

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

  const columns: Column<UserListItemDto>[] = [
    {
      key: 'name',
      header: 'Usuario',
      render: (u) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-[var(--iot-ink-primary)]">{u.fullName || u.username}</span>
          <span className="text-[11px] text-[var(--iot-ink-tertiary)]">{u.email}</span>
        </div>
      )
    },
    {
      key: 'username',
      header: 'Login',
      render: (u) => <code className="iot-mono text-xs text-[var(--iot-ink-primary)]">{u.username}</code>
    },
    {
      key: 'role',
      header: 'Rol',
      render: (u) => <Badge tone="accent">{u.roleName || '—'}</Badge>
    },
    {
      key: 'status',
      header: 'Estado',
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
      header: 'Intentos fallidos',
      render: (u) => (
        <span
          className={
            u.failedLoginAttempts > 0
              ? 'iot-mono text-[var(--iot-warning)]'
              : 'iot-mono text-[var(--iot-ink-secondary)]'
          }
        >
          {u.failedLoginAttempts}
        </span>
      )
    },
    {
      key: 'created',
      header: 'Alta',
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
        title="Usuarios"
        subtitle="Cuentas con acceso al tenant actual. El alta de usuarios se realiza vía flujo de invitación por correo."
        icon={Users}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} loading={state === 'loading'}>
            Actualizar
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Panel>
            <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">Total</span>
            <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-ink-primary)]">
              {summary.total}
            </div>
          </Panel>
          <Panel>
            <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              <UserCheck className="h-3 w-3" /> Activos
            </span>
            <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-success)]">
              {summary.active}
            </div>
          </Panel>
          <Panel>
            <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              <Lock className="h-3 w-3" /> Bloqueados
            </span>
            <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-danger)]">
              {summary.locked}
            </div>
          </Panel>
          <Panel>
            <span className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              <UserX className="h-3 w-3" /> Pendiente clave
            </span>
            <div className="mt-2 iot-mono text-2xl font-semibold text-[var(--iot-warning)]">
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
            description="Añade usuarios vía el flujo de invitación por correo del tenant."
          />
        </Panel>
      )}

      {state === 'ready' && users.length > 0 && (
        <Panel padded={false}>
          <DataTable columns={columns} rows={users} rowKey={(u) => u.id} />
        </Panel>
      )}
    </div>
  );
};
