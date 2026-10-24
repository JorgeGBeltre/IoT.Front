import React, { useState } from 'react';
import {
  HardDriveDownload,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  FileCode,
  Layers,
  RefreshCw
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

interface FirmwareItem {
  id: string;
  name: string;
  version: string;
  model: string;
  sha256: string;
  size: string;
  releasedAt: string;
}

/**
 * Firmware & OTA — Inventario de binarios y gestión de despliegues
 */
export const FirmwarePage: React.FC = () => {
  const [binaries] = useState<FirmwareItem[]>([
    {
      id: 'fw-1',
      name: 'ESP32 Relay Controller Pro',
      version: 'v2.1.0',
      model: 'ESP32_RELAY_WIFI',
      sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
      size: '1.24 MB',
      releasedAt: '2026-10-15'
    },
    {
      id: 'fw-2',
      name: 'GLP Telemetry Sensor Node',
      version: 'v1.4.2',
      model: 'ESP32_GLP_PRESSURE',
      sha256: '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
      size: '980 KB',
      releasedAt: '2026-09-28'
    }
  ]);

  const columns: Column<FirmwareItem>[] = [
    {
      key: 'name',
      header: 'Firmware / Nombre',
      render: (f) => (
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--iot-text-primary)]">{f.name}</span>
          <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]">{f.model}</span>
        </div>
      )
    },
    {
      key: 'version',
      header: 'Versión',
      render: (f) => (
        <Badge tone="accent">
          {f.version}
        </Badge>
      )
    },
    {
      key: 'hash',
      header: 'Integridad SHA-256',
      render: (f) => (
        <span className="iot-mono text-[11px] text-[var(--iot-text-secondary)]" title={f.sha256}>
          {f.sha256.slice(0, 16)}...
        </span>
      )
    },
    {
      key: 'size',
      header: 'Tamaño',
      render: (f) => (
        <span className="text-xs text-[var(--iot-text-secondary)]">{f.size}</span>
      )
    },
    {
      key: 'date',
      header: 'Fecha',
      render: (f) => (
        <span className="text-xs text-[var(--iot-text-tertiary)]">{f.releasedAt}</span>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventario de Firmware & OTA"
        subtitle="Control de versiones de firmware, verificación criptográfica SHA-256 y despliegues remotos."
        icon={HardDriveDownload}
        actions={
          <Button variant="primary" icon={Upload}>
            Subir Binario
          </Button>
        }
      />

      <Panel title="Binarios Disponibles">
        <DataTable
          columns={columns}
          rows={binaries}
          rowKey={(f) => f.id}
          empty={
            <EmptyState
              icon={HardDriveDownload}
              title="Sin firmwares registrados"
              description="Sube archivos de firmware .bin validados para habilitar actualizaciones remotas OTA."
            />
          }
        />
      </Panel>
    </div>
  );
};
