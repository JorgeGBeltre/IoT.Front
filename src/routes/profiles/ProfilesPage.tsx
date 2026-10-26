import React, { useEffect, useState } from 'react';
import { FileCode, RefreshCw, AlertCircle } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { Badge, Button, EmptyState, PageHeader, Panel, Skeleton, cn } from '../../shared/ui';
import { describeConnectivity } from '../../shared/presentation/connectivity';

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
        title="Catálogo de Dispositivos Homologados"
        subtitle="Modelos de equipos compatibles con la plataforma: capacidades operativas, telemetría y canales de control."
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
            title="No hay modelos registrados"
            description="Los modelos compatibles se cargan automáticamente desde el catálogo de la plataforma."
          />
        </Panel>
      )}

      {state === 'ready' && profiles.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {profiles.map((p) => {
            const conn = describeConnectivity(p.primaryTransport);
            return (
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
                  <Badge tone={conn.tone === 'gps' ? 'success' : conn.tone === 'realtime' ? 'accent' : 'neutral'}>
                    {conn.label}
                  </Badge>
                </div>

                <dl className="mt-4 space-y-2.5 border-t border-[var(--iot-surface-border)] pt-3 text-xs">
                  <div>
                    <dt className="mb-1 text-[var(--iot-ink-secondary)]">Capacidades Funcionales</dt>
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
                  <div className="flex items-center justify-between pt-1">
                    <dt className="text-[var(--iot-ink-secondary)]">Telemetría en Vivo</dt>
                    <dd>
                      <Badge tone={p.telemetryTopicPatterns.length > 0 ? 'success' : 'neutral'}>
                        {p.telemetryTopicPatterns.length > 0 ? 'Soportada' : 'No configurada'}
                      </Badge>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <dt className="text-[var(--iot-ink-secondary)]">Control Remoto / Comandos</dt>
                    <dd>
                      <Badge tone={p.commandTopicPattern ? 'accent' : 'neutral'}>
                        {p.commandTopicPattern ? 'Disponible' : 'Solo lectura'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
};
