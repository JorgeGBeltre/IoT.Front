import React, { useEffect, useState } from 'react';
import { Network, Plus, RefreshCw, AlertCircle, Trash2, Pencil, X, Save } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  PageHeader,
  Panel,
  SelectInput,
  Skeleton,
  StatusDot,
  TextInput,
  FloatingInput,
  FloatingSelect,
  cn,
  type Column
} from '../../shared/ui';

type MqttProtocol = 'mqtt-v3.1' | 'mqtt-v3.1.1' | 'mqtt-v5';
type AuthMethod = 'none' | 'username-password' | 'x509-mutual-tls' | 'api-key-header';

interface MqttBrokerDto {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: MqttProtocol;
  tlsEnabled: boolean;
  authMethod: AuthMethod;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastSeenAt?: string | null;
}

interface BrokerFormState {
  name: string;
  host: string;
  port: number;
  protocol: MqttProtocol;
  tlsEnabled: boolean;
  authMethod: AuthMethod;
  isActive: boolean;
}

const emptyForm: BrokerFormState = {
  name: '',
  host: '',
  port: 1883,
  protocol: 'mqtt-v3.1.1',
  tlsEnabled: false,
  authMethod: 'username-password',
  isActive: true
};

type ListState = 'loading' | 'error' | 'ready';

export const BrokersPage: React.FC = () => {
  const [listState, setListState] = useState<ListState>('loading');
  const [brokers, setBrokers] = useState<MqttBrokerDto[]>([]);
  const [error, setError] = useState<string>('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<BrokerFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string>('');

  const load = async () => {
    setListState('loading');
    setError('');
    try {
      const res = await apiClient.get<MqttBrokerDto[]>('/brokers');
      setBrokers(res.data ?? []);
      setListState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar los brokers.');
      setListState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (b: MqttBrokerDto) => {
    setEditingId(b.id);
    setForm({
      name: b.name,
      host: b.host,
      port: b.port,
      protocol: b.protocol,
      tlsEnabled: b.tlsEnabled,
      authMethod: b.authMethod,
      isActive: b.isActive
    });
    setFormError('');
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setFormError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editingId) {
        await apiClient.put(`/brokers/${editingId}`, form);
      } else {
        await apiClient.post('/brokers', form);
      }
      await load();
      closeEditor();
    } catch (err) {
      const resp = (err as { response?: { data?: { error?: string } } }).response?.data?.error;
      setFormError(resp ?? (err as Error).message ?? 'No se pudo guardar el broker.');
    } finally {
      setSaving(false);
    }
  };

  const removeBroker = async (b: MqttBrokerDto) => {
    if (!confirm(`¿Eliminar el broker "${b.name}"? Esta acción no se puede deshacer.`)) return;
    try {
      await apiClient.delete(`/brokers/${b.id}`);
      load();
    } catch (err) {
      alert((err as Error).message || 'No se pudo eliminar el broker.');
    }
  };

  const columns: Column<MqttBrokerDto>[] = [
    {
      key: 'name',
      header: 'Broker',
      render: (b) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-[var(--iot-ink-primary)]">{b.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">{b.id.slice(0, 8)}</span>
        </div>
      )
    },
    {
      key: 'endpoint',
      header: 'Endpoint',
      render: (b) => (
        <code className="iot-mono text-xs text-[var(--iot-ink-primary)]">
          {b.tlsEnabled ? 'mqtts' : 'mqtt'}://{b.host}:{b.port}
        </code>
      )
    },
    {
      key: 'proto',
      header: 'Protocolo',
      render: (b) => <Badge tone="accent">{b.protocol.replace('mqtt-', 'MQTT ')}</Badge>
    },
    {
      key: 'auth',
      header: 'Autenticación',
      render: (b) => <span className="text-xs text-[var(--iot-ink-primary)]">{b.authMethod}</span>
    },
    {
      key: 'status',
      header: 'Estado',
      render: (b) => (
        <StatusDot tone={b.isActive ? 'online' : 'offline'} label={b.isActive ? 'Activo' : 'Inactivo'} />
      )
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '110px',
      render: (b) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={Pencil}
            onClick={(e) => {
              e.stopPropagation();
              openEdit(b);
            }}
            title="Editar"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            onClick={(e) => {
              e.stopPropagation();
              removeBroker(b);
            }}
            title="Eliminar"
          />
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Brokers MQTT"
        subtitle="Endpoints MQTT configurados por el tenant: host, puerto, versión del protocolo, autenticación y TLS."
        icon={Network}
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} loading={listState === 'loading'}>
              Actualizar
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreate}>
              Nuevo broker
            </Button>
          </>
        }
      />

      {listState === 'loading' && (
        <Panel padded={false}>
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </Panel>
      )}

      {listState === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudieron cargar los brokers"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {listState === 'ready' && brokers.length === 0 && (
        <Panel>
          <EmptyState
            icon={Network}
            title="No hay brokers registrados"
            description="Añade el primer broker MQTT del que la plataforma consumirá telemetría."
            action={
              <Button variant="primary" icon={Plus} onClick={openCreate}>
                Añadir broker
              </Button>
            }
          />
        </Panel>
      )}

      {listState === 'ready' && brokers.length > 0 && (
        <Panel padded={false}>
          <DataTable columns={columns} rows={brokers} rowKey={(b) => b.id} />
        </Panel>
      )}

      {/* ====================================================================== */}
      {/* FORMULARIO (modal centrado)                                            */}
      {/* ====================================================================== */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 overflow-y-auto">
          <form
            onSubmit={submit}
            className="mt-20 w-full max-w-xl rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-lg"
          >
            <header className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-5 py-3">
              <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                {editingId ? 'Editar broker' : 'Nuevo broker'}
              </h2>
              <button
                type="button"
                onClick={closeEditor}
                className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="space-y-4 p-5">
              {formError && (
                <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <FloatingInput
                label="Nombre del broker"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                maxLength={120}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]">
                <FloatingInput
                  label="Host / Dominio"
                  value={form.host}
                  onChange={(e) => setForm({ ...form, host: e.target.value })}
                  required
                  maxLength={255}
                />
                <FloatingInput
                  label="Puerto"
                  type="number"
                  value={form.port}
                  onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
                  min={1}
                  max={65535}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FloatingSelect
                  label="Protocolo"
                  value={form.protocol}
                  onChange={(e) => setForm({ ...form, protocol: e.target.value as MqttProtocol })}
                >
                  <option value="mqtt-v3.1">MQTT 3.1</option>
                  <option value="mqtt-v3.1.1">MQTT 3.1.1</option>
                  <option value="mqtt-v5">MQTT 5</option>
                </FloatingSelect>

                <FloatingSelect
                  label="Autenticación"
                  value={form.authMethod}
                  onChange={(e) => setForm({ ...form, authMethod: e.target.value as AuthMethod })}
                >
                  <option value="none">Ninguna</option>
                  <option value="username-password">Usuario / clave</option>
                  <option value="x509-mutual-tls">X.509 (mTLS)</option>
                  <option value="api-key-header">API key header</option>
                </FloatingSelect>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex items-start gap-3 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
                  <input
                    type="checkbox"
                    checked={form.tlsEnabled}
                    onChange={(e) => setForm({ ...form, tlsEnabled: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-[var(--iot-accent-500)]"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-[var(--iot-ink-primary)]">TLS activo</span>
                    <span className="text-xs text-[var(--iot-ink-secondary)]">
                      Conexión mqtts:// con certificado verificado.
                    </span>
                  </div>
                </label>
                <label className="flex items-start gap-3 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="mt-0.5 h-4 w-4 accent-[var(--iot-accent-500)]"
                  />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium text-[var(--iot-ink-primary)]">Broker activo</span>
                    <span className="text-xs text-[var(--iot-ink-secondary)]">
                      La plataforma intentará conectar y consumir sus tópicos.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-[var(--iot-surface-border)] px-5 py-3">
              <Button type="button" variant="ghost" onClick={closeEditor}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" icon={Save} loading={saving}>
                {editingId ? 'Guardar cambios' : 'Crear broker'}
              </Button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
};
