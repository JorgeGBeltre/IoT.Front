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
  ExternalLink
} from 'lucide-react';
import {
  PageHeader,
  Panel,
  Button,
  Badge,
  DataTable,
  Column,
  EmptyState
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

/**
 * Integrations & Protocols Hub — Centro de conexiones, brokers y adaptadores
 */
export const IntegrationsPage: React.FC = () => {
  const [connectors, setConnectors] = useState<ConnectorItem[]>([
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
      lastActivity: 'Hace 30 seg'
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

  const columns: Column<ConnectorItem>[] = [
    {
      key: 'name',
      header: 'Conexión / Protocolo',
      render: (c) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{c.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{c.endpoint}</span>
        </div>
      )
    },
    {
      key: 'type',
      header: 'Protocolo / Transporte',
      render: (c) => {
        const typeLabels = {
          mqtt_5: 'MQTT 5.0 (Full Spec)',
          mqtt_311: 'MQTT 3.1.1',
          http_rest: 'HTTP/HTTPS REST',
          tcp_gps: 'TCP Binario GPS'
        };
        return (
          <Badge tone="accent">
            {typeLabels[c.type]}
          </Badge>
        );
      }
    },
    {
      key: 'devices',
      header: 'Dispositivos',
      render: (c) => (
        <span className="iot-mono text-xs font-medium">
          {c.devicesAttached} conectados
        </span>
      )
    },
    {
      key: 'status',
      header: 'Estado del Servicio',
      render: (c) => (
        <Badge tone={c.status === 'active' ? 'success' : 'danger'}>
          {c.status === 'active' ? 'Operativo' : 'Inactivo'}
        </Badge>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de Conexiones & Protocolos"
        subtitle="Administración de brokers MQTT (3.1/3.1.1/5.0), gateways TCP para GPS y APIs de ingesta HTTP."
        icon={Network}
        actions={
          <Button variant="primary" icon={Plus}>
            Nueva Conexión
          </Button>
        }
      />

      <Panel title="Conectores Activos">
        <DataTable
          columns={columns}
          rows={connectors}
          rowKey={(c) => c.id}
          empty={
            <EmptyState
              icon={Network}
              title="Sin conexiones registradas"
              description="Configura los brokers o endpoints para recibir telemetría."
            />
          }
        />
      </Panel>
    </div>
  );
};
