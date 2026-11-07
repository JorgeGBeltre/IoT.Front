import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  Lightbulb,
  Power,
  Repeat,
  Timer,
  X
} from 'lucide-react';
import { Button, Switch, TextInput, cn } from '../shared/ui';
import { SwitchDeviceLayout } from '../shared/mappers/switchChannelMapper';
import { DeviceTimerItem } from '../services/api';
import { SwitchAutomationModal, SwitchAutomationMode } from './SwitchAutomationModal';

export type SwitchCommandPhase =
  | 'idle'
  | 'sending'
  | 'executing'
  | 'confirmed'
  | 'error'
  | 'timeout';

const COMMAND_PHASE_META: Record<
  Exclude<SwitchCommandPhase, 'idle'>,
  { label: string; className: string }
> = {
  sending: {
    label: 'Enviando comando',
    className: 'border-blue-500/35 bg-blue-500/15 text-blue-500 dark:text-blue-400'
  },
  executing: {
    label: 'Ejecutando',
    className: 'border-blue-500/35 bg-blue-500/15 text-blue-500 dark:text-blue-400'
  },
  confirmed: {
    label: 'Confirmado',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
  },
  error: {
    label: 'Error',
    className: 'border-red-500/35 bg-red-500/15 text-red-500 dark:text-red-400'
  },
  timeout: {
    label: 'Tiempo de espera agotado',
    className: 'border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-400'
  }
};

export interface PulseSettingValue {
  enabled: boolean;
  widthMs: number;
}

interface TactileSwitchControlProps {
  layout: SwitchDeviceLayout;
  onToggleChannel: (channelIndex: number, nextState: boolean) => Promise<void> | void;
  onTurnAll: (nextState: boolean) => Promise<void> | void;
  isToggling?: boolean;
  commandPhase?: SwitchCommandPhase;
  timers?: DeviceTimerItem[];
  onSaveTimers?: (nextTimers: DeviceTimerItem[]) => Promise<void>;
  pulseConfig?: PulseSettingValue;
  onSavePulse?: (nextPulse: PulseSettingValue) => Promise<void>;
}

const AutoPulseGlyph: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="M20.2 10A8.5 8.5 0 0 0 5.6 6.4" />
    <path d="M5.2 3.8v3h3" />
    <path d="M3.8 14a8.5 8.5 0 0 0 14.6 3.6" />
    <path d="M18.8 20.2v-3h-3" />
    <path d="M9.6 15.2L12 8.8l2.4 6.4" />
    <path d="M10.4 13.3h3.2" />
  </svg>
);

export const TactileSwitchControl: React.FC<TactileSwitchControlProps> = ({
  layout,
  onToggleChannel,
  onTurnAll,
  isToggling = false,
  commandPhase = 'idle',
  timers = [],
  onSaveTimers,
  pulseConfig,
  onSavePulse
}) => {
  const [activeMode, setActiveMode] = useState<SwitchAutomationMode | null>(null);
  const [showAutoModal, setShowAutoModal] = useState(false);
  const [pulseEnabledDraft, setPulseEnabledDraft] = useState<boolean>(pulseConfig?.enabled ?? false);
  const [pulseSecondsDraft, setPulseSecondsDraft] = useState<string>(
    ((pulseConfig?.widthMs ?? 1000) / 1000).toFixed(1)
  );
  const [savingPulse, setSavingPulse] = useState(false);

  const stageIsOff = layout.allOff;

  const counts = useMemo(
    () => ({
      auto: pulseConfig?.enabled ? 1 : 0,
      schedule: timers.filter((t) => t.type === 'repeat' && t.enabled).length,
      countdown: timers.filter((t) => t.type === 'once' && t.enabled).length,
      loop: timers.filter((t) => t.type === 'duration' && t.enabled).length
    }),
    [timers, pulseConfig?.enabled]
  );

  const openAutoModal = () => {
    setPulseEnabledDraft(pulseConfig?.enabled ?? false);
    setPulseSecondsDraft(((pulseConfig?.widthMs ?? 1000) / 1000).toFixed(1));
    setShowAutoModal(true);
  };

  const handleConfirmPulse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePulse) {
      setShowAutoModal(false);
      return;
    }
    const parsedSec = Number(pulseSecondsDraft);
    const clampedMs = Number.isFinite(parsedSec)
      ? Math.min(3600000, Math.max(500, Math.round(parsedSec * 1000)))
      : 1000;
    setSavingPulse(true);
    try {
      await onSavePulse({ enabled: pulseEnabledDraft, widthMs: clampedMs });
      setShowAutoModal(false);
    } finally {
      setSavingPulse(false);
    }
  };

  const outerSize = layout.isMultiChannel ? 124 : 172;
  const outerRadius = layout.isMultiChannel ? 32 : 44;
  const innerSize = layout.isMultiChannel ? 100 : 138;
  const innerRadius = layout.isMultiChannel ? 26 : 35;

  return (
    <div
      className={cn(
        'tactile-switch-wrapper flex min-h-[380px] flex-col items-center justify-between w-full rounded-2xl px-6 py-8 select-none transition-colors duration-300',
        stageIsOff
          ? 'tactile-stage-off border border-[#424242]'
          : 'tactile-stage-on border border-[var(--iot-border)]'
      )}
    >
      {/* Área central del conmutador físico de doble capa */}
      <div className="my-auto flex flex-wrap items-center justify-center gap-8 py-6">
        {layout.channels.map((channel) => {
          const isOn = channel.state;

          return (
            <div key={channel.channelIndex} className="flex flex-col items-center gap-3">
              {layout.isMultiChannel && (
                <span
                  className={cn(
                    'text-xs font-medium transition-colors duration-300',
                    stageIsOff ? 'text-[#BDBDBD]' : 'text-[#6E747C] dark:text-[#9CA3AF]'
                  )}
                >
                  {channel.name}
                </span>
              )}

              <button
                type="button"
                disabled={isToggling}
                aria-label={`${channel.name}: ${isOn ? 'Apagar' : 'Encender'}`}
                onClick={() => onToggleChannel(channel.channelIndex, !isOn)}
                className={cn(
                  'tactile-rocker-bezel relative flex items-center justify-center transition-all duration-250 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#64AEFF]',
                  isOn ? 'tactile-rocker-bezel-on' : 'tactile-rocker-bezel-off'
                )}
                style={{
                  width: `${outerSize}px`,
                  height: `${outerSize}px`,
                  borderRadius: `${outerRadius}px`
                }}
              >
                <span
                  className={cn(
                    'tactile-rocker-keycap flex items-center justify-center transition-all duration-250',
                    isOn ? 'tactile-rocker-keycap-on' : 'tactile-rocker-keycap-off'
                  )}
                  style={{
                    width: `${innerSize}px`,
                    height: `${innerSize}px`,
                    borderRadius: `${innerRadius}px`
                  }}
                >
                  <Power
                    strokeWidth={1.65}
                    className={cn(
                      'transition-colors duration-250',
                      layout.isMultiChannel ? 'h-9 w-9' : 'h-12 w-12'
                    )}
                    style={{
                      color: isOn ? '#64AEFF' : '#C2C2C2'
                    }}
                  />
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {commandPhase !== 'idle' && (
        <div
          data-testid="switch-command-phase-badge"
          className={cn(
            'mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-all',
            COMMAND_PHASE_META[commandPhase].className
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          <span>{COMMAND_PHASE_META[commandPhase].label}</span>
        </div>
      )}

      {/* Dock inferior plano (Auto, Programación, Temporizador, Ciclo + All ON/OFF en multicanal) */}
      <div className="mt-4 flex w-full max-w-lg flex-wrap items-center justify-around gap-4 pt-3">
        {/* Auto / Pulso */}
        <button
          type="button"
          onClick={openAutoModal}
          className={cn(
            'group flex flex-col items-center gap-1.5 text-xs transition-colors',
            stageIsOff
              ? 'text-[#A6A6A6] hover:text-white'
              : 'text-[#8C9198] dark:text-[#9CA3AF] hover:text-[#3598FF]'
          )}
        >
          <span className="relative flex h-8 w-8 items-center justify-center">
            <AutoPulseGlyph className="h-6 w-6" />
            {counts.auto > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1524B] px-1 text-[10px] font-bold text-white shadow-xs">
                {counts.auto}
              </span>
            )}
          </span>
          <span className="text-[11px] font-normal tracking-tight">Auto</span>
        </button>

        {/* Programación */}
        <button
          type="button"
          onClick={() => setActiveMode('schedule')}
          className={cn(
            'group flex flex-col items-center gap-1.5 text-xs transition-colors',
            stageIsOff
              ? 'text-[#A6A6A6] hover:text-white'
              : 'text-[#8C9198] dark:text-[#9CA3AF] hover:text-[#3598FF]'
          )}
        >
          <span className="relative flex h-8 w-8 items-center justify-center">
            <AlarmClock className="h-6 w-6" strokeWidth={1.6} />
            {counts.schedule > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1524B] px-1 text-[10px] font-bold text-white shadow-xs">
                {counts.schedule}
              </span>
            )}
          </span>
          <span className="text-[11px] font-normal tracking-tight">Programación</span>
        </button>

        {/* Temporizador */}
        <button
          type="button"
          onClick={() => setActiveMode('countdown')}
          className={cn(
            'group flex flex-col items-center gap-1.5 text-xs transition-colors',
            stageIsOff
              ? 'text-[#A6A6A6] hover:text-white'
              : 'text-[#8C9198] dark:text-[#9CA3AF] hover:text-[#3598FF]'
          )}
        >
          <span className="relative flex h-8 w-8 items-center justify-center">
            <Timer className="h-6 w-6" strokeWidth={1.6} />
            {counts.countdown > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1524B] px-1 text-[10px] font-bold text-white shadow-xs">
                {counts.countdown}
              </span>
            )}
          </span>
          <span className="text-[11px] font-normal tracking-tight">Temporizador</span>
        </button>

        {/* Ciclo */}
        <button
          type="button"
          onClick={() => setActiveMode('loop')}
          className={cn(
            'group flex flex-col items-center gap-1.5 text-xs transition-colors',
            stageIsOff
              ? 'text-[#A6A6A6] hover:text-white'
              : 'text-[#8C9198] dark:text-[#9CA3AF] hover:text-[#3598FF]'
          )}
        >
          <span className="relative flex h-8 w-8 items-center justify-center">
            <Repeat className="h-6 w-6" strokeWidth={1.6} />
            {counts.loop > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F1524B] px-1 text-[10px] font-bold text-white shadow-xs">
                {counts.loop}
              </span>
            )}
          </span>
          <span className="text-[11px] font-normal tracking-tight">Ciclo</span>
        </button>

        {/* Acciones multicanal: All ON / All OFF */}
        {layout.isMultiChannel && (
          <>
            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(true)}
              className={cn(
                'flex flex-col items-center gap-1.5 text-xs transition-colors',
                stageIsOff ? 'text-[#64AEFF] hover:text-white' : 'text-[#3598FF] hover:opacity-80'
              )}
            >
              <span className="flex h-8 w-8 items-center justify-center">
                <Lightbulb className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <span className="text-[11px] font-medium">All ON</span>
            </button>

            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(false)}
              className={cn(
                'flex flex-col items-center gap-1.5 text-xs transition-colors',
                stageIsOff
                  ? 'text-[#A6A6A6] hover:text-white'
                  : 'text-[#8C9198] dark:text-[#9CA3AF] hover:text-[var(--iot-text-primary)]'
              )}
            >
              <span className="flex h-8 w-8 items-center justify-center">
                <Power className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <span className="text-[11px] font-medium">All OFF</span>
            </button>
          </>
        )}
      </div>

      {activeMode && onSaveTimers && (
        <SwitchAutomationModal
          mode={activeMode}
          timers={timers}
          channels={layout.channels}
          onSave={onSaveTimers}
          onClose={() => setActiveMode(null)}
        />
      )}

      {showAutoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmPulse}
            className="w-full max-w-sm rounded-2xl border border-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)] p-5 shadow-2xl text-left"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <h3 className="text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Auto-apagado (Modo Pulso)
              </h3>
              <button
                type="button"
                onClick={() => setShowAutoModal(false)}
                className="rounded-lg p-1 text-[var(--iot-ink-tertiary)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    Activar modo pulso automático
                  </span>
                  <span className="text-[11px] text-[var(--iot-ink-tertiary)]">
                    Apaga el canal automáticamente tras el tiempo indicado
                  </span>
                </div>
                <Switch
                  checked={pulseEnabledDraft}
                  onChange={() => setPulseEnabledDraft((v) => !v)}
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--iot-ink-secondary)]">
                  Duración del pulso (segundos)
                </label>
                <TextInput
                  type="number"
                  step={0.5}
                  min={0.5}
                  max={3600}
                  value={pulseSecondsDraft}
                  onChange={(e) => setPulseSecondsDraft(e.target.value)}
                  disabled={!pulseEnabledDraft}
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowAutoModal(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingPulse}>
                Guardar
              </Button>
            </div>
          </form>
        </div>
      )}

      <style>{`
        .tactile-stage-off {
          background-color: #363636;
          color: #ffffff;
        }
        .tactile-stage-on {
          background-color: #ffffff;
          color: #22252a;
        }
        :is(.dark, [data-theme="dark"]) .tactile-stage-on {
          background-color: #161e2c;
          color: #f3f6fb;
        }
        .tactile-rocker-bezel-on {
          background: linear-gradient(180deg, #6cb5ff 0%, #5da8ff 100%);
          box-shadow: 0 12px 28px rgba(100, 174, 255, 0.34);
        }
        .tactile-rocker-bezel-off {
          background-color: #474747;
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.24);
        }
        .tactile-rocker-keycap-on {
          background-color: #ffffff;
          box-shadow: 0 4px 12px rgba(28, 102, 188, 0.22);
        }
        .tactile-rocker-keycap-off {
          background-color: #eaeaea;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.22);
        }
        .tactile-rocker-bezel:hover {
          transform: translateY(-1px);
        }
        .tactile-rocker-bezel:active {
          transform: scale(0.97);
        }
        .tactile-rocker-bezel:active .tactile-rocker-keycap {
          transform: scale(0.98);
        }
      `}</style>
    </div>
  );
};
