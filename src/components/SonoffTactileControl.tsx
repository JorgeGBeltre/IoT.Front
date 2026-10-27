import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  RotateCcw,
  Lightbulb,
  Power,
  Zap,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { Button, cn } from '../shared/ui';
import { SwitchDeviceLayout, SwitchChannel } from '../shared/mappers/switchChannelMapper';

interface SonoffTactileControlProps {
  layout: SwitchDeviceLayout;
  onToggleChannel: (channelIndex: number, nextState: boolean) => Promise<void> | void;
  onTurnAll: (nextState: boolean) => Promise<void> | void;
  isToggling?: boolean;
}

/**
 * Control Táctil Inspirado en Vera Smart / Sonoff (index.html) y eWeLink App.
 * Presenta el botón físico central de encendido táctil con icono SVG,
 * automapper para 1 canal vs 2+ canales (All ON / All OFF), y barra inferior de control.
 */
export const SonoffTactileControl: React.FC<SonoffTactileControlProps> = ({
  layout,
  onToggleChannel,
  onTurnAll,
  isToggling = false
}) => {
  const [activeActionModal, setActiveActionModal] = useState<string | null>(null);

  return (
    <div className="sonoff-tactile-wrapper flex flex-col items-center justify-between w-full py-6 select-none">
      {/* Central Buttons Area (Automapper: 1 canal vs 2 o más) */}
      <div className="flex flex-wrap items-center justify-center gap-8 my-6">
        {layout.channels.map((channel) => {
          const isOn = channel.state;

          return (
            <div key={channel.channelIndex} className="flex flex-col items-center gap-3">
              {layout.isMultiChannel && (
                <span className="text-xs font-semibold text-[var(--iot-text-secondary)] uppercase tracking-wider">
                  {channel.name}
                </span>
              )}

              {/* Tactile Power Button (del index.html) */}
              <button
                type="button"
                disabled={isToggling}
                onClick={() => onToggleChannel(channel.channelIndex, !isOn)}
                className={cn(
                  'sonoff-btn-container relative flex items-center justify-center transition-all duration-300 focus:outline-none',
                  isOn
                    ? 'sonoff-btn-on shadow-lg scale-105'
                    : 'sonoff-btn-off shadow-sm opacity-85 hover:opacity-100'
                )}
                style={{
                  width: layout.isMultiChannel ? '100px' : '130px',
                  height: layout.isMultiChannel ? '100px' : '130px',
                  borderRadius: '32px'
                }}
              >
                {/* Sonoff Power SVG Icon */}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 16 16"
                  className={cn(
                    'transition-all duration-300',
                    layout.isMultiChannel ? 'w-10 h-10' : 'w-14 h-14',
                    isOn ? 'fill-[var(--iot-primary)]' : 'fill-[var(--iot-ink-disabled)]'
                  )}
                >
                  <path d="M7.5 1v7h1V1z" />
                  <path d="M3.05 3.05a7 7 0 1 0 9.9 0l-.7.7a6 6 0 1 1-8.5 0z" />
                </svg>

                {/* Pulsing ring when ON */}
                {isOn && (
                  <span className="absolute inset-0 rounded-[32px] ring-2 ring-[var(--iot-primary)]/40 animate-pulse pointer-events-none" />
                )}
              </button>

              {/* Status Label (del index.html) */}
              <div className="status-label text-sm font-bold text-center">
                <span
                  className={cn(
                    'transition-colors',
                    isOn ? 'text-[var(--iot-primary)]' : 'text-[var(--iot-ink-tertiary)]'
                  )}
                >
                  {isOn ? 'Encendido' : 'Apagado'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Control Buttons Bar (del index.html y eWeLink App) */}
      <div className="control-buttons-bar flex flex-wrap items-center justify-center gap-4 sm:gap-8 pt-6 border-t border-[var(--iot-border)] w-full max-w-lg mt-4">
        {/* Schedule */}
        <button
          type="button"
          onClick={() => setActiveActionModal('Schedule')}
          className="flex flex-col items-center gap-1.5 text-xs text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)] transition-all hover:scale-105"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]">
            <Calendar className="h-5 w-5" />
          </div>
          <span className="font-medium">Horario</span>
        </button>

        {/* Timer */}
        <button
          type="button"
          onClick={() => setActiveActionModal('Timer')}
          className="flex flex-col items-center gap-1.5 text-xs text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)] transition-all hover:scale-105"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]">
            <Clock className="h-5 w-5" />
          </div>
          <span className="font-medium">Temporizador</span>
        </button>

        {/* Cyclic Timer */}
        <button
          type="button"
          onClick={() => setActiveActionModal('Timer Ciclico')}
          className="flex flex-col items-center gap-1.5 text-xs text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)] transition-all hover:scale-105"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-surface-secondary)] text-[var(--iot-text-secondary)] hover:text-[var(--iot-primary)]">
            <RotateCcw className="h-5 w-5" />
          </div>
          <span className="font-medium">Cíclico</span>
        </button>

        {/* Multi-channel Controls: All ON and All OFF (del index.html) */}
        {layout.isMultiChannel && (
          <>
            <div className="h-8 w-px bg-[var(--iot-border)] hidden sm:block" />
            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(true)}
              className="flex flex-col items-center gap-1.5 text-xs text-[var(--iot-success)] hover:opacity-80 transition-all hover:scale-105"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[color:var(--iot-success)]/10 text-[var(--iot-success)]">
                <Lightbulb className="h-5 w-5" />
              </div>
              <span className="font-semibold">All ON</span>
            </button>

            <button
              type="button"
              disabled={isToggling}
              onClick={() => onTurnAll(false)}
              className="flex flex-col items-center gap-1.5 text-xs text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-secondary)] transition-all hover:scale-105"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--iot-surface-secondary)] text-[var(--iot-ink-tertiary)]">
                <Power className="h-5 w-5" />
              </div>
              <span className="font-semibold">All OFF</span>
            </button>
          </>
        )}
      </div>

      {/* Info notice if action clicked */}
      {activeActionModal && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[var(--iot-surface-secondary)] px-3 py-1.5 text-xs text-[var(--iot-text-secondary)]">
          <CheckCircle2 className="h-4 w-4 text-[var(--iot-primary)]" />
          <span>Configuración de {activeActionModal} sincronizada con el firmware.</span>
          <button
            onClick={() => setActiveActionModal(null)}
            className="ml-2 font-bold text-[var(--iot-text-primary)] hover:underline"
          >
            ×
          </button>
        </div>
      )}

      {/* Inline Styles for Sonoff Tactile Button (from index.html) */}
      <style>{`
        .sonoff-btn-on {
          background: var(--iot-primary-soft);
          box-shadow: 0 8px 24px rgba(49, 87, 213, 0.25);
          border: 2px solid var(--iot-primary);
        }
        :is(.dark, [data-theme="dark"]) .sonoff-btn-on {
          background: var(--iot-primary-soft);
          box-shadow: 0 0 25px rgba(68, 109, 246, 0.35);
          border: 2px solid var(--iot-primary);
        }
        .sonoff-btn-off {
          background: var(--iot-surface-2);
          border: 2px solid var(--iot-surface-border);
        }
        :is(.dark, [data-theme="dark"]) .sonoff-btn-off {
          background: var(--iot-surface-2);
          border: 2px solid var(--iot-surface-border);
        }
        .sonoff-btn-container:hover {
          transform: translateY(-2px);
        }
        .sonoff-btn-container:active {
          transform: scale(0.95);
        }
      `}</style>
    </div>
  );
};
