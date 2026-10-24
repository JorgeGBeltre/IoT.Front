import React, { useState } from 'react';
import {
  GitBranch,
  Plus,
  Play,
  Pause,
  Clock,
  Zap,
  Sliders,
  Bell,
  Trash2,
  CheckCircle2,
  Workflow
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  Switch,
  DataTable,
  Column,
  EmptyState
} from '../../shared/ui';

interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  condition: string;
  action: string;
  isActive: boolean;
  lastExecutedAt?: string;
  executionCount: number;
}

/**
 * Automations — Constructor visual y reglas operativas
 * Lógica: Cuando ocurre un evento → si se cumplen condiciones → ejecutar acciones
 */
export const AutomationsPage: React.FC = () => {
  const [rules, setRules] = useState<AutomationRule[]>([
    {
      id: 'rule-1',
      name: 'Alerta por desconexión prolongada',
      trigger: 'Dispositivo queda offline',
      condition: 'Duración > 5 minutos',
      action: 'Crear alerta crítica y notificar vía Webhook',
      isActive: true,
      lastExecutedAt: 'Hace 2 horas',
      executionCount: 14
    },
    {
      id: 'rule-2',
      name: 'Exceso de velocidad en flota',
      trigger: 'Telemetría GPS recibida',
      condition: 'Velocidad > 90 km/h',
      action: 'Registrar evento de exceso y alertar operador',
      isActive: true,
      lastExecutedAt: 'Hace 45 minutos',
      executionCount: 8
    },
    {
      id: 'rule-3',
      name: 'Corte de seguridad de gas GLP',
      trigger: 'Sensor de presión reporta anomalía',
      condition: 'Presión < 1.5 bar ó > 8.0 bar',
      action: 'Activar relé de corte automático (RelaySwitch)',
      isActive: false,
      lastExecutedAt: 'Ayer',
      executionCount: 2
    }
  ]);

  const toggleRule = (id: string) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r))
    );
  };

  const columns: Column<AutomationRule>[] = [
    {
      key: 'name',
      header: 'Nombre de la Regla',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{r.name}</span>
          <span className="text-[11px] text-[var(--iot-text-secondary)]">ID: {r.id}</span>
        </div>
      )
    },
    {
      key: 'logic',
      header: 'Lógica (Disparador → Condición → Acción)',
      render: (r) => (
        <div className="flex flex-col gap-0.5 text-xs text-[var(--iot-text-secondary)]">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-[var(--iot-primary-soft)] px-1.5 py-0.2 font-semibold text-[var(--iot-primary)]">
              SI
            </span>
            <span>{r.trigger}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-[var(--iot-warning-soft)] px-1.5 py-0.2 font-semibold text-[var(--iot-warning)]">
              Y
            </span>
            <span>{r.condition}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-[var(--iot-success-soft)] px-1.5 py-0.2 font-semibold text-[var(--iot-success)]">
              ENTONCES
            </span>
            <span>{r.action}</span>
          </div>
        </div>
      )
    },
    {
      key: 'executions',
      header: 'Ejecuciones',
      render: (r) => (
        <div className="flex flex-col text-xs">
          <span className="iot-mono font-medium">{r.executionCount} veces</span>
          <span className="text-[10px] text-[var(--iot-text-tertiary)]">{r.lastExecutedAt || 'Sin ejecuciones'}</span>
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (r) => (
        <Switch
          size="sm"
          checked={r.isActive}
          onChange={() => toggleRule(r.id)}
          label={r.isActive ? 'Activa' : 'Pausada'}
        />
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Motor de Automatizaciones"
        subtitle="Constructor visual de reglas reactivas para control de dispositivos, alertas y notificaciones."
        icon={Workflow}
        actions={
          <Button variant="primary" icon={Plus}>
            Nueva Automatización
          </Button>
        }
      />

      <Panel title="Reglas Operativas Configuradas">
        <DataTable
          columns={columns}
          rows={rules}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={Workflow}
              title="Sin automatizaciones configuradas"
              description="Define tu primera regla reactiva para automatizar acciones ante eventos de telemetría."
            />
          }
        />
      </Panel>
    </div>
  );
};
