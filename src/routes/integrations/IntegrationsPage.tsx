import React, { useState, useEffect } from 'react';
import { Network, Server, Cpu, RefreshCw, AlertCircle } from 'lucide-react';
import {
  PageHeader,
  Panel,
  Badge,
  DataTable,
  EmptyState
} from '../../shared/ui';
import { apiClient } from '../../shared/api/client';
import { api } from '../../services/api';
import { describeConnectivity, ConnectivityPresentation } from '../../shared/presentation/connectivity';
import { SmartHomeAssistantsPanel } from '../../components/integrations/SmartHomeAssistantsPanel';

/**
 * Conexiones. Muestra, en términos FUNCIONALES, los canales por los que los
 * equipos se comunican con la plataforma y los tipos de dispositivo compatibles.
 *
 * La página consume datos REALES del backend:
 *   - Canales: endpoints del gateway embebido (GET /gateways) + brokers del tenant
 *     (GET /brokers).
 *   - Dispositivos compatibles: catálogo de perfiles (GET /profiles).
 *
 * Deliberadamente NO expone detalles de infraestructura (host, puerto, versión de
 * protocolo, nombre del broker/adaptador, framing, LWT, CRC…): esos parámetros
 * viven en la arquitectura y en las herramientas internas de operación, no en la
 * experiencia ordinaria. La configuración de bajo nivel de los brokers del tenant
 * se administra en su propia vista de operación.
 */

/** Canal de conexión presentado en términos funcionales. */
interface ConnectionChannel {
  id: string;
  name: string;
  connectivity: ConnectivityPresentation;
  status: 'active' | 'inactive';
}

/** Tipo de dispositivo compatible, presentado por capacidades. */
interface CompatibleDevice {
  id: string;
  name: string;
  manufacturer: string;
  commandsSupported: boolean;
  gpsSupported: boolean;
}

const connectivityTone = (c: ConnectivityPresentation): 'accent' | 'success' | 'neutral' => {
  if (c.tone === 'gps') return 'success';
  if (c.tone === 'realtime') return 'accent';
  return 'neutral';
};

export const IntegrationsPage: React.FC = () => {
  const [channels, setChannels] = useState<ConnectionChannel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [channelsError, setChannelsError] = useState<string | null>(null);

  const [devices, setDevices] = useState<CompatibleDevice[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [devicesError, setDevicesError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      // --- Canales de conexión (datos reales, presentados funcionalmente) ---
      try {
        setLoadingChannels(true);
        setChannelsError(null);
        const [gateways, brokers] = await Promise.all([
          api.getGatewayEndpoints().catch(() => null),
          apiClient.get<any[]>('/brokers').then((r) => r.data).catch(() => [])
        ]);
        if (!mounted) return;

        const items: ConnectionChannel[] = [];
        if (gateways) {
          // Recepción de telemetría en tiempo real (canal MQTT embebido).
          items.push({
            id: 'rt',
            name: 'Recepción en tiempo real',
            connectivity: describeConnectivity('mqtt'),
            status: 'active'
          });
          // Rastreo GPS (escuchas del gateway) — se agrega en un solo canal
          // funcional, sin enumerar familias ni puertos.
          if (gateways.tcpEnabled && (gateways.tcpListeners?.length ?? 0) > 0) {
            items.push({
              id: 'gps',
              name: 'Rastreo GPS de activos',
              connectivity: describeConnectivity('gps'),
              status: 'active'
            });
          }
        }
        // Conexiones externas que el tenant haya añadido (su propio nombre).
        for (const b of brokers || []) {
          items.push({
            id: b.id,
            name: b.name,
            connectivity: describeConnectivity(String(b.protocol || 'mqtt')),
            status: b.isActive ? 'active' : 'inactive'
          });
        }
        setChannels(items);
      } catch {
        if (mounted) setChannelsError('No se pudieron cargar los canales de conexión.');
      } finally {
        if (mounted) setLoadingChannels(false);
      }

      // --- Dispositivos compatibles (catálogo real de perfiles) ---
      try {
        setLoadingDevices(true);
        setDevicesError(null);
        const profiles = await api.getProtocolProfiles();
        if (!mounted) return;
        setDevices(
          (profiles || []).map((p) => ({
            id: p.profileId,
            name: p.displayName,
            manufacturer: p.manufacturer,
            commandsSupported: !!p.commandTopicPattern,
            gpsSupported:
              p.tcpFamily != null ||
              (p.supportedCapabilities || []).some((c) => /gps|position|location/i.test(c))
          }))
        );
      } catch {
        if (mounted) setDevicesError('No se pudo cargar el catálogo de dispositivos compatibles.');
      } finally {
        if (mounted) setLoadingDevices(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Conexiones"
        subtitle="Canales por los que tus equipos se comunican con la plataforma, asistentes de voz vinculados y catálogo de dispositivos compatibles."
        icon={Network}
      />

      {/* Domótica y asistentes de voz (Google Home, Amazon Alexa, Samsung SmartThings) */}
      <SmartHomeAssistantsPanel />

      {/* Canales de conexión activos (funcional) */}
      <Panel
        title="Canales de Conexión"
        subtitle="Formas en que la plataforma recibe datos de tus equipos y su estado actual."
      >
        <DataTable
          columns={[
            {
              key: 'name',
              header: 'Canal',
              render: (c: ConnectionChannel) => (
                <div className="flex items-center gap-2">
                  <Server className="h-4 w-4 text-[var(--iot-ink-tertiary)]" />
                  <span className="font-semibold text-[var(--iot-ink-primary)]">{c.name}</span>
                </div>
              )
            },
            {
              key: 'type',
              header: 'Tipo de datos',
              render: (c: ConnectionChannel) => (
                <div className="flex flex-col">
                  <Badge tone={connectivityTone(c.connectivity)}>{c.connectivity.label}</Badge>
                  <span className="mt-1 text-[11px] text-[var(--iot-ink-secondary)]">{c.connectivity.description}</span>
                </div>
              )
            },
            {
              key: 'status',
              header: 'Estado',
              render: (c: ConnectionChannel) => (
                <Badge tone={c.status === 'active' ? 'success' : 'neutral'}>
                  {c.status === 'active' ? 'Operativo' : 'Inactivo'}
                </Badge>
              )
            }
          ]}
          rows={channels}
          empty={
            loadingChannels ? (
              <EmptyState icon={RefreshCw} title="Cargando canales…" />
            ) : channelsError ? (
              <EmptyState icon={AlertCircle} title="No se pudieron cargar los canales" description={channelsError} />
            ) : (
              <EmptyState
                icon={Network}
                title="Sin canales activos"
                description="Cuando la plataforma esté recibiendo datos de tus equipos, los canales aparecerán aquí."
              />
            )
          }
          rowKey={(c) => c.id}
        />
      </Panel>

      {/* Dispositivos compatibles (funcional, por capacidades) */}
      <Panel
        title="Dispositivos Compatibles"
        subtitle="Modelos y fabricantes que la plataforma reconoce automáticamente al registrarlos."
      >
        <DataTable
          columns={[
            {
              key: 'name',
              header: 'Modelo',
              render: (d: CompatibleDevice) => (
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[var(--iot-ink-tertiary)]" />
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--iot-ink-primary)]">{d.name}</span>
                    <span className="text-xs text-[var(--iot-ink-secondary)]">{d.manufacturer}</span>
                  </div>
                </div>
              )
            },
            {
              key: 'caps',
              header: 'Capacidades',
              render: (d: CompatibleDevice) => (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {d.gpsSupported && <Badge tone="success">Ubicación GPS</Badge>}
                  {d.commandsSupported && <Badge tone="accent">Control remoto</Badge>}
                  {!d.gpsSupported && !d.commandsSupported && <Badge tone="neutral">Monitoreo</Badge>}
                </div>
              )
            }
          ]}
          rows={devices}
          empty={
            loadingDevices ? (
              <EmptyState icon={RefreshCw} title="Cargando catálogo…" />
            ) : devicesError ? (
              <EmptyState icon={AlertCircle} title="No se pudo cargar el catálogo" description={devicesError} />
            ) : (
              <EmptyState
                icon={Cpu}
                title="Sin dispositivos compatibles"
                description="El catálogo de modelos reconocidos aparecerá aquí."
              />
            )
          }
          rowKey={(d) => d.id}
        />
      </Panel>
    </div>
  );
};

export default IntegrationsPage;
