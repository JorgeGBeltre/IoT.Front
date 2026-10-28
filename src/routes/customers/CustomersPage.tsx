import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Pencil,
  Power,
  ChevronRight,
  ChevronDown,
  AlertCircle,
  RefreshCw,
  Loader2,
  X,
  Check,
  FolderTree
} from 'lucide-react';
import { api } from '../../services/api';
import type { Customer } from '../../types';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  TextInput,
  cn
} from '../../shared/ui';

type LoadState = 'loading' | 'error' | 'ready';

/** Nodo del árbol de clientes, derivado de la lista plana del backend. */
interface CustomerNode extends Customer {
  children: CustomerNode[];
}

type ModalState =
  | { mode: 'create'; parent: Customer | null }
  | { mode: 'rename'; target: Customer }
  | { mode: 'move'; target: Customer }
  | null;

/**
 * Construye el árbol de clientes a partir de la lista plana. Usa `parentCustomerId`
 * para enlazar hijos y, cuando un padre no está en la lista acotada (porque el usuario
 * sólo ve su subconjunto), promueve el nodo como raíz visible. El orden se estabiliza
 * por nivel y nombre para una presentación consistente.
 */
function buildCustomerTree(flat: Customer[]): CustomerNode[] {
  const byId = new Map<string, CustomerNode>();
  flat.forEach((c) => byId.set(c.id, { ...c, children: [] }));

  const roots: CustomerNode[] = [];
  byId.forEach((node) => {
    const parentId = node.parentCustomerId;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  const sortNodes = (nodes: CustomerNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(roots);

  return roots;
}

function findNode(nodes: CustomerNode[], id: string): CustomerNode | undefined {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findNode(n.children, id);
    if (found) return found;
  }
  return undefined;
}

function getSubtreeIds(target: CustomerNode): Set<string> {
  const ids = new Set<string>([target.id]);
  const walk = (node: CustomerNode) => {
    node.children.forEach((c) => {
      ids.add(c.id);
      walk(c);
    });
  };
  walk(target);
  return ids;
}

/**
 * Gestión de la jerarquía de clientes/organizaciones. Muestra un árbol navegable de
 * NOMBRES comerciales (concepto de negocio) con sangría por nivel; no expone ningún
 * detalle interno de cómo se almacena esa jerarquía. El acceso es sólo para admins
 * (gating de UX); la autorización real la aplica el backend.
 */
export const CustomersPage: React.FC = () => {
  const [state, setState] = useState<LoadState>('loading');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<ModalState>(null);

  // Estado del modal (crear / renombrar / mover)
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formParentId, setFormParentId] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Id del nodo sobre el que hay una operación de activación en curso.
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const data = await api.getCustomers();
      setCustomers(data);
      setState('ready');
    } catch (e) {
      setError((e as Error).message || 'No se pudieron cargar los clientes.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const tree = useMemo(() => buildCustomerTree(customers), [customers]);
  const activeCount = customers.filter((c) => c.isActive).length;

  // Candidatos válidos como nuevo padre al reubicar: excluye el propio nodo y todo su subárbol
  const moveCandidates = useMemo(() => {
    if (modal?.mode !== 'move') return [];
    const targetNode = findNode(tree, modal.target.id);
    const excludedIds = targetNode ? getSubtreeIds(targetNode) : new Set([modal.target.id]);
    return customers.filter((c) => !excludedIds.has(c.id));
  }, [customers, tree, modal]);

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreate = (parent: Customer | null) => {
    setFormName('');
    setFormCode('');
    setFormParentId('');
    setFormError('');
    setModal({ mode: 'create', parent });
  };

  const openRename = (target: Customer) => {
    setFormName(target.name);
    setFormCode('');
    setFormParentId('');
    setFormError('');
    setModal({ mode: 'rename', target });
  };

  const openMove = (target: Customer) => {
    setFormName(target.name);
    setFormCode('');
    setFormParentId(target.parentCustomerId || '');
    setFormError('');
    setModal({ mode: 'move', target });
  };

  const closeModal = () => {
    if (formSubmitting) return;
    setModal(null);
  };

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;

    setFormSubmitting(true);
    setFormError('');
    try {
      if (modal.mode === 'move') {
        await api.reparentCustomer(modal.target.id, formParentId || null);
      } else {
        if (!formName.trim()) {
          setFormError('El nombre es obligatorio.');
          setFormSubmitting(false);
          return;
        }
        if (modal.mode === 'create') {
          await api.createCustomer({
            parentCustomerId: modal.parent?.id,
            name: formName.trim(),
            code: formCode.trim() ? formCode.trim() : undefined
          });
        } else {
          await api.updateCustomer(modal.target.id, { name: formName.trim() });
        }
      }
      setModal(null);
      await load();
    } catch (err) {
      setFormError((err as Error).message || 'No se pudo guardar.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleToggleActive = async (node: Customer) => {
    setActionError('');
    setTogglingId(node.id);
    try {
      await api.updateCustomer(node.id, { isActive: !node.isActive });
      await load();
    } catch (err) {
      // El backend rechaza, p.ej., desactivar el cliente raíz: mostramos su mensaje.
      setActionError((err as Error).message || 'No se pudo cambiar el estado del cliente.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clientes y Organizaciones"
        subtitle="Estructura tu cuenta por clientes y sub-clientes. Cada nivel agrupa sus propios dispositivos y usuarios dentro de tu organización."
        icon={Building2}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} disabled={state === 'loading'}>
              Actualizar
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => openCreate(null)}>
              Nuevo cliente
            </Button>
          </div>
        }
      />

      {actionError && (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-3 text-xs text-[var(--iot-danger)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
          <button
            onClick={() => setActionError('')}
            className="ml-auto text-[var(--iot-danger)]/70 hover:text-[var(--iot-danger)]"
            aria-label="Descartar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {state === 'ready' && customers.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Panel>
            <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              Clientes
            </span>
            <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-ink-primary)]">
              {customers.length}
            </div>
          </Panel>
          <Panel>
            <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              Activos
            </span>
            <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-success)]">
              {activeCount}
            </div>
          </Panel>
          <Panel>
            <span className="text-[11px] uppercase tracking-wide text-[var(--iot-ink-secondary)]">
              Inactivos
            </span>
            <div className="mt-2 iot-mono text-2xl font-bold text-[var(--iot-warning)]">
              {customers.length - activeCount}
            </div>
          </Panel>
        </div>
      )}

      {state === 'loading' && (
        <Panel padded={false}>
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </Panel>
      )}

      {state === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudieron cargar los clientes"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {state === 'ready' && customers.length === 0 && (
        <Panel>
          <EmptyState
            icon={Building2}
            title="Aún no hay clientes"
            description="Crea tu primer cliente para empezar a organizar tus dispositivos y equipos por organización."
            action={
              <Button variant="primary" icon={Plus} onClick={() => openCreate(null)}>
                Crear primer cliente
              </Button>
            }
          />
        </Panel>
      )}

      {state === 'ready' && customers.length > 0 && (
        <Panel padded={false} title="Jerarquía de clientes">
          <ul className="divide-y divide-[var(--iot-surface-border)]">
            {tree.map((node) => (
              <CustomerTreeRow
                key={node.id}
                node={node}
                depth={0}
                collapsed={collapsed}
                togglingId={togglingId}
                onToggleCollapse={toggleCollapse}
                onAddChild={openCreate}
                onRename={openRename}
                onMove={openMove}
                onToggleActive={handleToggleActive}
              />
            ))}
          </ul>
        </Panel>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative w-full max-w-md rounded-2xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-3">
              <div className="flex items-center gap-2">
                {modal.mode === 'create' ? (
                  <Plus className="h-5 w-5 text-[var(--iot-primary)]" />
                ) : modal.mode === 'move' ? (
                  <FolderTree className="h-5 w-5 text-[var(--iot-primary)]" />
                ) : (
                  <Pencil className="h-5 w-5 text-[var(--iot-primary)]" />
                )}
                <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  {modal.mode === 'create'
                    ? modal.parent
                      ? `Nuevo sub-cliente de “${modal.parent.name}”`
                      : 'Nuevo cliente'
                    : modal.mode === 'move'
                    ? `Reubicar “${modal.target.name}”`
                    : `Renombrar “${modal.target.name}”`}
                </h3>
              </div>
              <button
                onClick={closeModal}
                className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="mt-4 space-y-3.5">
              {modal.mode === 'create' && !modal.parent && (
                <p className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-secondary)]">
                  Se creará como cliente de nivel superior dentro de tu organización.
                </p>
              )}

              {modal.mode === 'move' ? (
                <div className="space-y-3">
                  <p className="rounded-lg bg-[var(--iot-surface-2)] p-2.5 text-[11px] text-[var(--iot-ink-secondary)]">
                    Al reubicar este cliente, todos sus sub-clientes, dispositivos y usuarios asociados se trasladarán junto con él en la jerarquía.
                  </p>
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Organización padre destino
                    </label>
                    <select
                      value={formParentId}
                      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFormParentId(e.target.value)}
                      className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
                    >
                      <option value="">Organización principal (raíz)</option>
                      {moveCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {'— '.repeat(c.level) + c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Nombre del cliente
                    </label>
                    <TextInput
                      autoFocus
                      placeholder="Ej. Transportes del Caribe"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      required
                    />
                  </div>

                  {modal.mode === 'create' && (
                    <div>
                      <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                        Código (opcional)
                      </label>
                      <TextInput
                        placeholder="Ej. TDC-01"
                        value={formCode}
                        onChange={(e) => setFormCode(e.target.value)}
                      />
                      <span className="mt-1 block text-[11px] text-[var(--iot-ink-tertiary)]">
                        Identificador corto para reportes. Puedes dejarlo vacío.
                      </span>
                    </div>
                  )}
                </>
              )}

              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] p-2.5 text-xs text-[var(--iot-danger)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-[var(--iot-surface-border)] pt-4">
                <Button type="button" variant="ghost" onClick={closeModal} disabled={formSubmitting}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  icon={formSubmitting ? Loader2 : Check}
                  loading={formSubmitting}
                >
                  {modal.mode === 'create'
                    ? 'Crear cliente'
                    : modal.mode === 'move'
                    ? 'Reubicar organización'
                    : 'Guardar'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface CustomerTreeRowProps {
  node: CustomerNode;
  depth: number;
  collapsed: Set<string>;
  togglingId: string | null;
  onToggleCollapse: (id: string) => void;
  onAddChild: (parent: Customer) => void;
  onRename: (target: Customer) => void;
  onMove: (target: Customer) => void;
  onToggleActive: (node: Customer) => void;
}

const CustomerTreeRow: React.FC<CustomerTreeRowProps> = ({
  node,
  depth,
  collapsed,
  togglingId,
  onToggleCollapse,
  onAddChild,
  onRename,
  onMove,
  onToggleActive
}) => {
  const hasChildren = node.children.length > 0;
  const isCollapsed = collapsed.has(node.id);
  const isToggling = togglingId === node.id;

  return (
    <li>
      <div
        className={cn(
          'group flex items-center gap-2 px-3 py-2.5 transition-colors hover:bg-[var(--iot-surface-2)]/60',
          !node.isActive && 'opacity-60'
        )}
        style={{ paddingLeft: `${depth * 22 + 12}px` }}
      >
        {hasChildren ? (
          <button
            onClick={() => onToggleCollapse(node.id)}
            className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-3)] hover:text-[var(--iot-ink-primary)]"
            aria-label={isCollapsed ? 'Expandir' : 'Contraer'}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
        )}

        <Building2
          className={cn(
            'h-4 w-4 flex-shrink-0',
            depth === 0 ? 'text-[var(--iot-primary)]' : 'text-[var(--iot-ink-tertiary)]'
          )}
        />

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-sm font-medium text-[var(--iot-ink-primary)]">
            {node.name}
          </span>
          {node.code && (
            <code className="iot-mono rounded bg-[var(--iot-surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--iot-ink-secondary)]">
              {node.code}
            </code>
          )}
          {hasChildren && (
            <span className="text-[11px] text-[var(--iot-ink-tertiary)]">
              {node.children.length} sub-cliente{node.children.length === 1 ? '' : 's'}
            </span>
          )}
          {!node.isActive && <Badge tone="warning">Inactivo</Badge>}
        </div>

        <div className="flex flex-shrink-0 items-center gap-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            onClick={() => onAddChild(node)}
            className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-3)] hover:text-[var(--iot-primary)]"
            title="Agregar sub-cliente"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Sub-cliente</span>
          </button>
          <button
            onClick={() => onRename(node)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-3)] hover:text-[var(--iot-ink-primary)]"
            title="Renombrar"
            aria-label="Renombrar"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {node.parentCustomerId !== null && (
            <button
              onClick={() => onMove(node)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-3)] hover:text-[var(--iot-primary)]"
              title="Reubicar en jerarquía"
              aria-label="Reubicar en jerarquía"
            >
              <FolderTree className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            onClick={() => onToggleActive(node)}
            disabled={isToggling}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--iot-surface-3)] disabled:cursor-not-allowed disabled:opacity-50',
              node.isActive
                ? 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-danger)]'
                : 'text-[var(--iot-success)] hover:text-[var(--iot-success)]'
            )}
            title={node.isActive ? 'Desactivar cliente' : 'Activar cliente'}
            aria-label={node.isActive ? 'Desactivar cliente' : 'Activar cliente'}
          >
            {isToggling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {hasChildren && !isCollapsed && (
        <ul>
          {node.children.map((child) => (
            <CustomerTreeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              collapsed={collapsed}
              togglingId={togglingId}
              onToggleCollapse={onToggleCollapse}
              onAddChild={onAddChild}
              onRename={onRename}
              onMove={onMove}
              onToggleActive={onToggleActive}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export default CustomersPage;
