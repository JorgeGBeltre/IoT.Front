import React, { useEffect, useState } from 'react';
import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme, ThemeMode } from '../../shared/theme';
import { cn } from '../../shared/ui';

const CICLO = ['light', 'dark', 'system'] as const;
type Modo = (typeof CICLO)[number];

const MODOS: Record<Modo, { icono: React.ElementType; nombre: string }> = {
  light: { icono: Sun, nombre: 'Claro' },
  dark: { icono: Moon, nombre: 'Oscuro' },
  system: { icono: Monitor, nombre: 'Según el sistema' },
};

export interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);
  if (!montado) return <div className={cn('h-8 w-8', className)} />;

  const actual = (theme as Modo) ?? 'system';
  const siguiente = CICLO[(CICLO.indexOf(actual) + 1) % CICLO.length];
  const Icono = MODOS[actual].icono;

  return (
    <button
      type="button"
      onClick={() => setTheme(siguiente)}
      aria-label={`Tema: ${MODOS[actual].nombre}. Cambiar a ${MODOS[siguiente].nombre.toLowerCase()}`}
      title={`Tema: ${MODOS[actual].nombre} (clic para ${MODOS[siguiente].nombre})`}
      className={cn(
        'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--iot-ink-secondary)] transition-colors duration-150 hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)] border border-transparent hover:border-[var(--iot-surface-border)] focus:outline-none focus:ring-1 focus:ring-[var(--iot-accent-500)]',
        className
      )}
    >
      <Icono className="h-4 w-4" />
    </button>
  );
}

export default ThemeToggle;
