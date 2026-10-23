import React, { useState } from 'react';
import { Terminal, Send, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useDeviceStore } from '../../shared/store/deviceStore';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Panel,
  SelectInput,
  TextArea,
  TextInput,
  cn
} from '../../shared/ui';

interface CommandLogEntry {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  commandName: string;
  payload: string;
  status: 'Sent' | 'Rejected' | 'Error';
  response?: string;
  code?: string;
}

export const CommandsPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();

  const [commandName, setCommandName] = useState<string>('');
  const [payloadRaw, setPayloadRaw] = useState<string>('{}');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>('');
  const [log, setLog] = useState<CommandLogEntry[]>([]);
  const [confirming, setConfirming] = useState(false);

  const device = devices.find((d) => d.id === selectedDeviceId) ?? devices[0];

  const dispatch = async () => {
    if (!device) return;
    setConfirming(false);
    setSending(true);
    setError('');

    let parsedPayload: unknown = null;
    if (payloadRaw.trim()) {
      try {
        parsedPayload = JSON.parse(payloadRaw);
      } catch {
        setError('El payload debe ser JSON válido o estar vacío.');
        setSending(false);
        return;
      }
    }

    try {
      const res = await apiClient.post<{ commandId: string; status: string }>(
        `/devices/${device.id}/commands`,
        {
          commandName: commandName.trim(),
          payloadJson: parsedPayload ? JSON.stringify(parsedPayload) : null,
          allowOfflineQueueing: false
        }
      );
      setLog((prev) => [
        {
          id: res.data.commandId,
          timestamp: new Date().toISOString(),
          deviceId: device.id,
          deviceName: device.name,
          commandName: commandName.trim(),
          payload: payloadRaw,
          status: 'Sent',
          response: res.data.status
        },
        ...prev
      ]);
      setCommandName('');
      setPayloadRaw('{}');
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { error?: string; code?: string } } };
      const message = err.response?.data?.error ?? (e as Error).message ?? 'Error al enviar comando.';
      const status: CommandLogEntry['status'] = err.response?.status === 409 ? 'Rejected' : 'Error';
      setLog((prev) => [
        {
          id: `local-${Date.now()}`,
          timestamp: new Date().toISOString(),
          deviceId: device.id,
          deviceName: device.name,
          commandName: commandName.trim(),
          payload: payloadRaw,
          status,
          response: message,
          code: err.response?.data?.code
        },
        ...prev
      ]);
      setError(message);
    } finally {
      setSending(false);
    }
  };

  const canSubmit = device && commandName.trim().length > 0 && !sending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consola de comandos"
        subtitle="Despacha comandos a dispositivos con Idempotency-Key automático. Cada envío queda registrado localmente para auditoría del operador."
        icon={Terminal}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1fr]">
        <Panel title="Nuevo comando" subtitle="El RequestedBy se toma de la sesión autenticada automáticamente.">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirming(true);
            }}
            className="space-y-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">Dispositivo destino</span>
              <SelectInput
                value={device?.id ?? ''}
                onChange={(e) => selectDevice(e.target.value)}
                required
              >
                {devices.length === 0 && <option value="">— sin dispositivos —</option>}
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.chipId}
                  </option>
                ))}
              </SelectInput>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                Nombre del comando
              </span>
              <TextInput
                value={commandName}
                onChange={(e) => setCommandName(e.target.value)}
                placeholder="SET_RELAY_STATE, REBOOT, CONFIG_UPDATE..."
                required
                maxLength={120}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                Payload JSON <span className="text-[var(--iot-ink-tertiary)]">(opcional)</span>
              </span>
              <TextArea
                value={payloadRaw}
                onChange={(e) => setPayloadRaw(e.target.value)}
                rows={6}
                className="iot-mono text-xs"
                placeholder='{ "state": "on" }'
              />
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[11px] text-[var(--iot-ink-tertiary)]">
                <Info className="h-3 w-3" />
                <span>Se requiere confirmación antes del envío.</span>
              </div>
              <Button type="submit" variant="primary" icon={Send} disabled={!canSubmit}>
                Enviar comando
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Registro de sesión" subtitle={`${log.length} comando(s) enviado(s)`} padded={false}>
          {log.length === 0 ? (
            <EmptyState
              icon={Terminal}
              title="Sin comandos enviados"
              description="Los comandos despachados en esta sesión aparecerán aquí con su estado inicial. El histórico persistido se consulta por dispositivo."
            />
          ) : (
            <div className="max-h-[520px] divide-y divide-[var(--iot-surface-border)] overflow-y-auto">
              {log.map((entry) => (
                <div key={entry.id} className="px-4 py-3 text-xs">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {entry.status === 'Sent' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                      ) : (
                        <AlertCircle
                          className={cn(
                            'h-3.5 w-3.5',
                            entry.status === 'Rejected'
                              ? 'text-[var(--iot-warning)]'
                              : 'text-[var(--iot-danger)]'
                          )}
                        />
                      )}
                      <span className="iot-mono font-medium text-[var(--iot-ink-primary)]">
                        {entry.commandName}
                      </span>
                      <Badge
                        tone={
                          entry.status === 'Sent'
                            ? 'success'
                            : entry.status === 'Rejected'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {entry.status}
                      </Badge>
                    </div>
                    <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--iot-ink-secondary)]">
                    → {entry.deviceName} · <span className="iot-mono">{entry.id}</span>
                  </div>
                  {entry.response && (
                    <div className="iot-mono mt-1 text-[11px] text-[var(--iot-ink-tertiary)]">
                      {entry.response}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Confirm modal */}
      {confirming && device && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-5 shadow-lg">
            <div className="mb-3 flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--iot-warning)]" />
              <div>
                <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  Confirmar envío de comando
                </h3>
                <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">
                  Esta acción afectará al dispositivo real. Verifica el nombre del comando y el payload
                  antes de proceder.
                </p>
              </div>
            </div>
            <dl className="my-3 space-y-1.5 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Dispositivo</dt>
                <dd className="text-[var(--iot-ink-primary)]">{device.name}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Chip ID</dt>
                <dd className="iot-mono text-[var(--iot-ink-primary)]">{device.chipId}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--iot-ink-secondary)]">Comando</dt>
                <dd className="iot-mono text-[var(--iot-ink-primary)]">{commandName}</dd>
              </div>
            </dl>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={sending}>
                Cancelar
              </Button>
              <Button variant="primary" icon={Send} onClick={dispatch} loading={sending}>
                Confirmar y enviar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
