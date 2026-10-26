import React, { useState, useEffect } from 'react';
import {
  Network,
  Plus,
  Server,
  Key,
  Webhook as WebhookIcon,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Radio,
  Sliders,
  Terminal,
  Activity,
  Save,
  Check,
  RotateCcw,
  Copy,
  Trash2,
  RefreshCw,
  Send,
  Mail,
  MessageSquare,
  Lock,
  Code2,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  DataTable,
  Column,
  EmptyState,
  TextInput,
  Switch,
  cn
} from '../../shared/ui';
import { apiClient } from '../../shared/api/client';
import { api } from '../../services/api';

interface ConnectorItem {
  id: string;
  name: string;
  type: 'mqtt_5' | 'mqtt_311' | 'http_rest' | 'tcp_gps';
  endpoint: string;
  devicesAttached: number;
  status: 'active' | 'degraded' | 'inactive';
  lastActivity: string;
}

interface AdapterItem {
  id: string;
  name: string;
  family: string;
  transport: string;
  version: string;
  status: 'ready' | 'beta';
  commandsSupported: boolean;
  gpsSupported: boolean;
}

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string;
  lastUsed: string;
  status: 'active' | 'revoked';
}

interface WebhookItem {
  id: string;
  name: string;
  url: string;
  events: string[];
  status: 'active' | 'paused' | 'failing';
  successRate: string;
  lastTriggered: string;
}

interface WebhookDeliveryLog {
  id: string;
  event: string;
  status: number;
  durationMs: number;
  timestamp: string;
}

type TabType =
  | 'connectors'
  | 'mqtt_tcp'
  | 'adapters'
  | 'api_keys'
  | 'webhooks'
  | 'notification_channels'
  | 'api_docs';

/**
 * D1–D6 & K1–K5 & H3. Centro de Conexiones, Integraciones, API Keys y Canales (UI.md §5 D, K, H3)
 */
export const IntegrationsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('connectors');

  // Connectors State (D1)
  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [loadingConnectors, setLoadingConnectors] = useState(true);
  const [connectorsError, setConnectorsError] = useState<string | null>(null);

  // Adapters State (D6)
  const [adapters, setAdapters] = useState<AdapterItem[]>([]);
  const [loadingAdapters, setLoadingAdapters] = useState(true);
  const [adaptersError, setAdaptersError] = useState<string | null>(null);

  // Conectores REALES: endpoints del gateway embebido (/gateways) + brokers MQTT del tenant
  // (/brokers). Adaptadores REALES: catálogo de perfiles de protocolo del backend (/profiles).
  // API keys y webhooks aún no tienen backend: quedan en estado vacío.
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingConnectors(true);
        setConnectorsError(null);
        const [gateways, brokers] = await Promise.all([
          api.getGatewayEndpoints().catch(() => null),
          apiClient.get<any[]>('/brokers').then((r) => r.data).catch(() => [])
        ]);
        if (!mounted) return;
        const items: ConnectorItem[] = [];
        if (gateways) {
          items.push({
            id: 'gw-mqtt',
            name: 'Broker MQTT embebido',
            type: 'mqtt_5',
            endpoint: `${gateways.mqtt.host}:${gateways.mqtt.port}${gateways.mqtt.tls ? ' (TLS)' : ''}`,
            devicesAttached: 0,
            status: 'active',
            lastActivity: 'En vivo'
          });
          if (gateways.tcpEnabled) {
            for (const l of gateways.tcpListeners) {
              items.push({
                id: `gw-tcp-${l.protocol}`,
                name: `Gateway TCP ${l.protocol}`,
                type: 'tcp_gps',
                endpoint: `${gateways.host}:${l.port}`,
                devicesAttached: 0,
                status: 'active',
                lastActivity: 'En vivo'
              });
            }
          }
        }
        for (const b of brokers || []) {
          items.push({
            id: b.id,
            name: b.name,
            type: String(b.protocol || '').includes('5') ? 'mqtt_5' : 'mqtt_311',
            endpoint: `${b.host}:${b.port}${b.tlsEnabled ? ' (TLS)' : ''}`,
            devicesAttached: 0,
            status: b.isActive ? 'active' : 'inactive',
            lastActivity: '—'
          });
        }
        setConnectors(items);
      } catch {
        if (mounted) setConnectorsError('No se pudieron cargar las conexiones.');
      } finally {
        if (mounted) setLoadingConnectors(false);
      }

      try {
        setLoadingAdapters(true);
        setAdaptersError(null);
        const profiles = await api.getProtocolProfiles();
        if (!mounted) return;
        setAdapters(
          (profiles || []).map((p) => ({
            id: p.profileId,
            name: p.displayName,
            family: p.manufacturer,
            transport: p.primaryTransport,
            version: '—',
            status: 'ready' as const,
            commandsSupported: !!p.commandTopicPattern,
            gpsSupported:
              p.tcpFamily != null ||
              (p.supportedCapabilities || []).some((c) => /gps|position|location/i.test(c))
          }))
        );
      } catch {
        if (mounted) setAdaptersError('No se pudo cargar el catálogo de adaptadores.');
      } finally {
        if (mounted) setLoadingAdapters(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // MQTT Config State (D2 & D3)
  const [mqttVersion, setMqttVersion] = useState<'5.0' | '3.1.1'>('5.0');
  const [mqttHost, setMqttHost] = useState('broker.iot.internal');
  const [mqttPort, setMqttPort] = useState(1883);
  const [useTls, setUseTls] = useState(false);
  const [keepAlive, setKeepAlive] = useState(60);
  const [cleanStart, setCleanStart] = useState(true);
  const [sessionExpiry, setSessionExpiry] = useState(3600);
  const [maxPacketSize, setMaxPacketSize] = useState(65536);
  const [topicAliasMax, setTopicAliasMax] = useState(10);
  const [lwtTopic, setLwtTopic] = useState('devices/{chipId}/status');
  const [lwtQos, setLwtQos] = useState(1);
  const [lwtRetain, setLwtRetain] = useState(true);
  const [mqttSaved, setMqttSaved] = useState(false);

  // TCP Config State (D5)
  const [tcpPort, setTcpPort] = useState(5050);
  const [tcpTimeout, setTcpTimeout] = useState(300);
  const [tcpFraming] = useState('0x78 0x78 (Standard 2-byte header)');
  const [tcpSaved, setTcpSaved] = useState(false);

  // API Keys State (K2)
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopeTelemetry, setNewKeyScopeTelemetry] = useState(true);
  const [newKeyScopeCommands, setNewKeyScopeCommands] = useState(false);
  const [newKeyScopeDevices, setNewKeyScopeDevices] = useState(true);
  const [generatedSecret, setGeneratedSecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [isCreatingKey, setIsCreatingKey] = useState(false);

  // Webhooks State (K3, K5)
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [deliveryLogs] = useState<WebhookDeliveryLog[]>([]);
  const [testWebhookStatus, setTestWebhookStatus] = useState<string | null>(null);

  // Canales de Notificación Externa (H3)
  const [smtpHost, setSmtpHost] = useState('smtp.sendgrid.net');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpSender, setSmtpSender] = useState('notificaciones@iot-platform.com');
  const [telegramToken, setTelegramToken] = useState('628391823:AAFO3819_mocked_token');
  const [telegramChatId, setTelegramChatId] = useState('-10018273645');
  const [slackWebhookUrl, setSlackWebhookUrl] = useState('https://hooks.slack.com/services/T00/B00/mocked');
  const [channelSaved, setChannelSaved] = useState(false);
  const [testAlertSent, setTestAlertSent] = useState(false);

  // API Docs state (K4)
  const [selectedEndpoint, setSelectedEndpoint] = useState<'devices' | 'command' | 'telemetry'>('devices');
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Manejo de creación de API Key
  const handleCreateApiKey = () => {
    if (!newKeyName.trim()) return;
    const scopes: string[] = [];
    if (newKeyScopeTelemetry) scopes.push('telemetry:read', 'telemetry:write');
    if (newKeyScopeCommands) scopes.push('commands:dispatch');
    if (newKeyScopeDevices) scopes.push('devices:read');

    const randomSecret = `sk_live_${Math.random().toString(36).substring(2)}${Math.random().toString(36).substring(2)}`;
    const newKey: ApiKeyItem = {
      id: `key-${Date.now()}`,
      name: newKeyName.trim(),
      prefix: `${randomSecret.substring(0, 11)}...`,
      scopes,
      createdAt: new Date().toISOString().split('T')[0],
      expiresAt: '2027-10-24',
      lastUsed: 'Nunca',
      status: 'active'
    };

    setApiKeys([newKey, ...apiKeys]);
    setGeneratedSecret(randomSecret);
    setNewKeyName('');
    setIsCreatingKey(false);
  };

  const handleRevokeKey = (id: string) => {
    setApiKeys(apiKeys.map((k) => (k.id === id ? { ...k, status: 'revoked' } : k)));
  };

  const handleTestWebhook = () => {
    setTestWebhookStatus('testing');
    setTimeout(() => {
      setTestWebhookStatus('success');
      setTimeout(() => setTestWebhookStatus(null), 3000);
    }, 800);
  };

  const handleTestTelegram = () => {
    setTestAlertSent(true);
    setTimeout(() => setTestAlertSent(false), 3000);
  };

  const tabs = [
    { id: 'connectors', label: 'Conexiones Activas (D1)', icon: Server },
    { id: 'mqtt_tcp', label: 'MQTT & Gateway TCP (D2, D3, D5)', icon: Network },
    { id: 'adapters', label: 'Adaptadores (D6)', icon: FileCode },
    { id: 'api_keys', label: 'API Keys (K2)', icon: Key },
    { id: 'webhooks', label: 'Webhooks & Entregas (K3, K5)', icon: WebhookIcon },
    { id: 'notification_channels', label: 'Canales Notificación (H3)', icon: Mail },
    { id: 'api_docs', label: 'API Reference & cURL (K4)', icon: Code2 }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Integraciones, Conexiones y APIs"
        subtitle="Separación arquitectónica estricta entre el transporte de red, adaptadores multiprotocolo, llaves seguras y webhooks."
        icon={Network}
      />

      {/* Tabs bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--iot-surface-border)] pb-2 overflow-x-auto">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as TabType)}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all',
                isActive
                  ? 'bg-[var(--iot-primary)] text-white shadow-sm'
                  : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: CONECTORES ACTIVOS (D1)                                       */}
      {/* ==================================================================== */}
      {activeTab === 'connectors' && (
        <Panel title="Endpoints de Red y Brokers Disponibles" subtitle="Estado operativo en tiempo real">
          <DataTable
            columns={[
              {
                key: 'name',
                header: 'Conexión / Endpoint',
                render: (c: ConnectorItem) => (
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--iot-ink-primary)]">{c.name}</span>
                    <span className="iot-mono text-[11px] text-[var(--iot-ink-secondary)]">{c.endpoint}</span>
                  </div>
                )
              },
              {
                key: 'type',
                header: 'Protocolo y Versión',
                render: (c: ConnectorItem) => {
                  const typeLabels = {
                    mqtt_5: 'MQTT 5.0 (Full Spec)',
                    mqtt_311: 'MQTT 3.1.1',
                    http_rest: 'HTTP/HTTPS REST',
                    tcp_gps: 'TCP Binario GPS (R12L-F)'
                  };
                  return <Badge tone="accent">{typeLabels[c.type]}</Badge>;
                }
              },
              {
                key: 'devices',
                header: 'Dispositivos Asociados',
                render: (c: ConnectorItem) => (
                  <span className="iot-mono text-xs font-semibold">{c.devicesAttached} conectados</span>
                )
              },
              {
                key: 'lastActivity',
                header: 'Última Actividad',
                render: (c: ConnectorItem) => <span className="text-xs text-[var(--iot-ink-secondary)]">{c.lastActivity}</span>
              },
              {
                key: 'status',
                header: 'Estado',
                render: (c: ConnectorItem) => (
                  <Badge tone={c.status === 'active' ? 'success' : 'danger'}>
                    {c.status === 'active' ? 'Operativo' : 'Inactivo'}
                  </Badge>
                )
              }
            ]}
            rows={connectors}
            empty={
              loadingConnectors ? (
                <EmptyState icon={RefreshCw} title="Cargando conexiones…" />
              ) : connectorsError ? (
                <EmptyState icon={AlertCircle} title="Error al cargar conexiones" description={connectorsError} />
              ) : (
                <EmptyState icon={Network} title="Sin conexiones configuradas" description="Los brokers y gateways conectados aparecerán aquí." />
              )
            }
            rowKey={(c) => c.id}
          />
        </Panel>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: CONFIGURACIÓN MQTT Y GATEWAY TCP (D2, D3, D5)                 */}
      {/* ==================================================================== */}
      {activeTab === 'mqtt_tcp' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel
              title="Parámetros del Broker MQTT"
              subtitle="Diferenciación estricta entre especificaciones MQTT 3.1.1 y MQTT 5.0 (UI.md §D2)"
            >
              <div className="space-y-4 text-xs">
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Versión del Protocolo MQTT</label>
                  <div className="mt-1.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMqttVersion('5.0');
                        setCleanStart(true);
                      }}
                      className={cn(
                        'flex-1 rounded-lg border py-2 text-xs font-semibold transition-colors',
                        mqttVersion === '5.0'
                          ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                          : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                      )}
                    >
                      MQTT 5.0 (Recomendado)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMqttVersion('3.1.1')}
                      className={cn(
                        'flex-1 rounded-lg border py-2 text-xs font-semibold transition-colors',
                        mqttVersion === '3.1.1'
                          ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]'
                          : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]'
                      )}
                    >
                      MQTT 3.1.1
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-[var(--iot-ink-secondary)]">Host del Broker</label>
                    <TextInput value={mqttHost} onChange={(e) => setMqttHost(e.target.value)} className="iot-mono" />
                  </div>
                  <div>
                    <label className="font-medium text-[var(--iot-ink-secondary)]">Puerto</label>
                    <TextInput type="number" value={mqttPort} onChange={(e) => setMqttPort(Number(e.target.value))} className="iot-mono" />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-[var(--iot-ink-primary)]">Cifrado TLS (MQTTS)</h4>
                    <p className="text-[11px] text-[var(--iot-ink-secondary)]">Exige certificados x509 para handshake</p>
                  </div>
                  <Switch checked={useTls} onChange={setUseTls} />
                </div>

                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Keep Alive (Segundos)</label>
                  <TextInput type="number" value={keepAlive} onChange={(e) => setKeepAlive(Number(e.target.value))} />
                </div>

                {/* OPCIONES EXCLUSIVAS DE MQTT 5.0 */}
                {mqttVersion === '5.0' ? (
                  <div className="rounded-xl border border-[var(--iot-primary)]/30 bg-[var(--iot-primary-soft)]/20 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--iot-primary)] uppercase tracking-wider text-[11px]">
                        Propiedades Avanzadas MQTT 5.0:
                      </span>
                      <Badge tone="accent">MQTT 5.0 Only</Badge>
                    </div>

                    <div>
                      <label className="font-medium text-[var(--iot-ink-secondary)]">Session Expiry Interval (Segundos)</label>
                      <TextInput type="number" value={sessionExpiry} onChange={(e) => setSessionExpiry(Number(e.target.value))} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-medium text-[var(--iot-ink-secondary)]">Maximum Packet Size (Bytes)</label>
                        <TextInput type="number" value={maxPacketSize} onChange={(e) => setMaxPacketSize(Number(e.target.value))} />
                      </div>
                      <div>
                        <label className="font-medium text-[var(--iot-ink-secondary)]">Topic Alias Maximum</label>
                        <TextInput type="number" value={topicAliasMax} onChange={(e) => setTopicAliasMax(Number(e.target.value))} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-[11px] text-[var(--iot-ink-secondary)]">
                    Las extensiones de propiedades de usuario, alias de tópicos y expiración de sesión están desactivadas en modo MQTT 3.1.1.
                  </div>
                )}
              </div>
            </Panel>

            <Panel title="Configuración de Tópicos y Last Will (D3)" subtitle="Plantillas y políticas LWT">
              <div className="space-y-4 text-xs">
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Tópico Last Will and Testament (LWT)</label>
                  <TextInput value={lwtTopic} onChange={(e) => setLwtTopic(e.target.value)} className="iot-mono text-[var(--iot-danger)]" />
                  <p className="mt-1 text-[10px] text-[var(--iot-ink-tertiary)]">
                    Publicado automáticamente por el broker ante desconexión inesperada del dispositivo.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-[var(--iot-ink-secondary)]">LWT QoS</label>
                    <select
                      value={lwtQos}
                      onChange={(e) => setLwtQos(Number(e.target.value))}
                      className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs text-[var(--iot-ink-primary)]"
                    >
                      <option value={0}>QoS 0 (At most once)</option>
                      <option value={1}>QoS 1 (At least once)</option>
                      <option value={2}>QoS 2 (Exactly once)</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-center">
                    <label className="font-medium text-[var(--iot-ink-secondary)] mb-1">LWT Retain</label>
                    <Switch checked={lwtRetain} onChange={setLwtRetain} label="Mensaje Retenido" />
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--iot-surface-border)] flex items-center justify-between">
                  <Button
                    variant="primary"
                    icon={mqttSaved ? Check : Save}
                    onClick={() => {
                      setMqttSaved(true);
                      setTimeout(() => setMqttSaved(false), 2000);
                    }}
                  >
                    {mqttSaved ? 'Guardado Exitosamente' : 'Guardar Configuración MQTT'}
                  </Button>
                </div>
              </div>
            </Panel>
          </div>

          <Panel title="Gateway TCP para Rastreadores GPS (D5)" subtitle="SEEWORLD R12L-F, Queclink y terminales vehiculares">
            <div className="max-w-xl space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Puerto de Escucha TCP</label>
                  <TextInput type="number" value={tcpPort} onChange={(e) => setTcpPort(Number(e.target.value))} className="iot-mono" />
                </div>
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Socket Timeout (Segundos)</label>
                  <TextInput type="number" value={tcpTimeout} onChange={(e) => setTcpTimeout(Number(e.target.value))} />
                </div>
              </div>

              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Framing y Delimitadores de Paquete</label>
                <TextInput value={tcpFraming} disabled className="iot-mono opacity-80" />
              </div>

              <div className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 space-y-1">
                <span className="font-semibold text-[var(--iot-ink-primary)]">Algoritmo de Verificación de Integridad:</span>
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                  CRC-ITU 16 bits sobre la trama binaria sin cabecera ni cola de parada.
                </p>
              </div>

              <Button
                variant="primary"
                icon={tcpSaved ? Check : Save}
                onClick={() => {
                  setTcpSaved(true);
                  setTimeout(() => setTcpSaved(false), 2000);
                }}
              >
                {tcpSaved ? 'Parámetros Actualizados' : 'Actualizar Parámetros TCP'}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: CATÁLOGO DE ADAPTADORES (D6)                                  */}
      {/* ==================================================================== */}
      {activeTab === 'adapters' && (
        <Panel title="Catálogo de Adaptadores de Protocolo" subtitle="Extensibilidad basada en patrón Strategy (UI.md §D6)">
          <DataTable
            columns={[
              {
                key: 'name',
                header: 'Adaptador',
                render: (a: AdapterItem) => (
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--iot-ink-primary)]">{a.name}</span>
                    <span className="text-xs text-[var(--iot-ink-secondary)]">{a.family}</span>
                  </div>
                )
              },
              {
                key: 'transport',
                header: 'Transporte Compatible',
                render: (a: AdapterItem) => <span className="iot-mono text-xs">{a.transport}</span>
              },
              {
                key: 'version',
                header: 'Versión',
                render: (a: AdapterItem) => <Badge tone="neutral">{a.version}</Badge>
              },
              {
                key: 'caps',
                header: 'Capacidades',
                render: (a: AdapterItem) => (
                  <div className="flex gap-1.5 text-xs">
                    {a.commandsSupported && <Badge tone="accent">Comandos</Badge>}
                    {a.gpsSupported && <Badge tone="success">GPS</Badge>}
                  </div>
                )
              },
              {
                key: 'status',
                header: 'Estado',
                render: (a: AdapterItem) => (
                  <Badge tone={a.status === 'ready' ? 'success' : 'warning'}>
                    {a.status === 'ready' ? 'Producción' : 'Beta'}
                  </Badge>
                )
              }
            ]}
            rows={adapters}
            empty={
              loadingAdapters ? (
                <EmptyState icon={RefreshCw} title="Cargando adaptadores…" />
              ) : adaptersError ? (
                <EmptyState icon={AlertCircle} title="Error al cargar adaptadores" description={adaptersError} />
              ) : (
                <EmptyState icon={Network} title="Sin adaptadores registrados" description="El catálogo de adaptadores de protocolo aparecerá aquí." />
              )
            }
            rowKey={(a) => a.id}
          />
        </Panel>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: API KEYS (K2)                                                 */}
      {/* ==================================================================== */}
      {activeTab === 'api_keys' && (
        <div className="space-y-6">
          <Panel
            title="Claves de API de la Organización"
            subtitle="Credenciales seguras para integración con ERPs externos, backend-to-backend y microservicios (UI.md §K2)"
            actions={
              <Button variant="primary" size="sm" icon={Plus} onClick={() => setIsCreatingKey(true)}>
                Crear API Key
              </Button>
            }
          >
            {/* Modal de Creación */}
            {isCreatingKey && (
              <div className="mb-6 rounded-xl border border-[var(--iot-primary)]/40 bg-[var(--iot-surface-2)] p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-sm text-[var(--iot-ink-primary)]">Generar Nueva API Key</h4>
                  <button
                    type="button"
                    onClick={() => setIsCreatingKey(false)}
                    className="text-xs text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
                  >
                    Cancelar
                  </button>
                </div>

                <div className="space-y-3 text-xs max-w-lg">
                  <div>
                    <label className="font-medium text-[var(--iot-ink-secondary)]">Nombre o Identificador del Sistema</label>
                    <TextInput
                      placeholder="Ej: Conector SAP ERP Almacén"
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="font-medium text-[var(--iot-ink-secondary)] block mb-1">Permisos Scoped (RBAC)</label>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newKeyScopeTelemetry}
                          onChange={(e) => setNewKeyScopeTelemetry(e.target.checked)}
                          className="rounded text-[var(--iot-primary)]"
                        />
                        <span className="text-[var(--iot-ink-primary)]">telemetry:read & telemetry:write</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newKeyScopeCommands}
                          onChange={(e) => setNewKeyScopeCommands(e.target.checked)}
                          className="rounded text-[var(--iot-primary)]"
                        />
                        <span className="text-[var(--iot-ink-primary)]">commands:dispatch (Disparo de actuadores)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newKeyScopeDevices}
                          onChange={(e) => setNewKeyScopeDevices(e.target.checked)}
                          className="rounded text-[var(--iot-primary)]"
                        />
                        <span className="text-[var(--iot-ink-primary)]">devices:read (Inventario y presencia)</span>
                      </label>
                    </div>
                  </div>

                  <Button variant="primary" size="sm" icon={Key} onClick={handleCreateApiKey}>
                    Generar Clave Segura
                  </Button>
                </div>
              </div>
            )}

            {/* Modal de Revelado de Token Único */}
            {generatedSecret && (
              <div className="mb-6 rounded-xl border border-[var(--iot-warning)] bg-[var(--iot-warning-soft)]/20 p-4 space-y-3">
                <div className="flex items-center gap-2 text-[var(--iot-warning)] font-semibold text-xs">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Guarda este secreto ahora. No se volverá a mostrar por motivos de seguridad.</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={generatedSecret}
                    className="flex-1 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 py-2 iot-mono text-xs text-[var(--iot-ink-primary)]"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copiedKey ? Check : Copy}
                    onClick={() => {
                      navigator.clipboard.writeText(generatedSecret);
                      setCopiedKey(true);
                      setTimeout(() => setCopiedKey(false), 2000);
                    }}
                  >
                    {copiedKey ? 'Copiado' : 'Copiar'}
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => setGeneratedSecret(null)}
                  className="text-xs text-[var(--iot-ink-secondary)] underline hover:text-[var(--iot-ink-primary)]"
                >
                  Entendido, ya la he guardado
                </button>
              </div>
            )}

            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Nombre de la Clave',
                  render: (k: ApiKeyItem) => (
                    <div className="flex flex-col">
                      <span className="font-semibold text-[var(--iot-ink-primary)]">{k.name}</span>
                      <span className="iot-mono text-[11px] text-[var(--iot-ink-tertiary)]">{k.prefix}</span>
                    </div>
                  )
                },
                {
                  key: 'scopes',
                  header: 'Permisos Scoped',
                  render: (k: ApiKeyItem) => (
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((s) => (
                        <span key={s} className="rounded bg-[var(--iot-surface-2)] px-1.5 py-0.5 text-[10px] iot-mono text-[var(--iot-ink-secondary)]">
                          {s}
                        </span>
                      ))}
                    </div>
                  )
                },
                {
                  key: 'createdAt',
                  header: 'Creada / Expira',
                  render: (k: ApiKeyItem) => (
                    <div className="text-xs text-[var(--iot-ink-secondary)]">
                      <div>{k.createdAt}</div>
                      <div className="text-[10px] text-[var(--iot-ink-tertiary)]">Hasta {k.expiresAt}</div>
                    </div>
                  )
                },
                {
                  key: 'lastUsed',
                  header: 'Último Uso',
                  render: (k: ApiKeyItem) => <span className="text-xs text-[var(--iot-ink-secondary)]">{k.lastUsed}</span>
                },
                {
                  key: 'status',
                  header: 'Estado',
                  render: (k: ApiKeyItem) => (
                    <Badge tone={k.status === 'active' ? 'success' : 'neutral'}>
                      {k.status === 'active' ? 'Activa' : 'Revocada'}
                    </Badge>
                  )
                },
                {
                  key: 'actions',
                  header: 'Acciones',
                  render: (k: ApiKeyItem) =>
                    k.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(k.id)}
                        className="text-xs text-[var(--iot-danger)] hover:underline"
                      >
                        Revocar
                      </button>
                    ) : (
                      <span className="text-xs text-[var(--iot-ink-tertiary)]">—</span>
                    )
                }
              ]}
              rows={apiKeys}
              empty={<EmptyState icon={Network} title="Sin API keys" description="Las llaves de API que generes aparecerán aquí." />}
              rowKey={(k) => k.id}
            />
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: WEBHOOKS Y REGISTRO DE ENTREGAS (K3, K5)                      */}
      {/* ==================================================================== */}
      {activeTab === 'webhooks' && (
        <div className="space-y-6">
          <Panel
            title="Webhooks Salientes"
            subtitle="Notificación de eventos HTTP POST con firma HMAC-SHA256 (UI.md §K3)"
            actions={
              <Button
                variant="secondary"
                size="sm"
                icon={Send}
                loading={testWebhookStatus === 'testing'}
                onClick={handleTestWebhook}
              >
                {testWebhookStatus === 'success' ? 'Ping Exitoso (200 OK)' : 'Probar Envío Ping'}
              </Button>
            }
          >
            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Nombre / Endpoint',
                  render: (w: WebhookItem) => (
                    <div className="flex flex-col">
                      <span className="font-semibold text-[var(--iot-ink-primary)]">{w.name}</span>
                      <span className="iot-mono text-[11px] text-[var(--iot-ink-secondary)]">{w.url}</span>
                    </div>
                  )
                },
                {
                  key: 'events',
                  header: 'Eventos Suscritos',
                  render: (w: WebhookItem) => (
                    <div className="flex flex-wrap gap-1">
                      {w.events.map((e) => (
                        <Badge key={e} tone="accent">
                          {e}
                        </Badge>
                      ))}
                    </div>
                  )
                },
                {
                  key: 'successRate',
                  header: 'Tasa Éxito',
                  render: (w: WebhookItem) => (
                    <span className="iot-mono text-xs font-semibold text-[var(--iot-success)]">{w.successRate}</span>
                  )
                },
                {
                  key: 'lastTriggered',
                  header: 'Último Disparo',
                  render: (w: WebhookItem) => <span className="text-xs text-[var(--iot-ink-secondary)]">{w.lastTriggered}</span>
                },
                {
                  key: 'status',
                  header: 'Estado',
                  render: (w: WebhookItem) => <Badge tone="success">Activo</Badge>
                }
              ]}
              rows={webhooks}
              empty={<EmptyState icon={Network} title="Sin webhooks configurados" description="Los webhooks de eventos aparecerán aquí." />}
              rowKey={(w) => w.id}
            />

            <div className="mt-4 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs space-y-1">
              <span className="font-semibold text-[var(--iot-ink-primary)]">Validación Criptográfica de Integridad:</span>
              <p className="text-[11px] text-[var(--iot-ink-secondary)]">
                Cada payload incluye el encabezado <code className="iot-mono text-[var(--iot-primary)]">X-Hub-Signature-256</code> conteniendo la firma HMAC con algoritmo SHA-256 de la carga JSON.
              </p>
            </div>
          </Panel>

          {/* Historial de Entregas (K5) */}
          <Panel title="Registro de Entregas Recientes (Logs Saneados)" subtitle="Últimos 4 eventos despachados por el motor de webhooks">
            <DataTable
              columns={[
                {
                  key: 'event',
                  header: 'Evento Despachado',
                  render: (d: WebhookDeliveryLog) => <span className="iot-mono text-xs font-semibold">{d.event}</span>
                },
                {
                  key: 'status',
                  header: 'HTTP Status',
                  render: (d: WebhookDeliveryLog) => (
                    <Badge tone={d.status === 200 ? 'success' : 'danger'}>HTTP {d.status}</Badge>
                  )
                },
                {
                  key: 'duration',
                  header: 'Latencia RTT',
                  render: (d: WebhookDeliveryLog) => (
                    <span className="iot-mono text-xs text-[var(--iot-ink-secondary)]">{d.durationMs} ms</span>
                  )
                },
                {
                  key: 'timestamp',
                  header: 'Hora',
                  render: (d: WebhookDeliveryLog) => (
                    <span className="text-xs text-[var(--iot-ink-tertiary)]">{d.timestamp}</span>
                  )
                }
              ]}
              rows={deliveryLogs}
              empty={<EmptyState icon={Network} title="Sin entregas registradas" description="El historial de entregas de webhooks aparecerá aquí." />}
              rowKey={(d) => d.id}
            />
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 6: CANALES DE NOTIFICACIÓN EXTERNA (H3)                          */}
      {/* ==================================================================== */}
      {activeTab === 'notification_channels' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Email SMTP */}
          <Panel title="Canal Correo Electrónico (SMTP)" subtitle="Notificaciones transaccionales y alertas críticas (UI.md §H3)">
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Servidor SMTP</label>
                  <TextInput value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className="iot-mono" />
                </div>
                <div>
                  <label className="font-medium text-[var(--iot-ink-secondary)]">Puerto</label>
                  <TextInput type="number" value={smtpPort} onChange={(e) => setSmtpPort(Number(e.target.value))} className="iot-mono" />
                </div>
              </div>

              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Dirección Remitente (From)</label>
                <TextInput value={smtpSender} onChange={(e) => setSmtpSender(e.target.value)} />
              </div>

              <div className="pt-2 border-t border-[var(--iot-surface-border)]">
                <Button
                  variant="primary"
                  size="sm"
                  icon={channelSaved ? Check : Save}
                  onClick={() => {
                    setChannelSaved(true);
                    setTimeout(() => setChannelSaved(false), 2000);
                  }}
                >
                  {channelSaved ? 'SMTP Guardado' : 'Guardar Servidor SMTP'}
                </Button>
              </div>
            </div>
          </Panel>

          {/* Telegram & Slack */}
          <Panel title="Canales de Chat (Telegram & Slack)" subtitle="Alertas push instantáneas para operadores y supervisores">
            <div className="space-y-4 text-xs">
              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Telegram Bot Token</label>
                <TextInput type="password" value={telegramToken} onChange={(e) => setTelegramToken(e.target.value)} className="iot-mono" />
              </div>

              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Telegram Chat ID / Canal</label>
                <TextInput value={telegramChatId} onChange={(e) => setTelegramChatId(e.target.value)} className="iot-mono" />
              </div>

              <div>
                <label className="font-medium text-[var(--iot-ink-secondary)]">Slack Incoming Webhook URL</label>
                <TextInput value={slackWebhookUrl} onChange={(e) => setSlackWebhookUrl(e.target.value)} className="iot-mono" />
              </div>

              <div className="flex gap-2 pt-2 border-t border-[var(--iot-surface-border)]">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Send}
                  onClick={handleTestTelegram}
                >
                  {testAlertSent ? '¡Mensaje Enviado al Bot!' : 'Enviar Prueba al Canal'}
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 7: DOCUMENTACIÓN INTERACTIVA DE API (K4)                         */}
      {/* ==================================================================== */}
      {activeTab === 'api_docs' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Endpoint selector */}
          <Panel title="Endpoints Disponibles" subtitle="REST API v1" className="lg:col-span-1">
            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedEndpoint('devices')}
                className={cn(
                  'w-full text-left rounded-lg p-3 transition-colors border',
                  selectedEndpoint === 'devices'
                    ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/40'
                    : 'border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded bg-[var(--iot-success)] px-1.5 py-0.5 text-[10px] font-bold text-white">GET</span>
                  <span className="iot-mono font-semibold text-[var(--iot-ink-primary)]">/api/v1/devices</span>
                </div>
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">Listado de dispositivos y presencia online</p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedEndpoint('command')}
                className={cn(
                  'w-full text-left rounded-lg p-3 transition-colors border',
                  selectedEndpoint === 'command'
                    ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/40'
                    : 'border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded bg-[var(--iot-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white">POST</span>
                  <span className="iot-mono font-semibold text-[var(--iot-ink-primary)]">/api/v1/devices/{'{id}'}/commands</span>
                </div>
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">Disparar comando o relevador con clave idempotente</p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedEndpoint('telemetry')}
                className={cn(
                  'w-full text-left rounded-lg p-3 transition-colors border',
                  selectedEndpoint === 'telemetry'
                    ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/40'
                    : 'border-[var(--iot-surface-border)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="rounded bg-[var(--iot-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white">POST</span>
                  <span className="iot-mono font-semibold text-[var(--iot-ink-primary)]">/api/v1/ingest/telemetry</span>
                </div>
                <p className="text-[11px] text-[var(--iot-ink-secondary)]">Ingesta de telemetría normalizada HTTP</p>
              </button>
            </div>
          </Panel>

          {/* Interactive Documentation Panel */}
          <Panel title="Detalle del Endpoint & Generador cURL" subtitle="Copie y ejecute en su terminal" className="lg:col-span-2">
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--iot-ink-primary)]">Ejemplo de Solicitud cURL:</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={copiedCurl ? Check : Copy}
                  onClick={() => {
                    const curlCmd =
                      selectedEndpoint === 'command'
                        ? `curl -X POST https://api.iot.internal/api/v1/devices/dev-relay-01/commands \\\n  -H "Authorization: Bearer sk_live_9a4f..." \\\n  -H "Idempotency-Key: ${Date.now()}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"command": "toggle_switch", "channel": 1, "value": true}'`
                        : `curl -X GET https://api.iot.internal/api/v1/devices \\\n  -H "Authorization: Bearer sk_live_9a4f..."`;
                    navigator.clipboard.writeText(curlCmd);
                    setCopiedCurl(true);
                    setTimeout(() => setCopiedCurl(false), 2000);
                  }}
                >
                  {copiedCurl ? 'cURL Copiado' : 'Copiar cURL'}
                </Button>
              </div>

              <pre className="rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4 iot-mono text-[11px] text-[var(--iot-ink-primary)] overflow-x-auto leading-relaxed">
                {selectedEndpoint === 'command'
                  ? `curl -X POST https://api.iot.internal/api/v1/devices/dev-relay-01/commands \\\n  -H "Authorization: Bearer sk_live_9a4f..." \\\n  -H "Idempotency-Key: ${Date.now()}" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "command": "toggle_switch",\n    "channel": 1,\n    "value": true\n  }'`
                  : selectedEndpoint === 'telemetry'
                  ? `curl -X POST https://api.iot.internal/api/v1/ingest/telemetry \\\n  -H "Authorization: Bearer sk_live_9a4f..." \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "deviceId": "dev-glp-01",\n    "timestamp": "${new Date().toISOString()}",\n    "metrics": {\n      "pressure_bar": 7.42,\n      "temp_c": 23.8\n    }\n  }'`
                  : `curl -X GET https://api.iot.internal/api/v1/devices \\\n  -H "Authorization: Bearer sk_live_9a4f..."`}
              </pre>

              <div>
                <span className="font-semibold text-[var(--iot-ink-primary)]">Respuesta Esperada (HTTP 200 OK):</span>
                <pre className="mt-1.5 rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-4 iot-mono text-[11px] text-[var(--iot-success)] overflow-x-auto leading-relaxed">
                  {selectedEndpoint === 'command'
                    ? `{\n  "status": "Accepted",\n  "commandId": "cmd-88219",\n  "dispatchAt": "${new Date().toISOString()}",\n  "targetTransport": "MQTT 5.0",\n  "qos": 1\n}`
                    : selectedEndpoint === 'telemetry'
                    ? `{\n  "ingested": true,\n  "recordsProcessed": 1,\n  "alertsTriggered": 0\n}`
                    : `[\n  {\n    "id": "dev-glp-01",\n    "name": "Sensor Presión GLP #01",\n    "protocol": "MQTT 5.0",\n    "status": "online",\n    "lastSeen": "${new Date().toISOString()}"\n  }\n]`}
                </pre>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};

export default IntegrationsPage;
