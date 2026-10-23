import React, { useEffect, useState } from 'react';
import { FileCode, RefreshCw, AlertCircle } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { Badge, Button, EmptyState, PageHeader, Panel, Skeleton, cn } from '../../shared/ui';

interface ProtocolProfileDto {
  profileId: string;
  manufacturer: string;
  model: string;
  displayName: string;
  primaryTransport: string;
  supportedCapabilities: string[];
  telemetryTopicPatterns: string[];
  commandTopicPattern: string;
  adapterTypeName: string;
}

type LoadState = 'idle' | 'loading' | 'error' | 'ready';

export const ProfilesPage: React.FC = () => {
  const [state, setState] = useState<LoadState>('loading');
  const [profiles, setProfiles] = useState<ProtocolProfileDto[]>([]);
  const [error, setError] = useState<string>('');

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<ProtocolProfileDto[]>('/profiles');
      setProfiles(res.data ?? []);
      setState('ready');
    } catch (e) {
      const message =
        (e as { response?: { status?: number }; message?: string })?.response?.status === 404
          ? 'El endpoint /profiles no está disponible en el backend desplegado.'
          : (e as Error).message || 'No se pudieron cargar los perfiles.';
      setError(message);
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Perfiles de protocolo"
        subtitle="Catálogo de dispositivos que la plataforma sabe interpretar: fabricante, modelo, transporte, capacidades y patrones de tópico."
        icon={FileCode}
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load} loading={state === 'loading'}>
            Actualizar
          </Button>
        }
      />

      {state === 'loading' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Panel key={i} padded>
              <Skeleton className="mb-3 h-4 w-3/4" />
              <Skeleton className="mb-2 h-3 w-1/2" />
              <Skeleton className="h-3 w-full" />
            </Panel>
          ))}
        </div>
      )}

      {state === 'error' && (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title="No se pudo cargar el catálogo"
            description={error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Reintentar
              </Button>
            }
          />
        </Panel>
      )}

      {state === 'ready' && profiles.length === 0 && (
        <Panel>
          <EmptyState
            icon={FileCode}
            title="No hay perfiles registrados"
            description="Los perfiles se registran en el backend durante el arranque. Verifica el ProtocolRegistry en IoT.Protocols."
          />
        </Panel>
      )}

      {state === 'ready' && profiles.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {profiles.map((p) => (
            <Panel key={p.profileId} padded>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="truncate text-sm font-semibold text-[var(--iot-ink-primary)]">
                    {p.displayName}
                  </h3>
                  <span className="truncate text-xs text-[var(--iot-ink-secondary)]">
                    {p.manufacturer} · {p.model}
                  </span>
                </div>
                <Badge tone="accent">{p.primaryTransport}</Badge>
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-[var(--iot-surface-border)] pt-3 text-xs">
                <div>
                  <dt className="mb-1 text-[var(--iot-ink-secondary)]">Capacidades</dt>
                  <dd className="flex flex-wrap gap-1">
                    {p.supportedCapabilities.length === 0 ? (
                      <span className="text-[var(--iot-ink-tertiary)]">—</span>
                    ) : (
                      p.supportedCapabilities.map((c) => (
                        <Badge key={c} tone="neutral">
                          {c}
                        </Badge>
                      ))
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="mb-1 text-[var(--iot-ink-secondary)]">Tópicos de telemetría</dt>
                  <dd className="flex flex-wrap gap-1 iot-mono">
                    {p.telemetryTopicPatterns.length === 0 ? (
                      <span className="text-[var(--iot-ink-tertiary)]">—</span>
                    ) : (
                      p.telemetryTopicPatterns.map((t) => (
                        <code
                          key={t}
                          className="rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--iot-ink-primary)]"
                        >
                          {t}
                        </code>
                      ))
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="mb-1 text-[var(--iot-ink-secondary)]">Tópico de comando</dt>
                  <dd>
                    <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">
                      {p.commandTopicPattern || '—'}
                    </code>
                  </dd>
                </div>
                <div className="flex items-center justify-between pt-1 text-[var(--iot-ink-tertiary)]">
                  <span>Adaptador</span>
                  <code className={cn('iot-mono text-[11px] text-[var(--iot-ink-secondary)]')}>
                    {p.adapterTypeName}
                  </code>
                </div>
              </dl>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
};
