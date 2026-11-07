import React, { useEffect, useState } from 'react';
import { Device } from '../types';
import {
  mapSwitchChannels,
  SwitchDeviceLayout,
  SwitchChannel
} from '../shared/mappers/switchChannelMapper';
import {
  Power,
  RotateCw,
  MoreVertical,
  Zap,
  Droplets,
  Lightbulb,
  Radio,
  Sliders,
  CheckCircle2
} from 'lucide-react';
import { Badge, Button, Switch, cn } from '../shared/ui';
import { apiClient } from '../shared/api/client';
import { api, DeviceTimerItem } from '../services/api';
import { TactileSwitchControl, PulseSettingValue } from './TactileSwitchControl';
import { DisplayAsIconBadge } from './DisplayAsModal';

interface SwitchControlCardProps {
  device: Device;
  isSelected?: boolean;
  onSelect?: (deviceId: string) => void;
  onStateChange?: (deviceId: string, channelIndex: number, nextState: boolean) => void;
}

/**
 * SwitchControlCard — Tarjeta de conmutador/relé.
 *
 * - Vista NO seleccionada (Collapsed/Grid):
 *   Presenta icono del equipo, nombre, resumen de estado ("• ON", "• OFF" o "1 On 1 Off"),
 *   y un SWITCH TOGGLE en el lateral derecho para conmutación inmediata con 1 clic.
 *
 * - Vista SELECCIONADA (Expanded / Tactile):
 *   Abre el control táctil con botones grandes redondeados con icono SVG de encendido,
 *   soporte para 1 vs 2+ canales con "All ON / All OFF" y accesos a Horario/Timer.
 */
export const SwitchControlCard: React.FC<SwitchControlCardProps> = ({
  device,
  isSelected = false,
  onSelect,
  onStateChange
}) => {
  const [localOverrides, setLocalOverrides] = useState<Record<string, boolean>>({});
  const [isToggling, setIsToggling] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [modalTimers, setModalTimers] = useState<DeviceTimerItem[]>([]);

  useEffect(() => {
    setLocalOverrides({});
  }, [device.latestMetrics]);

  useEffect(() => {
    if (!showDetailModal) return;
    let active = true;
    api
      .getDeviceTimers(device.id)
      .then((res) => {
        if (active) setModalTimers(res.timers);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [showDetailModal, device.id]);

  const pulseFromSettings: PulseSettingValue = {
    enabled:
      device.deviceSettings?.pulse === 'on' ||
      device.deviceSettings?.pulse === 'true' ||
      device.latestMetrics?.pulse === true,
    widthMs: Number(device.deviceSettings?.pulseWidth ?? 1000) || 1000
  };

  const handleSavePulse = async (next: PulseSettingValue) => {
    const wire = next.enabled ? `pulse:on,${next.widthMs}` : 'pulse:off';
    await api.sendCommand(device.id, wire);
  };

  // Run automapper to detect 1, 2 or more channels
  const layout = mapSwitchChannels(device, localOverrides);

  // Toggle single channel
  const handleToggleChannel = async (channelIndex: number, nextState: boolean) => {
    setIsToggling(true);
    const key = `${device.id}_ch${channelIndex}`;
    const clientRequestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${device.id}-${Date.now()}-${channelIndex}`;
    setLocalOverrides((prev) => ({ ...prev, [key]: nextState }));

    try {
      await apiClient.post(
        `/devices/${device.id}/commands`,
        {
          commandName: 'SET_POWER',
          arguments: { channel: channelIndex, state: nextState ? 'ON' : 'OFF' },
          payloadJson: JSON.stringify({ channel: channelIndex, state: nextState ? 'ON' : 'OFF' }),
          clientRequestId,
          allowOfflineQueueing: false
        },
        { headers: { 'Idempotency-Key': clientRequestId } }
      );
      onStateChange?.(device.id, channelIndex, nextState);
      setFeedbackMsg(`Enviado • Canal ${channelIndex}: ${nextState ? 'ON' : 'OFF'}`);
      setTimeout(() => setFeedbackMsg(null), 2500);
    } catch {
      // rollback
      setLocalOverrides((prev) => ({ ...prev, [key]: !nextState }));
    } finally {
      setIsToggling(false);
    }
  };

  // Turn All ON / All OFF for multi-channel devices
  const handleTurnAll = async (nextState: boolean) => {
    setIsToggling(true);
    const prevOverrides = { ...localOverrides };
    const newOverrides: Record<string, boolean> = {};
    layout.channels.forEach((c) => {
      newOverrides[`${device.id}_ch${c.channelIndex}`] = nextState;
    });
    const clientRequestId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${device.id}-${Date.now()}-all`;
    setLocalOverrides((prev) => ({ ...prev, ...newOverrides }));

    try {
      await apiClient.post(
        `/devices/${device.id}/commands`,
        {
          commandName: 'SET_POWER_ALL',
          arguments: { state: nextState ? 'ON' : 'OFF' },
          payloadJson: JSON.stringify({ state: nextState ? 'ON' : 'OFF' }),
          clientRequestId,
          allowOfflineQueueing: false
        },
        { headers: { 'Idempotency-Key': clientRequestId } }
      );
      setFeedbackMsg(nextState ? 'Enviado • Encender todos' : 'Enviado • Apagar todos');
      setTimeout(() => setFeedbackMsg(null), 2500);
    } catch {
      setLocalOverrides(prevOverrides);
    } finally {
      setIsToggling(false);
    }
  };

  // Master toggle for the collapsed switch on right side
  const handleMasterToggle = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (layout.isMultiChannel) {
      // Toggle all: if some/all are on, turn all off; otherwise turn all on
      handleTurnAll(!layout.allOn);
    } else {
      const ch1 = layout.channels[0];
      handleToggleChannel(1, !ch1?.state);
    }
  };

  const isPowerActive = layout.channels.some((c) => c.state);

  return (
    <>
      <div
        onClick={() => {
          onSelect?.(device.id);
          setShowDetailModal(true);
        }}
        className={cn(
          'group relative flex flex-col justify-between rounded-2xl border p-4 cursor-pointer transition-all duration-200 select-none',
          isSelected
            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary-soft)]/50 ring-2 ring-[var(--iot-primary)]/20'
            : isPowerActive
            ? 'border-[var(--iot-border)] bg-[var(--iot-surface)] hover:border-[var(--iot-primary)]/60'
            : 'border-[var(--iot-border)] bg-[var(--iot-surface)]/70 hover:bg-[var(--iot-surface)] hover:border-[var(--iot-border-hover)]'
        )}
      >
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Device Icon Container */}
            {device.displayAs && device.displayAs !== 'switch' ? (
              <DisplayAsIconBadge displayAs={device.displayAs} size="lg" />
            ) : (
              <div
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-xl transition-all',
                  isPowerActive
                    ? 'bg-[#64AEFF] text-white shadow-xs'
                    : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-ink-tertiary)]'
                )}
              >
                <Power className="h-5 w-5" />
              </div>
            )}

            <div>
              <h3 className="text-sm font-semibold text-[var(--iot-text-primary)] leading-tight group-hover:text-[var(--iot-primary)] transition-colors">
                {device.name}
              </h3>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--iot-text-secondary)]">
                <span className="iot-mono">{device.chipId.slice(0, 10)}</span>
                {(device.room || device.groupName) && (
                  <>
                    <span className="h-3 w-px bg-[var(--iot-surface-border)]" />
                    <span>{device.room || device.groupName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Sync / More dots button */}
          <div className="flex items-center gap-1">
            {layout.isMultiChannel && (
              <span className="iot-tabnum rounded-md bg-[var(--iot-surface-secondary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--iot-primary)]">
                {layout.channelCount} CH
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowDetailModal(true);
              }}
              className="p-1 rounded-md text-[var(--iot-text-tertiary)] hover:text-[var(--iot-text-primary)] hover:bg-[var(--iot-surface-secondary)] transition-colors"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Card Footer: Status Text on Left & Interactive Switch Toggle on Right */}
        <div className="mt-4 pt-3 border-t border-[var(--iot-border)]/60 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                isPowerActive ? 'bg-[var(--iot-success)]' : 'bg-[var(--iot-ink-tertiary)]'
              )}
            />
            <span
              className={cn(
                'font-semibold text-xs',
                isPowerActive ? 'text-[var(--iot-success)]' : 'text-[var(--iot-ink-tertiary)]'
              )}
            >
              {layout.summaryLabel}
            </span>
          </div>

          {/* Unselected Direct Switch Toggle */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5"
          >
            {layout.isMultiChannel ? (
              // Multi-gang mini buttons or master toggle
              <div className="flex items-center gap-1">
                {layout.channels.map((ch) => (
                  <button
                    key={ch.channelIndex}
                    type="button"
                    disabled={isToggling}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleChannel(ch.channelIndex, !ch.state);
                    }}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold transition-all',
                      ch.state
                        ? 'bg-[var(--iot-primary)] text-white'
                        : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-secondary)]'
                    )}
                    title={`${ch.name}: ${ch.state ? 'ON' : 'OFF'}`}
                  >
                    {ch.channelIndex}
                  </button>
                ))}
              </div>
            ) : (
              // Single-gang switch toggle
              <Switch
                checked={layout.channels[0]?.state ?? false}
                onChange={() => handleMasterToggle()}
                disabled={isToggling}
              />
            )}
          </div>
        </div>

        {feedbackMsg && (
          <div className="absolute -bottom-2 left-4 right-4 rounded-md bg-[var(--iot-success)] text-white text-[10px] font-semibold py-0.5 px-2 text-center shadow-md animate-fade-in">
            {feedbackMsg}
          </div>
        )}
      </div>

      {/* Selected Detailed View Modal (Tactile control) */}
      {showDetailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--iot-border)] bg-[var(--iot-surface)] p-6 shadow-2xl animate-scale-up">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[var(--iot-border)]">
              <div>
                <h3 className="text-base font-bold text-[var(--iot-text-primary)]">
                  {device.name}
                </h3>
                <span className="iot-mono flex items-center gap-1.5 text-xs text-[var(--iot-text-secondary)]">
                  <span>{device.model}</span>
                  <span className="h-3 w-px bg-[var(--iot-border)]" />
                  <span>{device.chipId}</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Badge tone={isPowerActive ? 'success' : 'neutral'}>
                  {layout.summaryLabel}
                </Badge>
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  className="rounded-lg p-1.5 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-secondary)] hover:text-[var(--iot-ink-secondary)]"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Tactile Large Button Controller */}
            <TactileSwitchControl
              layout={layout}
              onToggleChannel={handleToggleChannel}
              onTurnAll={handleTurnAll}
              isToggling={isToggling}
              timers={modalTimers}
              onSaveTimers={async (next) => {
                const saved = await api.updateDeviceTimers(device.id, next);
                setModalTimers(saved.timers);
              }}
              pulseConfig={pulseFromSettings}
              onSavePulse={handleSavePulse}
            />

            {/* Modal Footer */}
            <div className="flex items-center justify-between pt-4 border-t border-[var(--iot-border)] text-xs text-[var(--iot-text-secondary)]">
              <span className="flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-[var(--iot-success)]" />
                <span>Conexión en tiempo real</span>
              </span>
              <Button variant="secondary" size="sm" onClick={() => setShowDetailModal(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
