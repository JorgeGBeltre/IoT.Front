import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Link2Off,
  Mic,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { Badge, Button, DataTable, EmptyState, Panel } from '../../shared/ui';

export interface SmartHomeAccountLinkItem {
  id: string;
  provider: string;
  providerDisplayName: string;
  externalAgentUserId: string;
  isActive: boolean;
  proactiveReportingActive: boolean;
  linkedAtUtc: string;
  lastUsedAtUtc?: string | null;
}

export interface SmartHomeEligibleEndpointItem {
  endpointId: string;
  deviceId: string;
  channel?: number | null;
  displayName: string;
  roomHint?: string | null;
  applianceKind: string;
  traits: string[];
}

interface SmartHomeLinksResponse {
  links: SmartHomeAccountLinkItem[];
  eligibleEndpointCount: number;
  eligibleEndpoints: SmartHomeEligibleEndpointItem[];
}

const SUPPORTED_ASSISTANTS = [
  {
    key: 'GoogleHome',
    name: 'Google Home',
    protocol: 'Cloud-to-cloud · SYNC / QUERY / EXECUTE + HomeGraph Report State',
    hint: 'Vincula buscando la acción de tu plataforma en la app Google Home.'
  },
  {
    key: 'Alexa',
    name: 'Amazon Alexa',
    protocol: 'Smart Home Skill API v3 · Discovery / PowerController + ChangeReport',
    hint: 'Activa la Skill en la app Amazon Alexa e inicia sesión para enlazar.'
  },
  {
    key: 'SmartThings',
    name: 'Samsung SmartThings',
    protocol: 'SmartThings Schema · discoveryRequest / stateRefresh / commandRequest',
    hint: 'Conecta desde SmartThings → Añadir dispositivo → Servicios vinculados.'
  }
];

export const SmartHomeAssistantsPanel: React.FC = () => {
  const [data, setData] = useState<SmartHomeLinksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<SmartHomeLinksResponse>('/integrations/smart-home/links');
      setData(res.data);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } }; message?: string };
      setError(err?.response?.data?.detail ?? err?.message ?? 'No se pudo consultar el estado de asistentes de voz.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const handleRevoke = async (link: SmartHomeAccountLinkItem) => {
    setRevokingId(link.id);
    setError(null);
    try {
      await apiClient.delete(`/integrations/smart-home/links/${link.id}`);
      await loadLinks();
    } catch (e: unknown) {
      const err = e as { response?: { data?: { detail?: string } }; message?: string };
      setError(err?.response?.data?.detail ?? err?.message ?? 'No se pudo desvincular el asistente.');
    } finally {
      setRevokingId(null);
    }
  };

  const activeLinks = (data?.links ?? []).filter((l) => l.isActive);

  return (
    <div className="space-y-6">
      <Panel
        title="Asistentes de Voz y Domótica"
        subtitle="Controla tus interruptores Wi-Fi, luces y sensores compatibles desde Google Home, Amazon Alexa y Samsung SmartThings mediante vinculación OAuth 2.0."
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={loadLinks} loading={loading}>
            Actualizar
          </Button>
        }
      >
        <div className="space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {SUPPORTED_ASSISTANTS.map((assistant) => {
              const activeLink = activeLinks.find((l) => l.provider === assistant.key);
              return (
                <div
                  key={assistant.key}
                  className="flex flex-col justify-between rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Mic className="h-4 w-4 text-[var(--iot-primary)]" />
                        <span className="text-sm font-bold text-[var(--iot-ink-primary)]">
                          {assistant.name}
                        </span>
                      </div>
                      <Badge tone={activeLink ? 'success' : 'neutral'}>
                        {activeLink ? 'Vinculado' : 'Disponible'}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--iot-ink-secondary)]">{assistant.protocol}</p>
                    {activeLink ? (
                      <div className="space-y-1 pt-1 text-[11px] text-[var(--iot-ink-secondary)]">
                        <div className="flex items-center gap-1.5 text-[var(--iot-success)] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {activeLink.proactiveReportingActive
                              ? 'Sincronización instantánea bidireccional activa'
                              : 'Vinculación activa bajo demanda'}
                          </span>
                        </div>
                        <p>
                          Vinculado: {new Date(activeLink.linkedAtUtc).toLocaleDateString()}
                        </p>
                      </div>
                    ) : (
                      <p className="pt-1 text-[11px] text-[var(--iot-ink-tertiary)]">{assistant.hint}</p>
                    )}
                  </div>

                  {activeLink && (
                    <div className="mt-4 pt-2 border-t border-[var(--iot-surface-border)]">
                      <Button
                        variant="secondary"
                        icon={Link2Off}
                        loading={revokingId === activeLink.id}
                        onClick={() => handleRevoke(activeLink)}
                        className="w-full"
                      >
                        Desvincular cuenta
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Política de seguridad física activa: únicamente se exponen interruptores, enchufes, luces, ventiladores y sensores domésticos. Los rastreadores GPS vehiculares, relés de inmovilización y validadores de transporte quedan bloqueados.
            </span>
          </div>
        </div>
      </Panel>

      <Panel
        title={`Equipos Elegibles para Control por Voz (${data?.eligibleEndpointCount ?? 0})`}
        subtitle="Canales e interruptores de tu espacio que se publican automáticamente al vincular un asistente."
      >
        <DataTable
          columns={[
            {
              key: 'name',
              header: 'Nombre de Voz',
              render: (ep: SmartHomeEligibleEndpointItem) => (
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[var(--iot-primary)]" />
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--iot-ink-primary)]">{ep.displayName}</span>
                    {ep.channel != null && (
                      <span className="text-[11px] text-[var(--iot-ink-secondary)]">Canal {ep.channel}</span>
                    )}
                  </div>
                </div>
              )
            },
            {
              key: 'room',
              header: 'Habitación',
              render: (ep: SmartHomeEligibleEndpointItem) => (
                <span className="text-xs text-[var(--iot-ink-secondary)]">
                  {ep.roomHint || 'Sin habitación asignada'}
                </span>
              )
            },
            {
              key: 'kind',
              header: 'Categoría / Capacidades',
              render: (ep: SmartHomeEligibleEndpointItem) => (
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="accent">{ep.applianceKind}</Badge>
                  {ep.traits.map((tr) => (
                    <Badge key={tr} tone="neutral">
                      {tr}
                    </Badge>
                  ))}
                </div>
              )
            }
          ]}
          rows={data?.eligibleEndpoints ?? []}
          rowKey={(ep) => ep.endpointId}
          empty={
            loading ? (
              <EmptyState icon={RefreshCw} title="Consultando equipos compatibles…" />
            ) : (
              <EmptyState
                icon={Mic}
                title="Sin equipos domóticos registrados"
                description="Al registrar un Relay Wi-Fi o sensor doméstico aparecerá aquí listo para Google Home y Alexa."
              />
            )
          }
        />
      </Panel>
    </div>
  );
};

export default SmartHomeAssistantsPanel;
