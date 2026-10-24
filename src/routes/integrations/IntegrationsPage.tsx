import React, { useState } from 'react';
import {
  Network,
  Plus,
  Server,
  Key,
  Webhook,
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
  RotateCcw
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

type TabType = 'connectors' | 'mqtt_config' | 'tcp_config' | 'adapters';

/**
 * D1–D6. Centro de Conexiones, Protocolos y Adaptadores (UI.md §5 D)
 */
export const IntegrationsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('connectors');

  const [connectors] = useState<ConnectorItem[]>([
    {
      id: 'conn-1',
      name: 'Broker Principal MQTTnet v5',
      type: 'mqtt_5',
      endpoint: 'tcp://broker.iot.internal:1883',
      devicesAttached: 8,
      status: 'active',
      lastActivity: 'En vivo'
    },
    {
      id: 'conn-2',
      name: 'Gateway TCP Rastreadores GPS',
      type: 'tcp_gps',
      endpoint: 'tcp://0.0.0.0:5050 (R12L-F Parser)',
      devicesAttached: 4,
      status: 'active',
      lastActivity: 'Hace 15 seg'
    },
    {
      id: 'conn-3',
      name: 'API Ingesta HTTP/REST Webhook',
      type: 'http_rest',
      endpoint: 'https://api.iot.internal/api/v1/ingest',
      devicesAttached: 2,
      status: 'active',
      lastActivity: 'Hace 2 min'
    }
  ]);

  const [adapters] = useState<AdapterItem[]>([
    {
      id: 'adapt-1',
      name: 'GlpPressureAdapter',
      family: 'ESP32 GLP Sensor Node',
      transport: 'MQTT 5.0 / 3.1.1',
      version: 'v1.4.0',
      status: 'ready',
      commandsSupported: true,
      gpsSupported: false
    },
    {
      id: 'adapt-2',
      name: 'SeeworldR12LfAdapter',
      family: 'Seeworld R12L-F Cellular GPS',
      transport: 'TCP Socket (Binary)',
      version: 'v2.1.0',
      status: 'ready',
      commandsSupported: true,
      gpsSupported: true
    },
    {
      id: 'adapt-3',
      name: 'RelaySwitchAdapter',
      family: 'ESP32 Wi-Fi Relay Switch',
      transport: 'MQTT 5.0',
      version: 'v1.2.0',
      status: 'ready',
      commandsSupported: true,
      gpsSupported: false
    },
    {
      id: 'adapt-4',
      name: 'QueclinkGv300Adapter',
      family: 'Queclink @Track Protocol',
      transport: 'TCP / UDP Socket',
      version: 'v1.0.0-beta',
      status: 'beta',
      commandsSupported: false,
      gpsSupported: true
    }
  ]);

  // MQTT Config State (D2 & D3)
  const [mqttVersion, setMqttVersion] = useState<'5.0' | '3.1.1'>('5.0');
  const [mqttHost, setMqttHost] = useState('broker.iot.internal');
  const [mqttPort, setMqttPort] = useState(1883);
  const [useTls, setUseTls] = useState(false);
  const [keepAlive, setKeepAlive] = useState(60);
  const [cleanStart, setCleanStart] = useState(true);
  const [sessionExpiry, setSessionExpiry] = useState(3600); // Exclusivo MQTT 5
  const [maxPacketSize, setMaxPacketSize] = useState(65536); // Exclusivo MQTT 5
  const [topicAliasMax, setTopicAliasMax] = useState(10); // Exclusivo MQTT 5
  const [lwtTopic, setLwtTopic] = useState('devices/{chipId}/status');
  const [lwtQos, setLwtQos] = useState(1);
  const [lwtRetain, setLwtRetain] = useState(true);

  // TCP Config State (D5)
  const [tcpPort, setTcpPort] = useState(5050);
  const [tcpTimeout, setTcpTimeout] = useState(300);
  const [tcpFraming, setTcpFraming] = useState('0x78 0x78 (Standard 2-byte header)');

  const connectorColumns: Column<ConnectorItem>[] = [
    {
      key: 'name',
      header: 'Conexión / Endpoint',
      render: (c) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{c.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{c.endpoint}</span>
        </div>
      )
    },
    {
      key: 'type',
      header: 'Protocolo y Versión',
      render: (c) => {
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
      render: (c) => (
        <span className="iot-mono text-xs font-semibold">{c.devicesAttached} conectados</span>
      )
    },
    {
      key: 'lastActivity',
      header: 'Última Actividad',
      render: (c) => <span className="text-xs text-[var(--iot-text-secondary)]">{c.lastActivity}</span>
    },
    {
      key: 'status',
      header: 'Estado',
      render: (c) => (
        <Badge tone={c.status === 'active' ? 'success' : 'danger'}>
          {c.status === 'active' ? 'Operativo' : 'Inactivo'}
        </Badge>
      )
    }
  ];

  const adapterColumns: Column<AdapterItem>[] = [
    {
      key: 'name',
      header: 'Adaptador',
      render: (a) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{a.name}</span>
          <span className="text-xs text-[var(--iot-text-secondary)]">{a.family}</span>
        </div>
      )
    },
    {
      key: 'transport',
      header: 'Transporte Compatible',
      render: (a) => <span className="iot-mono text-xs">{a.transport}</span>
    },
    {
      key: 'version',
      header: 'Versión',
      render: (a) => <Badge tone="neutral">{a.version}</Badge>
    },
    {
      key: 'caps',
      header: 'Capacidades',
      render: (a) => (
        <div className="flex gap-1.5 text-xs">
          {a.commandsSupported && <Badge tone="accent">Comandos</Badge>}
          {a.gpsSupported && <Badge tone="success">GPS</Badge>}
        </div>
      )
    },
    {
      key: 'status',
      header: 'Estado',
      render: (a) => (
        <Badge tone={a.status === 'ready' ? 'success' : 'warning'}>
          {a.status === 'ready' ? 'Producción' : 'Beta'}
        </Badge>
      )
    }
  ];

  const tabs = [
    { id: 'connectors', label: 'Conexiones Activas (D1)', icon: Server },
    { id: 'mqtt_config', label: 'Configuración MQTT 3.1.1 / 5.0 (D2, D3)', icon: Network },
    { id: 'tcp_config', label: 'Gateway TCP GPS (D5)', icon: Radio },
    { id: 'adapters', label: 'Registro de Adaptadores (D6)', icon: FileCode }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de Protocolos, Conexiones y Adaptadores"
        subtitle="Separación arquitectónica estricta entre el transporte de red y la decodificación de mensajes."
        icon={Network}
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--iot-surface-border)] pb-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as TabType)}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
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

      {/* TAB 1: CONEXIONES ACTIVAS */}
      {activeTab === 'connectors' && (
        <Panel title="Endpoints de Red y Brokers Disponibles" subtitle="Estado operativo en tiempo real">
          <DataTable columns={connectorColumns} rows={connectors} rowKey={(c) => c.id} />
        </Panel>
      )}

      {/* TAB 2: CONFIGURACIÓN MQTT PROFUNDA (D2 & D3) */}
      {activeTab === 'mqtt_config' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel
            title="Parámetros del Broker MQTT"
            subtitle="Diferenciación estricta entre especificaciones MQTT 3.1.1 y MQTT 5.0"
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
                    onClick={() => {
                      setMqttVersion('3.1.1');
                    }}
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

              {/* OPCIONES EXCLUSIVAS DE MQTT 5.0 (UI.md D2) */}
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
                    className="h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-3 text-xs"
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

              <div className="pt-3 border-t border-[var(--iot-surface-border)]">
                <Button variant="primary" icon={Save}>
                  Guardar Configuración MQTT
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 3: GATEWAY TCP PARA GPS (D5) */}
      {activeTab === 'tcp_config' && (
        <Panel title="Gateway TCP para Rastreadores GPS" subtitle="SEEWORLD R12L-F, Coban y terminales vehiculares">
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
                CRC-ITU 16 bits sobre la trama de datos sin cabecera ni cola de parada.
              </p>
            </div>

            <Button variant="primary" icon={Save}>
              Actualizar Parámetros TCP
            </Button>
          </div>
        </Panel>
      )}

      {/* TAB 4: ADAPTADORES EXTENSIBLES (D6) */}
      {activeTab === 'adapters' && (
        <Panel title="Catálogo de Adaptadores de Protocolo" subtitle="Extensibilidad basada en patrón Strategy">
          <DataTable columns={adapterColumns} rows={adapters} rowKey={(a) => a.id} />
        </Panel>
      )}
    </div>
  );
};

export default IntegrationsPage;
