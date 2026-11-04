import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  RotateCcw,
  Lightbulb,
  Power
} from 'lucide-react';
import { cn } from '../shared/ui';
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
    className: 'border-blue-500/35 bg-blue-500/15 text-blue-400'
  },
  executing: {
    label: 'Ejecutando',
    className: 'border-blue-500/35 bg-blue-500/15 text-blue-400'
  },
  confirmed: {
    label: 'Confirmado',
    className: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-400'
  },
  error: {
    label: 'Error',
    className: 'border-red-500/35 bg-red-500/15 text-red-400'
  },
  timeout: {
    label: 'Tiempo de espera agotado',
    className: 'border-amber-500/35 bg-amber-500/15 text-amber-400'
  }
};

interface TactileSwitchControlProps {
  layout: SwitchDeviceLayout;
  onToggleChannel: (channelIndex: number, nextState: boolean) => Promise<void> | void;
  onTurnAll: (nextState: boolean) => Promise<void> | void;
  isToggling?: boolean;
  commandPhase?: SwitchCommandPhase;
  timers?: DeviceTimerItem[];
  onSaveTimers?: (nextTimers: DeviceTimerItem[]) => Promise<void>;
}

/**
 * Control táctil de conmutación.
 * Presenta el botón físico central de encendido táctil con icono SVG,
 * automapper para 1 canal vs 2+ canales (All ON / All OFF), y barra inferior de control.
 */
export const TactileSwitchControl: React.FC<TactileSwitchControlProps> = ({
  layout,
  onToggleChannel,
  onTurnAll,
  isToggling = false,
  commandPhase = 'idle',
  timers = [],
  onSaveTimers
}) => {
  const [activeMode, setActiveMode] = useState<SwitchAutomationMode | null>(null);
  const stageIsOff = layout.allOff;

  const counts = useMemo(
    () => ({
      schedule: timers.filter((t) => t.type === 'repeat' && t.enabled).length,
      countdown: timers.filter((t) => t.type === 'once' && t.enabled).length,
      loop: timers.filter((t) => t.type === 'duration' && t.enabled).length
    }),
    [timers]
  );

  return (
    <div
      className={cn(
        'tactile-switch-wrapper flex flex-col items-center justify-between w-full rounded-2xl px-6 py-8 select-none transition-all duration-400',
        stageIsOff
          ? 'tactile-stage-off border border-[#2c2f36]'
          : 'tactile-stage-on border border-[var(--iot-border)]'
      )}
    >
      {/* Central Buttons Area (Automapper: 1 canal vs 2 o más) */}
      <div className="flex flex-wrap items-center justify-center gap-8 my-6">
        {layout.channels.map((channel) => {
          const isOn = channel.state;

          return (
            <div key={channel.channelIndex} className="flex flex-col items-center gap-3">
              {layout.isMultiChannel && (
                <span
                  className={cn(
                    'text-xs font-semibold transition-colors duration-300',
                    stageIsOff ? 'text-[#b5bac2]' : 'text-[var(--iot-text-secondary)]'
                  )}
                >
                  {channel.name}
                </span>
              )}

              {/* Botón táctil squircle redondeado */}
              <button
                type="button"
                disabled={isToggling}
                onClick={() => onToggleChannel(channel.channelIndex, !isOn)}
                className={cn(
                  'tactile-switch-btn relative flex items-center justify-center transition-all duration-300 focus:outline-none',
                  isOn ? 'tactile-switch-btn-on scale-105' : 'tactile-switch-btn-off'
                )}
                style={{
                  width: layout.isMultiChannel ? '96px' : '128px',
                  height: layout.isMultiChannel ? '96px' : '128px',
                  borderRadius: layout.isMultiChannel ? '26px' : '30px'
                }}
              >
                {/* Icono SVG de encendido */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 16 16"
                  className={cn(
                    'transition-all duration-300',
                    layout.isMultiChannel ? 'w-10 h-10' : 'w-12 h-12'
                  )}
                  style={{
                    fill: isOn ? '#010a14' : '#888888'
                  }}
                >
                  <path d="M7.5 1v7h1V1z" />
                  <path d="M3.05 3.05a7 7 0 1 0 9.9 0l-.7.7a6 6 0 1 1-8.5 0z" />
                </svg>
              </button>

              {/* Etiqueta de estado */}
              <div className="status-label text-base font-bold text-center">
                <span
                  className={cn(
                    'transition-colors duration-300',
                    stageIsOff
                      ? 'text-white'
                      : isOn
                      ? 'text-[#010a14] dark:text-white'
                      : 'text-[var(--iot-ink-secondary)]'
                  )}
                >
                  {isOn ? 'Encendido' : 'Apagado'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {commandPhase !== 'idle' && (
        <div
          data-testid="switch-command-phase-badge"
          className={cn(
            'mb-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition-all',
            COMMAND_PHASE_META[commandPhase].className
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          <span>{COMMAND_PHASE_META[commandPhase].label}</span>
        </div>
      )}

      {/* Barra de botones de control */}
      <div
        className={cn(
          'control-buttons-bar flex flex-wrap items-center justify-center gap-4 sm:gap-8 pt-6 border-t w-full max-w-lg mt-4 transition-colors duration-300',
          stageIsOff ? 'border-[#2f333b]' : 'border-[var(--iot-border)]'
        )}
      >
        {/* Schedule */}
        <button
          type="button"
          onClick={() => setActiveMode('schedule')}
          className={cn(
            'flex flex-col items-center gap-1.5 text-xs transition-all hover:scale-105',
            stageIsOff
              ? 'text-[#cccccc] hover:text-white'
              : 'text-[#010a14] dark:text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
          )}
        >
          <div
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
              stageIsOff
                ? 'bg-[#2a2d34] text-[#cccccc]'
                : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
            )}
          >
            <Calendar className="h-5 w-5" />
            {counts.schedule > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--iot-primary)] px-1 text-[10px] font-bold text-white">
                {counts.schedule}
              </span>
            )}
          </div>
          <span className="font-medium">Horario</span>
        </button>

        {/* Timer */}
        <button
          type="button"
          onClick={() => setActiveMode('countdown')}
          className={cn(
            'flex flex-col items-center gap-1.5 text-xs transition-all hover:scale-105',
            stageIsOff
              ? 'text-[#cccccc] hover:text-white'
              : 'text-[#010a14] dark:text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
          )}
        >
          <div
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
              stageIsOff
                ? 'bg-[#2a2d34] text-[#cccccc]'
                : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
            )}
          >
            <Clock className="h-5 w-5" />
            {counts.countdown > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--iot-primary)] px-1 text-[10px] font-bold text-white">
                {counts.countdown}
              </span>
            )}
          </div>
          <span className="font-medium">Temporizador</span>
        </button>

        {/* Cyclic Timer */}
        <button
          type="button"
          onClick={() => setActiveMode('loop')}
          className={cn(
            'flex flex-col items-center gap-1.5 text-xs transition-all hover:scale-105',
            stageIsOff
              ? 'text-[#cccccc] hover:text-white'
              : 'text-[#010a14] dark:text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
          )}
        >
          <div
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
              stageIsOff
                ? 'bg-[#2a2d34] text-[#cccccc]'
                : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]'
            )}
          >
            <RotateCcw className="h-5 w-5" />
            {counts.loop > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--iot-primary)] px-1 text-[10px] font-bold text-white">
                {counts.loop}
              </span>
            )}
          </div>
          <span className="font-medium">Cíclico</span>
        </button>

        {/* Multi-channel Controls: All ON and All OFF */}
        {layout.isMultiChannel && (
          <>
            <div
              className={cn(
                'h-8 w-px hidden sm:block',
                stageIsOff ? 'bg-[#2f333b]' : 'bg-[var(--iot-border)]'
              )}
            />
            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(true)}
              className={cn(
                'flex flex-col items-center gap-1.5 text-xs transition-all hover:scale-105',
                stageIsOff ? 'text-[#cce0ff] hover:text-white' : 'text-[var(--iot-primary)] hover:opacity-85'
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                  stageIsOff
                    ? 'bg-[#2a2d34] text-[#cce0ff]'
                    : 'bg-[#cce0ff]/60 text-[#010a14]'
                )}
              >
                <Lightbulb className="h-5 w-5" />
              </div>
              <span className="font-semibold">All ON</span>
            </button>

            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(false)}
              className={cn(
                'flex flex-col items-center gap-1.5 text-xs transition-all hover:scale-105',
                stageIsOff
                  ? 'text-[#cccccc] hover:text-white'
                  : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-text-primary)]'
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                  stageIsOff
                    ? 'bg-[#2a2d34] text-[#cccccc]'
                    : 'bg-[var(--iot-surface-secondary)] text-[var(--iot-ink-secondary)]'
                )}
              >
                <Power className="h-5 w-5" />
              </div>
              <span className="font-semibold">All OFF</span>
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

      {/* Estilos del escenario y botón táctil de conmutación (fiel a References/index.html) */}
      <style>{`
        .tactile-stage-off {
          background-color: #1a1a1a;
          color: #ffffff;
        }
        .tactile-stage-on {
          background-color: #ffffff;
          color: #2f3640;
        }
        :is(.dark, [data-theme="dark"]) .tactile-stage-on {
          background-color: #151c28;
          color: #f3f6fb;
        }
        .tactile-switch-btn-on {
          background-color: #cce0ff;
          box-shadow: 0 6px 20px rgba(73, 143, 255, 0.28);
        }
        .tactile-switch-btn-off {
          background-color: #333333;
          box-shadow: 0 4px 15px rgba(0, 0, 0, 0.25);
        }
        .tactile-switch-btn:hover {
          transform: translateY(-2px);
        }
        .tactile-switch-btn:active {
          transform: scale(0.95);
        }
      `}</style>
    </div>
  );
};
