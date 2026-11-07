import React from 'react';
import {
  AirVent,
  Blinds,
  Check,
  CookingPot,
  Fan,
  Flame,
  Lightbulb,
  Monitor,
  PlugZap,
  Refrigerator,
  Sliders,
  ToggleLeft,
  Tv,
  X
} from 'lucide-react';
import {
  DISPLAY_AS_OPTIONS,
  DisplayAsType,
  getDisplayAsOption
} from '../shared/presentation/displayAsCatalog';
import { cn } from '../shared/ui';

export const DisplayAsIconBadge: React.FC<{
  displayAs?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ displayAs, size = 'md', className }) => {
  const opt = getDisplayAsOption(displayAs, 'switch');
  const dims =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-10 w-10 rounded-xl';
  const iconDims = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  const renderGlyph = () => {
    switch (opt.id) {
      case 'default':
        return <Sliders className={iconDims} />;
      case 'switch':
        return <ToggleLeft className={iconDims} />;
      case 'outlet':
        return <PlugZap className={iconDims} />;
      case 'light':
        return <Lightbulb className={iconDims} />;
      case 'fan':
        return <Fan className={iconDims} />;
      case 'refrigerator':
        return <Refrigerator className={iconDims} />;
      case 'curtain':
        return <Blinds className={iconDims} />;
      case 'rice_cooker':
        return <CookingPot className={iconDims} />;
      case 'computer':
        return <Monitor className={iconDims} />;
      case 'heater':
        return <Flame className={iconDims} />;
      case 'television':
        return <Tv className={iconDims} />;
      case 'air_conditioner':
        return <AirVent className={iconDims} />;
    }
  };

  return (
    <div
      className={cn('inline-flex shrink-0 items-center justify-center', dims, className)}
      style={{
        backgroundColor: opt.badgeBgHex,
        color: opt.iconColorHex
      }}
    >
      {renderGlyph()}
    </div>
  );
};

interface DisplayAsModalProps {
  currentValue?: string | null;
  saving?: boolean;
  onSave: (nextValue: DisplayAsType) => Promise<void> | void;
  onClose: () => void;
}

export const DisplayAsModal: React.FC<DisplayAsModalProps> = ({
  currentValue,
  saving = false,
  onSave,
  onClose
}) => {
  const initial = getDisplayAsOption(currentValue, 'switch').id;
  const [selected, setSelected] = React.useState<DisplayAsType>(initial);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] shadow-2xl">
        {/* Header estilo limpio con botón Guardar superior derecho */}
        <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--iot-ink-secondary)] hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
          <h3 className="text-[15px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
            Mostrar como
          </h3>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(selected)}
            className="rounded-lg px-2 py-1 text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-primary)] hover:text-[#2185FF] disabled:opacity-50"
          >
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>

        {/* Lista de tarjetas individuales redondeadas */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {DISPLAY_AS_OPTIONS.map((opt) => {
            const isSelected = selected === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelected(opt.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-2xl bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3 text-left transition-all shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-xs',
                  isSelected
                    ? 'ring-1 ring-[#3598FF]/50'
                    : 'border border-transparent dark:border-[var(--iot-surface-border)]'
                )}
              >
                <div className="flex items-center gap-3.5">
                  <DisplayAsIconBadge displayAs={opt.id} size="md" />
                  <span className="text-[14px] font-medium text-[#22252A] dark:text-[var(--iot-ink-primary)]">
                    {opt.labelEs}
                  </span>
                </div>
                {isSelected && <Check className="h-5 w-5 text-[#3598FF]" strokeWidth={2.2} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

