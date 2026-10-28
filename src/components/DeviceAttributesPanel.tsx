import React, { useCallback, useEffect, useState } from 'react';
import {
  RadioTower,
  Briefcase,
  SlidersHorizontal,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  Lock,
  RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import type { DeviceAttributeItem, DeviceAttributes, EditableAttributeScope } from '../types';
import { Badge, Button, EmptyState, Panel, Skeleton, TextInput, cn } from '../shared/ui';

export interface DeviceAttributesPanelProps {
  deviceId: string;
  /**
   * Gating de UX: sólo los administradores ven los controles de edición. La autorización
   * REAL la aplica el backend (política DeviceManage); esto únicamente evita mostrar
   * acciones que el usuario no podría completar.
   */
  canEdit?: boolean;
}

type LoadState = 'loading' | 'error' | 'ready';
type Feedback = { tone: 'success' | 'error'; message: string } | null;

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

/**
 * Panel de Atributos del dispositivo (P1b). Muestra TRES grupos con etiquetas de negocio;
 * nunca expone la jerga técnica de "scope". El grupo reportado por el dispositivo es sólo lectura;
 * los de negocio y configuración son editables cuando el backend lo permite.
 */
export const DeviceAttributesPanel: React.FC<DeviceAttributesPanelProps> = ({ deviceId, canEdit = false }) => {
  const [state, setState] = useState<LoadState>('loading');
  const [attributes, setAttributes] = useState<DeviceAttributes | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    setError('');
    try {
      const data = await api.getDeviceAttributes(deviceId);
      setAttributes(data);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar los atributos.');
      setState('error');
    }
  }, [deviceId]);

  useEffect(() => {
    load();
  }, [load]);

  if (state === 'loading') {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (state === 'error' || !attributes) {
    return (
      <Panel>
        <EmptyState
          icon={AlertCircle}
          title="No se pudieron cargar los atributos"
          description={error}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={load}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <ReadOnlyAttributeGroup
        title="Reportado por el dispositivo"
        subtitle="Valores que el propio dispositivo informa (p. ej. versión de firmware o identificadores). No se pueden editar desde aquí."
        icon={RadioTower}
        items={attributes.client}
      />

      <EditableAttributeGroup
        title="Datos de negocio"
        subtitle="Información que tú asignas al dispositivo para tu operación (p. ej. responsable, ubicación o número de activo). El dispositivo nunca la ve."
        icon={Briefcase}
        scope="server"
        items={attributes.server}
        deviceId={deviceId}
        canEdit={canEdit}
        onChanged={load}
      />

      <EditableAttributeGroup
        title="Configuración del dispositivo"
        subtitle="Ajustes deseados que preparas para el dispositivo."
        icon={SlidersHorizontal}
        scope="shared"
        items={attributes.shared}
        deviceId={deviceId}
        canEdit={canEdit}
        onChanged={load}
        note="Los ajustes se guardan como estado deseado en la plataforma y se transmiten automáticamente al dispositivo físico según su protocolo (MQTT, TCP o HTTP)."
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Grupo de sólo lectura (reportado por el dispositivo)                       */
/* -------------------------------------------------------------------------- */
const ReadOnlyAttributeGroup: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  items: DeviceAttributeItem[];
}> = ({ title, subtitle, icon: Icon, items }) => (
  <Panel
    title={title}
    subtitle={subtitle}
    actions={
      <Badge tone="neutral">
        <Lock className="h-3 w-3" />
        Sólo lectura
      </Badge>
    }
  >
    {items.length === 0 ? (
      <EmptyState
        icon={Icon}
        title="Sin datos del dispositivo"
        description="El dispositivo aún no ha reportado información de este tipo."
      />
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-[var(--iot-surface-border)] text-left text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              <th scope="col" className="px-3 py-2 font-medium">Clave</th>
              <th scope="col" className="px-3 py-2 font-medium">Valor</th>
              <th scope="col" className="px-3 py-2 font-medium">Última actualización</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.key} className="border-b border-[var(--iot-surface-border)]">
                <td className="px-3 py-2 align-top font-medium text-[var(--iot-ink-primary)]">{item.key}</td>
                <td className="iot-mono px-3 py-2 align-top text-[var(--iot-ink-primary)] break-all">{item.value}</td>
                <td className="px-3 py-2 align-top text-[var(--iot-ink-tertiary)] whitespace-nowrap">
                  {formatWhen(item.lastUpdatedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </Panel>
);

/* -------------------------------------------------------------------------- */
/* Grupo editable (negocio / configuración)                                   */
/* -------------------------------------------------------------------------- */
const EditableAttributeGroup: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  scope: EditableAttributeScope;
  items: DeviceAttributeItem[];
  deviceId: string;
  canEdit: boolean;
  onChanged: () => Promise<void> | void;
  note?: string;
}> = ({ title, subtitle, icon: Icon, scope, items, deviceId, canEdit, onChanged, note }) => {
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);

  // Edición en línea
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const editInputRef = React.useRef<HTMLInputElement | null>(null);

  // Confirmación de borrado
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // Alta de atributo
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');

  const resetAdd = () => {
    setNewKey('');
    setNewValue('');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = newKey.trim();
    if (!key) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.setDeviceAttributes(deviceId, scope, { [key]: newValue });
      resetAdd();
      await onChanged();
      setFeedback({ tone: 'success', message: `Atributo "${key}" guardado.` });
    } catch (err) {
      setFeedback({ tone: 'error', message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (item: DeviceAttributeItem) => {
    setDeletingKey(null);
    setEditingKey(item.key);
    setEditingValue(item.value);
    setFeedback(null);
    setTimeout(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }, 50);
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setEditingValue('');
  };

  const handleSaveEdit = async (key: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.setDeviceAttributes(deviceId, scope, { [key]: editingValue });
      cancelEdit();
      await onChanged();
      setFeedback({ tone: 'success', message: `Atributo "${key}" actualizado.` });
    } catch (err) {
      setFeedback({ tone: 'error', message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (key: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.deleteDeviceAttribute(deviceId, scope, key);
      if (editingKey === key) cancelEdit();
      setDeletingKey(null);
      await onChanged();
      setFeedback({ tone: 'success', message: `Atributo "${key}" eliminado.` });
    } catch (err) {
      setFeedback({ tone: 'error', message: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={title}
      subtitle={subtitle}
      actions={canEdit ? <Badge tone="accent">Editable</Badge> : undefined}
    >
      <div className="space-y-4">
        {note && (
          <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-warning)]/30 bg-[color:var(--iot-warning)]/10 p-3 text-xs text-[var(--iot-ink-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--iot-warning)]" />
            <span className="leading-relaxed">{note}</span>
          </div>
        )}

        {items.length === 0 ? (
          <EmptyState
            icon={Icon}
            title="Sin atributos todavía"
            description={
              canEdit
                ? 'Añade el primero con el formulario de abajo.'
                : 'Aún no hay atributos definidos para este dispositivo.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b border-[var(--iot-surface-border)] text-left text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
                  <th scope="col" className="px-3 py-2 font-medium">Clave</th>
                  <th scope="col" className="px-3 py-2 font-medium">Valor</th>
                  <th scope="col" className="px-3 py-2 font-medium">Última actualización</th>
                  {canEdit && (
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      Acciones
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isEditing = editingKey === item.key;
                  return (
                    <tr key={item.key} className="border-b border-[var(--iot-surface-border)] align-top">
                      <td className="px-3 py-2 font-medium text-[var(--iot-ink-primary)] break-all">{item.key}</td>
                      <td className="px-3 py-2">
                        {isEditing ? (
                          <TextInput
                            ref={(el) => {
                              editInputRef.current = el;
                              if (el) {
                                requestAnimationFrame(() => {
                                  el.focus();
                                  el.select();
                                });
                              }
                            }}
                            autoFocus
                            aria-label={`Valor de ${item.key}`}
                            value={editingValue}
                            onChange={(ev) => setEditingValue(ev.target.value)}
                            onKeyDown={(ev) => {
                              if (ev.key === 'Enter') {
                                ev.preventDefault();
                                handleSaveEdit(item.key);
                              } else if (ev.key === 'Escape') {
                                ev.preventDefault();
                                cancelEdit();
                              }
                            }}
                            disabled={busy}
                          />
                        ) : (
                          <span className="iot-mono text-[var(--iot-ink-primary)] break-all">{item.value || '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[var(--iot-ink-tertiary)] whitespace-nowrap">
                        {formatWhen(item.lastUpdatedAt)}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1.5">
                            {isEditing ? (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  icon={Check}
                                  loading={busy}
                                  onClick={() => handleSaveEdit(item.key)}
                                >
                                  Guardar
                                </Button>
                                <Button variant="ghost" size="sm" icon={X} disabled={busy} onClick={cancelEdit}>
                                  Cancelar
                                </Button>
                              </>
                            ) : deletingKey === item.key ? (
                              <div className="flex items-center gap-1.5 rounded-md border border-[var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 px-2 py-1">
                                <span className="text-[11px] font-medium text-[var(--iot-danger)]">
                                  ¿Eliminar &quot;{item.key}&quot;?
                                </span>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  icon={Check}
                                  loading={busy}
                                  onClick={() => handleDelete(item.key)}
                                  aria-label={`Confirmar eliminar ${item.key}`}
                                  autoFocus
                                >
                                  Sí
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  icon={X}
                                  disabled={busy}
                                  onClick={() => setDeletingKey(null)}
                                  aria-label="Cancelar eliminación"
                                >
                                  No
                                </Button>
                              </div>
                            ) : (
                              <>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  icon={Pencil}
                                  disabled={busy}
                                  onClick={() => startEdit(item)}
                                  aria-label={`Editar ${item.key}`}
                                >
                                  Editar
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  icon={Trash2}
                                  disabled={busy}
                                  onClick={() => {
                                    if (editingKey === item.key) cancelEdit();
                                    setDeletingKey(item.key);
                                  }}
                                  aria-label={`Eliminar ${item.key}`}
                                >
                                  Eliminar
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && (
          <form
            onSubmit={handleAdd}
            className="flex flex-col gap-2 border-t border-[var(--iot-surface-border)] pt-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor={`attr-key-${scope}`}
                className="mb-1 block text-xs font-medium text-[var(--iot-ink-secondary)]"
              >
                Clave
              </label>
              <TextInput
                id={`attr-key-${scope}`}
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="p. ej. responsable"
                disabled={busy}
                required
              />
            </div>
            <div className="flex-1">
              <label
                htmlFor={`attr-value-${scope}`}
                className="mb-1 block text-xs font-medium text-[var(--iot-ink-secondary)]"
              >
                Valor
              </label>
              <TextInput
                id={`attr-value-${scope}`}
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="p. ej. Juan Pérez"
                disabled={busy}
              />
            </div>
            <Button variant="primary" type="submit" icon={Plus} loading={busy} disabled={!newKey.trim()}>
              Añadir
            </Button>
          </form>
        )}

        {!canEdit && items.length > 0 && (
          <p className="border-t border-[var(--iot-surface-border)] pt-3 text-xs text-[var(--iot-ink-tertiary)]">
            Sólo los administradores pueden modificar estos atributos.
          </p>
        )}

        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'flex items-center gap-2 rounded-lg border p-2.5 text-xs',
              feedback.tone === 'success'
                ? 'border-[var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]'
                : 'border-[var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 text-[var(--iot-danger)]'
            )}
          >
            {feedback.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>
    </Panel>
  );
};

export default DeviceAttributesPanel;
