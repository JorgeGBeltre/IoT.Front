import React, { useState } from 'react';
import {
  Workflow,
  Plus,
  Play,
  Pause,
  Clock,
  Zap,
  Sliders,
  Bell,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
  Send,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  Switch,
  DataTable,
  Column,
  EmptyState,
  TextInput,
  SelectInput,
  cn
} from '../../shared/ui';
import { useDeviceStore } from '../../shared/store/deviceStore';

export interface AutomationRule {
  id: string;
  name: string;
  triggerType: 'DEVICE_OFFLINE' | 'TELEMETRY_THRESHOLD' | 'GEOFENCE_EVENT' | 'LOW_BATTERY';
  triggerText: string;
  conditionOperator: '>' | '<' | '==' | 'during';
  conditionValue: string;
  conditionText: string;
  actionType: 'CREATE_ALERT' | 'DISPATCH_COMMAND' | 'SEND_WEBHOOK';
  actionText: string;
  isActive: boolean;
  lastExecutedAt?: string;
  executionCount: number;
}

const INITIAL_RULES: AutomationRule[] = [
  {
    id: 'aut_1',
    name: 'Alerta por desconexión prolongada',
    triggerType: 'DEVICE_OFFLINE',
    triggerText: 'Dispositivo queda Offline',
    conditionOperator: 'during',
    conditionValue: '5',
    conditionText: 'Persiste por más de 5 minutos',
    actionType: 'CREATE_ALERT',
    actionText: 'Generar alerta CRÍTICA y notificar a operadores',
    isActive: true,
    lastExecutedAt: 'Hace 40 min',
    executionCount: 16
  },
  {
    id: 'aut_2',
    name: 'Control de exceso de velocidad en flota',
    triggerType: 'TELEMETRY_THRESHOLD',
    triggerText: 'Telemetría GPS recibida (speed_kmh)',
    conditionOperator: '>',
    conditionValue: '90',
    conditionText: 'Velocidad > 90 km/h durante 15 seg',
    actionType: 'CREATE_ALERT',
    actionText: 'Registrar evento de exceso y alertar supervisor',
    isActive: true,
    lastExecutedAt: 'Hace 2 horas',
    executionCount: 7
  },
  {
    id: 'aut_3',
    name: 'Corte de seguridad por sobrepresión GLP',
    triggerType: 'TELEMETRY_THRESHOLD',
    triggerText: 'Sensor de Presión (pressure_bar)',
    conditionOperator: '>',
    conditionValue: '8.5',
    conditionText: 'Presión > 8.5 bar',
    actionType: 'DISPATCH_COMMAND',
    actionText: 'Comando SET_POWER (OFF) para cerrar electroválvula',
    isActive: true,
    lastExecutedAt: 'Ayer',
    executionCount: 2
  },
  {
    id: 'aut_4',
    name: 'Aviso de salida de Geocerca Puerto',
    triggerType: 'GEOFENCE_EVENT',
    triggerText: 'Evento en Geocerca Caucedo',
    conditionOperator: '==',
    conditionValue: 'exit',
    conditionText: 'Vehículo sale de la zona asignada',
    actionType: 'SEND_WEBHOOK',
    actionText: 'Disparar Webhook al ERP de Logística',
    isActive: false,
    lastExecutedAt: 'Hace 3 días',
    executionCount: 34
  }
];

export const AutomationsPage: React.FC = () => {
  const { devices } = useDeviceStore();

  const [rules, setRules] = useState<AutomationRule[]>(INITIAL_RULES);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [testNotification, setTestNotification] = useState<string | null>(null);

  // Form State for New Rule
  const [ruleName, setRuleName] = useState('');
  const [triggerType, setTriggerType] = useState<AutomationRule['triggerType']>('TELEMETRY_THRESHOLD');
  const [conditionMetric, setConditionMetric] = useState('temperature');
  const [conditionOp, setConditionOp] = useState<'>' | '<' | '=='>('>');
  const [conditionVal, setConditionVal] = useState('30');
  const [actionType, setActionType] = useState<AutomationRule['actionType']>('CREATE_ALERT');

  const toggleRule = (id: string) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r))
    );
  };

  const deleteRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleTestRun = (rule: AutomationRule) => {
    setTestNotification(`Regla "${rule.name}" ejecutada manualmente con éxito.`);
    setRules((prev) =>
      prev.map((r) =>
        r.id === rule.id
          ? {
              ...r,
              executionCount: r.executionCount + 1,
              lastExecutedAt: 'Justo ahora'
            }
          : r
      )
    );
    setTimeout(() => setTestNotification(null), 4000);
  };

  const handleCreateRule = () => {
    if (!ruleName.trim()) return;

    let triggerText = '';
    let conditionText = '';
    let actionText = '';

    if (triggerType === 'DEVICE_OFFLINE') {
      triggerText = 'Dispositivo queda Offline';
      conditionText = 'Persiste por más de 5 minutos';
    } else if (triggerType === 'TELEMETRY_THRESHOLD') {
      triggerText = `Métrica (${conditionMetric})`;
      conditionText = `${conditionMetric} ${conditionOp} ${conditionVal}`;
    } else if (triggerType === 'GEOFENCE_EVENT') {
      triggerText = 'Evento de Geocerca';
      conditionText = 'Cruce de perímetro perimetral';
    } else {
      triggerText = 'Nivel de Batería';
      conditionText = 'Batería < 20%';
    }

    if (actionType === 'CREATE_ALERT') {
      actionText = 'Generar Alerta de Alta Prioridad';
    } else if (actionType === 'DISPATCH_COMMAND') {
      actionText = 'Despachar comando SET_POWER (OFF)';
    } else {
      actionText = 'Emitir Webhook HTTPS externo';
    }

    const newRule: AutomationRule = {
      id: `aut_${Date.now()}`,
      name: ruleName.trim(),
      triggerType,
      triggerText,
      conditionOperator: conditionOp,
      conditionValue: conditionVal,
      conditionText,
      actionType,
      actionText,
      isActive: true,
      lastExecutedAt: 'Pendiente',
      executionCount: 0
    };

    setRules([newRule, ...rules]);
    setShowCreateModal(false);
    setRuleName('');
  };

  const columns: Column<AutomationRule>[] = [
    {
      key: 'name',
      header: 'Nombre y Configuración',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{r.name}</span>
          <span className="iot-mono text-[10px] text-[var(--iot-text-secondary)]">ID: {r.id}</span>
        </div>
      )
    },
    {
      key: 'pipeline',
      header: 'Constructor Visual (Disparador → Condición → Acción)',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {/* Trigger */}
          <div className="flex items-center gap-1 rounded-md bg-[var(--iot-primary)]/10 px-2 py-0.5 text-[var(--iot-primary)] font-medium">
            <span className="font-bold">SI:</span>
            <span>{r.triggerText}</span>
          </div>

          <ArrowRight className="h-3 w-3 text-[var(--iot-text-tertiary)]" />

          {/* Condition */}
          <div className="flex items-center gap-1 rounded-md bg-[color:var(--iot-warning)]/10 px-2 py-0.5 text-[var(--iot-warning)] font-medium">
            <span className="font-bold">Y:</span>
            <span>{r.conditionText}</span>
          </div>

          <ArrowRight className="h-3 w-3 text-[var(--iot-text-tertiary)]" />

          {/* Action */}
          <div className="flex items-center gap-1 rounded-md bg-[color:var(--iot-success)]/10 px-2 py-0.5 text-[var(--iot-success)] font-medium">
            <span className="font-bold">ENTONCES:</span>
            <span>{r.actionText}</span>
          </div>
        </div>
      )
    },
    {
      key: 'executions',
      header: 'Auditoría',
      render: (r) => (
        <div className="flex flex-col text-xs">
          <span className="iot-mono font-semibold text-[var(--iot-text-primary)]">
            {r.executionCount} ejecuciones
          </span>
          <span className="text-[10px] text-[var(--iot-text-tertiary)]">
            {r.lastExecutedAt || 'Sin ejecuciones'}
          </span>
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (r) => (
        <div className="flex items-center gap-2">
          <Switch
            checked={r.isActive}
            onChange={() => toggleRule(r.id)}
            label={r.isActive ? 'Activa' : 'Pausada'}
          />
        </div>
      )
    },
    {
      key: 'actions',
      header: 'Acciones',
      render: (r) => (
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            icon={Play}
            onClick={() => handleTestRun(r)}
          >
            Probar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={Trash2}
            onClick={() => deleteRule(r.id)}
          />
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Motor de Automatizaciones & Reglas Reactivas"
        subtitle="Constructor visual de reglas lógicas evento-condición-acción. Despacha comandos de hardware, genera alertas o dispara webhooks ante cualquier desviación de telemetría."
        icon={Workflow}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="warning">Datos de demostración</Badge>
            <Button variant="primary" icon={Plus} onClick={() => setShowCreateModal(true)}>
              Nueva Automatización
            </Button>
          </div>
        }
      />

      {testNotification && (
        <div className="flex items-center gap-2 rounded-xl border border-[color:var(--iot-success)]/30 bg-[color:var(--iot-success)]/10 p-3 text-xs text-[var(--iot-success)] shadow-xs">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
          <span>{testNotification}</span>
        </div>
      )}

      {/* Visual Rule Builder Cards Preview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)]/10 text-[var(--iot-primary)]">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-[var(--iot-text-primary)]">
                Reglas Activas
              </span>
              <span className="iot-mono text-xl font-bold text-[var(--iot-primary)]">
                {rules.filter((r) => r.isActive).length} / {rules.length}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-[var(--iot-text-primary)]">
                Disparos Hoy
              </span>
              <span className="iot-mono text-xl font-bold text-[var(--iot-success)]">59</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--iot-warning)]/10 text-[var(--iot-warning)]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-[var(--iot-text-primary)]">
                Latencia de Regla
              </span>
              <span className="iot-mono text-xl font-bold text-[var(--iot-text-primary)]">8 ms</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--iot-primary)]/10 text-[var(--iot-primary)]">
              <ExternalLink className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-[var(--iot-text-primary)]">
                Integraciones
              </span>
              <span className="iot-mono text-xl font-bold text-[var(--iot-primary)]">Webhooks & Relé</span>
            </div>
          </div>
        </div>
      </div>

      <Panel title="Reglas Operativas Registradas" subtitle={`${rules.length} automatizaciones configuradas`}>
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

      {/* Interactive Rule Builder Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl">
            <div className="flex items-center gap-2 pb-3 border-b border-[var(--iot-border)]">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary)]/10 text-[var(--iot-primary)]">
                <Workflow className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[var(--iot-text-primary)]">
                  Constructor Visual de Automatización
                </h3>
                <span className="text-xs text-[var(--iot-text-secondary)]">
                  Lógica reactiva: Disparador → Condición → Acción
                </span>
              </div>
            </div>

            <div className="my-4 space-y-4 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-[var(--iot-text-secondary)]">
                  Nombre de la Regla
                </span>
                <TextInput
                  placeholder="Ej: Apagado térmico preventivo de sala de servidores..."
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  required
                />
              </label>

              {/* Step 1: Disparador */}
              <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-3.5 space-y-2">
                <span className="font-bold text-[var(--iot-primary)] uppercase tracking-wider text-[10px]">
                  1. Disparador (Cuando ocurre...)
                </span>
                <SelectInput
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value as AutomationRule['triggerType'])}
                >
                  <option value="TELEMETRY_THRESHOLD">Telemetría supera umbral numérico</option>
                  <option value="DEVICE_OFFLINE">Pérdida de conectividad (Dispositivo Offline)</option>
                  <option value="GEOFENCE_EVENT">Evento de Geocerca (Entrada / Salida de zona)</option>
                  <option value="LOW_BATTERY">Nivel de Batería Crítico (&lt; 20%)</option>
                </SelectInput>
              </div>

              {/* Step 2: Condición */}
              {triggerType === 'TELEMETRY_THRESHOLD' && (
                <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-3.5 space-y-2">
                  <span className="font-bold text-[var(--iot-warning)] uppercase tracking-wider text-[10px]">
                    2. Condición (Si se cumple...)
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <SelectInput
                      value={conditionMetric}
                      onChange={(e) => setConditionMetric(e.target.value)}
                    >
                      <option value="temperature">temperature (°C)</option>
                      <option value="pressure_bar">pressure_bar</option>
                      <option value="speed_kmh">speed_kmh</option>
                      <option value="humidity">humidity (%)</option>
                    </SelectInput>
                    <SelectInput
                      value={conditionOp}
                      onChange={(e) => setConditionOp(e.target.value as '>' | '<' | '==')}
                    >
                      <option value=">">Mayor que (&gt;)</option>
                      <option value="<">Menor que (&lt;)</option>
                      <option value="==">Igual a (==)</option>
                    </SelectInput>
                    <TextInput
                      value={conditionVal}
                      onChange={(e) => setConditionVal(e.target.value)}
                      placeholder="Valor umbral"
                    />
                  </div>
                </div>
              )}

              {/* Step 3: Acción */}
              <div className="rounded-xl border border-[var(--iot-border)] bg-[var(--iot-surface-secondary)]/50 p-3.5 space-y-2">
                <span className="font-bold text-[var(--iot-success)] uppercase tracking-wider text-[10px]">
                  3. Acción (Entonces ejecutar...)
                </span>
                <SelectInput
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as AutomationRule['actionType'])}
                >
                  <option value="CREATE_ALERT">Generar Alerta Crítica en Plataforma</option>
                  <option value="DISPATCH_COMMAND">Despachar Comando Inmediato (SET_POWER OFF)</option>
                  <option value="SEND_WEBHOOK">Notificar a Webhook HTTPS Externo</option>
                </SelectInput>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--iot-border)]">
              <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                Cancelar
              </Button>
              <Button
                variant="primary"
                onClick={handleCreateRule}
                disabled={!ruleName.trim()}
              >
                Guardar y Activar Regla
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
