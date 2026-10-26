import React, { useEffect, useState } from 'react';
import {
  X,
  Key,
  Copy,
  Check,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  Info
} from 'lucide-react';
import { Device } from '../types';
import { apiClient } from '../shared/api/client';
import { Badge, Button, Panel } from '../shared/ui';

/**
 * Visor de credenciales de conexión del dispositivo.
 *
 * Importante (DIAGNOSTIC-FASE1.md §3.2 — `credenciales-firmware-fabricadas-en-cliente`):
 *   Las credenciales NO se generan en el cliente concatenando identificadores
 *   públicos (ChipId, MAC, TenantId). Esto crearía secretos predecibles de
 *   acceso al broker. El backend las emite durante el aprovisionamiento y
 *   este modal las lee vía API; si todavía no hay endpoint, mostramos un
 *   estado honesto en lugar de inventar valores.
 */
interface DeviceCredentialsModalProps {
  device: Device;
  onClose: () => void;
}

interface DeviceCredentialsDto {
  deviceId: string;
  chipId: string;
  /** El ChipId. El broker exige que el Client ID de la conexión sea exactamente este. */
  mqttClientId: string;
  /**
   * La ApiKey. Va en el usuario Y en la contraseña porque cada firmware la manda en un
   * campo distinto y el broker acepta los dos. Como es la clave, sólo llega al provisionar.
   */
  mqttUsername?: string | null;
  /**
   * El backend sólo expone la clave en el momento del provisioning. Después
   * devuelve `null` + fingerprint SHA-256 para que el operador pueda rotar.
   */
  mqttPasswordPlaintext?: string | null;
  mqttPasswordFingerprint?: string | null;
  mqttTopicPrefix: string;
  brokerHost: string;
  brokerPort: number;
  brokerTls: boolean;
  issuedAt: string;
  issuedBy?: string | null;
}

type LoadState = 'loading' | 'notimplemented' | 'notfound' | 'ready' | 'error';

export const DeviceCredentialsModal: React.FC<DeviceCredentialsModalProps> = ({
  device,
  onClose
}) => {
  const [state, setState] = useState<LoadState>('loading');
  const [creds, setCreds] = useState<DeviceCredentialsDto | null>(null);
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  const load = async () => {
    setState('loading');
    setError('');
    try {
      const res = await apiClient.get<DeviceCredentialsDto>(`/devices/${device.id}/credentials`);
      setCreds(res.data);
      setState('ready');
    } catch (e) {
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404) {
        // Dos sentidos: endpoint no implementado O dispositivo sin credenciales
        // Mostramos el mensaje más probable (no implementado) + alternativa.
        setState('notimplemented');
        return;
      }
      setError((e as Error).message || 'No se pudieron cargar las credenciales.');
      setState('error');
    }
  };

  useEffect(() => {
    load();
  }, [device.id]);

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      /* ignore */
    }
  };

  const rotatePassword = async () => {
    if (
      !window.confirm(
        'Al rotar la clave de acceso, el dispositivo requerirá las nuevas credenciales para reconectarse. ¿Deseas continuar?'
      )
    )
      return;
    setRotating(true);
    try {
      const res = await apiClient.post<DeviceCredentialsDto>(`/devices/${device.id}/credentials/rotate`);
      setCreds(res.data);
    } catch (e) {
      const err = e as { response?: { status?: number } };
      if (err.response?.status === 404) {
        alert('El endpoint de rotación aún no está disponible. Reemite las credenciales desde el flujo de aprovisionamiento.');
      } else {
        alert('No se pudo rotar la clave. Intenta más tarde.');
      }
    } finally {
      setRotating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="mt-16 w-full max-w-2xl rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-5 py-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--iot-accent-500)]" />
            <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">
              Credenciales de Conexión Segura
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)]"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="p-5">
          {/* Encabezado — identidad del dispositivo */}
          <div className="mb-4 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--iot-ink-secondary)]">Dispositivo</span>
              <span className="text-[var(--iot-ink-primary)]">{device.name}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--iot-ink-secondary)]">Identificador (Chip ID)</span>
              <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.chipId}</code>
            </div>
            {device.macAddress && (
              <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--iot-ink-secondary)]">Dirección Física (MAC)</span>
                <code className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">{device.macAddress}</code>
              </div>
            )}
          </div>

          {state === 'loading' && (
            <div className="animate-pulse space-y-3">
              <div className="h-6 w-1/3 rounded bg-[var(--iot-surface-2)]" />
              <div className="h-10 rounded bg-[var(--iot-surface-2)]" />
              <div className="h-10 rounded bg-[var(--iot-surface-2)]" />
            </div>
          )}

          {state === 'notimplemented' && (
            <div className="flex items-start gap-3 rounded-md border border-[color:var(--iot-warning)]/30 bg-[color:var(--iot-warning)]/10 p-3 text-xs">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--iot-warning)]" />
              <div className="flex flex-col gap-1 text-[var(--iot-ink-primary)]">
                <strong>No se encontraron credenciales</strong>
                <p className="text-[var(--iot-ink-secondary)]">
                  No se pudo obtener la credencial de conexión de este dispositivo. Verifica que el dispositivo
                  siga registrado en tu organización.
                </p>
                <p className="text-[var(--iot-ink-secondary)]">
                  Cada dispositivo se autentica de forma segura con sus propias credenciales de acceso.
                  Usa <strong>Rotar clave</strong> para emitir o renovar la credencial; el token secreto
                  se muestra una sola vez.
                </p>
              </div>
            </div>
          )}

          {state === 'error' && (
            <div className="flex items-start gap-2 rounded-md border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 p-3 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <div className="flex flex-col gap-2">
                <span>{error}</span>
                <Button variant="secondary" size="sm" icon={RefreshCw} onClick={load}>
                  Reintentar
                </Button>
              </div>
            </div>
          )}

          {state === 'ready' && creds && (
            <div className="space-y-3">
              <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[var(--iot-ink-secondary)]">Emitido</span>
                  <span className="text-[var(--iot-ink-primary)]">
                    {new Date(creds.issuedAt).toLocaleString()}
                  </span>
                </div>
                {creds.issuedBy && (
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--iot-ink-secondary)]">Operador</span>
                    <span className="iot-mono text-[11px] text-[var(--iot-ink-primary)]">
                      {creds.issuedBy}
                    </span>
                  </div>
                )}
              </div>

              <CredentialRow
                label="Servidor de enlace"
                value={creds.brokerHost}
                onCopy={() => copy(creds.brokerHost, 'host')}
                copied={copied === 'host'}
                monospace
              />
              <CredentialRow
                label="Puerto de enlace"
                value={String(creds.brokerPort)}
                onCopy={() => copy(String(creds.brokerPort), 'port')}
                copied={copied === 'port'}
                monospace
              />
              <CredentialRow
                label="Canal seguro cifrado (TLS)"
                value={creds.brokerTls ? 'Cifrado requerido' : 'Cifrado opcional'}
                suffix={<Badge tone={creds.brokerTls ? 'success' : 'neutral'}>{creds.brokerTls ? 'Activo' : 'Inactivo'}</Badge>}
              />
              <CredentialRow
                label="Canal de telemetría"
                value={creds.mqttTopicPrefix}
                onCopy={() => copy(creds.mqttTopicPrefix, 'topic')}
                copied={copied === 'topic'}
                monospace
              />
              <CredentialRow
                label="Identificador de dispositivo"
                value={creds.mqttClientId ?? creds.chipId}
                onCopy={() => copy(creds.mqttClientId ?? creds.chipId, 'clientid')}
                copied={copied === 'clientid'}
                monospace
              />

              {creds.mqttUsername ? (
                <CredentialRow
                  label="Identificador de acceso (Token / ApiKey)"
                  value={creds.mqttUsername}
                  onCopy={() => copy(creds.mqttUsername!, 'user')}
                  copied={copied === 'user'}
                  monospace
                  sensitive
                />
              ) : null}

              {creds.mqttPasswordPlaintext ? (
                <CredentialRow
                  label="Clave de acceso / Token secreto (visible sólo esta vez)"
                  value={creds.mqttPasswordPlaintext}
                  onCopy={() => copy(creds.mqttPasswordPlaintext!, 'pwd')}
                  copied={copied === 'pwd'}
                  monospace
                  sensitive
                />
              ) : (
                <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3 text-xs">
                  <div className="mb-1 flex items-center gap-2">
                    <Key className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />
                    <span className="text-[var(--iot-ink-secondary)]">Clave de acceso del dispositivo</span>
                  </div>
                  <p className="text-[var(--iot-ink-tertiary)]">
                    El token secreto se emite una sola vez por seguridad al registrar o rotar las credenciales.
                    Huella de verificación SHA-256:
                  </p>
                  <code className="iot-mono mt-1 block text-[11px] text-[var(--iot-ink-primary)]">
                    {creds.mqttPasswordFingerprint ?? '—'}
                  </code>
                </div>
              )}

              <div className="mt-4 flex items-start gap-2 border-t border-[var(--iot-surface-border)] pt-3 text-[11px] text-[var(--iot-ink-tertiary)]">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                <span>
                  El <strong>identificador de dispositivo</strong> y las credenciales deben configurarse en el
                  equipo para autorizar su enlace seguro con la plataforma.
                  <br />
                  Rotar la clave <strong>cierra la sesión activa del dispositivo</strong> e invalida la credencial
                  anterior: el equipo requerirá la nueva clave para reanudar la comunicación.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={onClose}>
                  Cerrar
                </Button>
                <Button variant="danger" icon={RefreshCw} loading={rotating} onClick={rotatePassword}>
                  Rotar clave
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ========================================================================== */
/* Fila de credencial con copiar al portapapeles                              */
/* ========================================================================== */
interface CredentialRowProps {
  label: string;
  value: string;
  onCopy?: () => void;
  copied?: boolean;
  monospace?: boolean;
  sensitive?: boolean;
  suffix?: React.ReactNode;
}

const CredentialRow: React.FC<CredentialRowProps> = ({
  label,
  value,
  onCopy,
  copied,
  monospace,
  sensitive,
  suffix
}) => {
  const [revealed, setRevealed] = React.useState(!sensitive);

  return (
    <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-3">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="text-[var(--iot-ink-secondary)]">{label}</span>
        {suffix}
      </div>
      <div className="flex items-center gap-2">
        <code
          className={`${monospace ? 'iot-mono' : ''} flex-1 truncate rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 py-1.5 text-[11px] text-[var(--iot-ink-primary)]`}
        >
          {sensitive && !revealed ? '•'.repeat(Math.min(32, value.length)) : value}
        </code>
        {sensitive && (
          <Button variant="ghost" size="sm" onClick={() => setRevealed((v) => !v)}>
            {revealed ? 'Ocultar' : 'Ver'}
          </Button>
        )}
        {onCopy && (
          <Button
            variant="ghost"
            size="sm"
            icon={copied ? Check : Copy}
            onClick={onCopy}
            title="Copiar"
          >
            {copied ? 'Copiado' : ''}
          </Button>
        )}
      </div>
    </div>
  );
};
