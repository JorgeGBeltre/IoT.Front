import React, { useEffect, useState } from 'react';
import { Settings, Save, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/store/authStore';
import {
  Badge,
  Button,
  PageHeader,
  Panel,
  SelectInput,
  TextInput,
  cn
} from '../../shared/ui';

interface TenantSettingsDto {
  retentionDays: number;
  allowOfflineQueue: boolean;
  mapProvider: 'mapbox' | 'maplibre';
  webhookUrl: string;
}

type FormState = 'loading' | 'loaded' | 'notimplemented' | 'saving' | 'saved' | 'error' | 'validation';

const defaultSettings: TenantSettingsDto = {
  retentionDays: 90,
  allowOfflineQueue: true,
  mapProvider: 'mapbox',
  webhookUrl: ''
};

export const SettingsPage: React.FC = () => {
  const { currentTenantId, tenants } = useAuthStore();
  const currentTenant = tenants.find((t) => t.id === currentTenantId);

  const [state, setState] = useState<FormState>('loading');
  const [settings, setSettings] = useState<TenantSettingsDto>(defaultSettings);
  const [error, setError] = useState<string>('');

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<TenantSettingsDto>('/tenants/current/settings');
      setSettings(res.data);
      setState('loaded');
    } catch (e) {
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404) {
        setState('notimplemented');
        return;
      }
      setError((e as Error).message || 'No se pudo cargar la configuración.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('saving');
    setError('');
    try {
      await apiClient.put('/tenants/current/settings', settings);
      setState('saved');
    } catch (err) {
      setError((err as Error).message || 'No se pudo guardar la configuración.');
      setState('error');
    }
  };

  const disabled = state === 'loading' || state === 'notimplemented' || state === 'saving';

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Configuración del tenant"
        subtitle={`Políticas operativas y preferencias para ${currentTenant?.name ?? 'la organización activa'}.`}
        icon={Settings}
      />

      {state === 'notimplemented' && (
        <Panel>
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--iot-warning)]" />
            <div className="flex flex-col gap-1 text-xs text-[var(--iot-ink-primary)]">
              <strong className="text-sm">Endpoint pendiente de implementación</strong>
              <p className="text-[var(--iot-ink-secondary)]">
                El backend aún no expone <code className="iot-mono">GET/PUT /api/v1/tenants/current/settings</code>.
                Los campos del formulario quedan deshabilitados hasta que se implemente. Mientras tanto, los
                parámetros se controlan vía variables de entorno (<code className="iot-mono">appsettings.json</code>).
              </p>
            </div>
          </div>
        </Panel>
      )}

      {state === 'error' && (
        <Panel>
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--iot-danger)]" />
            <div className="flex flex-col gap-1 text-xs text-[var(--iot-ink-primary)]">
              <strong className="text-sm">Error al operar la configuración</strong>
              <p className="text-[var(--iot-ink-secondary)]">{error}</p>
            </div>
          </div>
        </Panel>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Panel
          title="Retención de telemetría"
          subtitle="Días que se conservan los datos históricos antes de purgar las particiones mensuales."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                Días de retención
              </span>
              <SelectInput
                value={String(settings.retentionDays)}
                onChange={(e) =>
                  setSettings({ ...settings, retentionDays: Number(e.target.value) })
                }
                disabled={disabled}
              >
                <option value="30">30 días</option>
                <option value="60">60 días</option>
                <option value="90">90 días</option>
                <option value="180">180 días</option>
                <option value="365">365 días</option>
              </SelectInput>
            </label>

            <label className="flex items-start gap-3 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
              <input
                type="checkbox"
                checked={settings.allowOfflineQueue}
                onChange={(e) =>
                  setSettings({ ...settings, allowOfflineQueue: e.target.checked })
                }
                disabled={disabled}
                className="mt-0.5 h-4 w-4 accent-[var(--iot-accent-500)]"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-[var(--iot-ink-primary)]">
                  Encolar comandos para dispositivos offline
                </span>
                <span className="text-xs text-[var(--iot-ink-secondary)]">
                  Reintenta la entrega cuando el dispositivo vuelva a conectar (MQTT QoS 1).
                </span>
              </div>
            </label>
          </div>
        </Panel>

        <Panel
          title="Proveedor de mapas"
          subtitle="Renderizador cartográfico para las vistas de flota (ADR-011)."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['mapbox', 'maplibre'] as const).map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => setSettings({ ...settings, mapProvider: provider })}
                disabled={disabled}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors',
                  settings.mapProvider === provider
                    ? 'border-[var(--iot-accent-500)] bg-[var(--iot-surface-2)]'
                    : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] hover:bg-[var(--iot-surface-2)]',
                  disabled && 'opacity-60'
                )}
              >
                <span className="text-sm font-medium text-[var(--iot-ink-primary)]">
                  {provider === 'mapbox' ? 'Mapbox GL JS' : 'MapLibre GL JS'}
                </span>
                <span className="text-xs text-[var(--iot-ink-secondary)]">
                  {provider === 'mapbox'
                    ? 'Comercial, requiere VITE_MAPBOX_TOKEN. Activa por defecto en V1.'
                    : 'Open source, requiere servidor de tiles propio. Evaluación Q2.'}
                </span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          title="Webhook de eventos"
          subtitle="URL HTTPS a la que se notifican alertas y transiciones críticas de dispositivos."
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">
              URL destino (POST JSON)
            </span>
            <TextInput
              type="url"
              placeholder="https://api.tu-dominio.com/webhooks/iot"
              value={settings.webhookUrl}
              onChange={(e) => setSettings({ ...settings, webhookUrl: e.target.value })}
              disabled={disabled}
            />
          </label>
        </Panel>

        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-[var(--iot-ink-secondary)]">
            {state === 'saved' && (
              <span className="inline-flex items-center gap-1.5 text-[var(--iot-success)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Cambios guardados
              </span>
            )}
            {state === 'notimplemented' && (
              <Badge tone="warning">Guardar deshabilitado · endpoint pendiente</Badge>
            )}
          </div>
          <Button
            type="submit"
            variant="primary"
            icon={Save}
            loading={state === 'saving'}
            disabled={disabled}
          >
            Guardar cambios
          </Button>
        </div>
      </form>
    </div>
  );
};
