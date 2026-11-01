/**
 * Design-system primitives — sobrio, profesional, consistente.
 * Reglas:
 *   - Un único acento (azul petróleo #3157d5, var(--iot-primary)). Semánticos (success/warning/danger) sólo cuando significan algo.
 *   - Bordes moderados (6-10px), sin glassmorphism, sin pulsos excesivos.
 *   - Tipografía Inter + mono para identificadores.
 */
import React from 'react';
import { Loader2, Eye, EyeOff } from 'lucide-react';

type ClassNameValue = string | undefined | false | null;
export function cn(...values: ClassNameValue[]): string {
  return values.filter(Boolean).join(' ');
}

/* ========================================================================== */
/* PageHeader                                                                 */
/* ========================================================================== */
export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, icon: Icon, actions }) => (
  <div className="flex flex-col gap-4 border-b border-[var(--iot-surface-border)] pb-5 sm:flex-row sm:items-start sm:justify-between">
    <div className="flex items-start gap-3">
      {Icon && (
        <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-secondary)]">
          <Icon className="h-4 w-4" />
        </div>
      )}
      <div className="flex flex-col gap-0.5">
        <h1 className="text-lg font-semibold tracking-tight text-[var(--iot-ink-primary)]">{title}</h1>
        {subtitle && (
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--iot-ink-secondary)]">{subtitle}</p>
        )}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* ========================================================================== */
/* Panel — contenedor base para cards/sections                                */
/* ========================================================================== */
export interface PanelProps {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  padded?: boolean;
  /** 'flat' = dato (filete de pelo, sin sombra) · 'hero' = vivo/destacado (elevado + anillo de marca) */
  tone?: 'flat' | 'hero';
  className?: string;
  children: React.ReactNode;
}

export const Panel: React.FC<PanelProps> = ({ title, subtitle, actions, padded = true, tone = 'flat', className, children }) => (
  <section
    className={cn(
      'rounded-lg border',
      tone === 'hero'
        ? 'border-[color:var(--iot-primary)]/30 bg-[var(--iot-surface-elevated)] shadow-md ring-1 ring-[color:var(--iot-ring-brand)]'
        : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)]',
      className
    )}
  >
    {(title || actions) && (
      <header className="flex items-center justify-between gap-3 border-b border-[var(--iot-surface-border)] px-4 py-3">
        <div className="flex flex-col gap-0.5">
          {title && <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">{title}</h2>}
          {subtitle && <p className="text-xs text-[var(--iot-ink-secondary)]">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
    )}
    <div className={padded ? 'p-4' : ''}>{children}</div>
  </section>
);

/* ========================================================================== */
/* Button                                                                     */
/* ========================================================================== */
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ComponentType<{ className?: string }>;
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  loading,
  disabled,
  className,
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';
  const sizes: Record<ButtonSize, string> = {
    sm: 'h-7 px-2.5 text-xs',
    md: 'h-9 px-3.5 text-sm'
  };
  const variants: Record<ButtonVariant, string> = {
    primary:
      'bg-[var(--iot-accent-500)] text-white hover:bg-[color-mix(in_srgb,var(--iot-accent-500),white_8%)] active:bg-[color-mix(in_srgb,var(--iot-accent-500),black_8%)]',
    secondary:
      'border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-primary)] hover:bg-[var(--iot-surface-3)]',
    ghost:
      'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]',
    danger:
      'border border-[color:var(--iot-danger)]/30 bg-[color:var(--iot-danger)]/10 text-[var(--iot-danger)] hover:bg-[color:var(--iot-danger)]/20'
  };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cn(base, sizes[size], variants[variant], className)}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : Icon && <Icon className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
};

/* ========================================================================== */
/* StatCard — KPI tile sobrio, un valor claro, sin pulsos                     */
/* ========================================================================== */
export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  trend?: { direction: 'up' | 'down' | 'flat'; delta: string };
  tone?: 'default' | 'success' | 'warning' | 'danger';
  onClick?: () => void;
  active?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  trend,
  tone = 'default',
  onClick,
  active
}) => {
  const toneAccent: Record<string, string> = {
    default: 'text-[var(--iot-ink-primary)]',
    success: 'text-[var(--iot-success)]',
    warning: 'text-[var(--iot-warning)]',
    danger: 'text-[var(--iot-danger)]'
  };

  const Component = onClick ? 'button' : 'div';
  return (
    <Component
      onClick={onClick}
      className={cn(
        'group flex min-w-0 flex-col gap-2 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-4 py-3 text-left transition-colors',
        onClick && 'cursor-pointer hover:border-[var(--iot-accent-500)]/50 hover:bg-[var(--iot-surface-2)]',
        active && 'border-[var(--iot-accent-500)]/70 bg-[var(--iot-surface-2)]'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--iot-ink-secondary)]">
          {label}
        </span>
        {Icon && <Icon className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={cn('iot-tabnum text-2xl font-semibold tracking-tight', toneAccent[tone])}>{value}</span>
        {unit && <span className="text-xs text-[var(--iot-ink-secondary)]">{unit}</span>}
      </div>
      {(hint || trend) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--iot-ink-secondary)]">
          {hint && <span className="truncate">{hint}</span>}
          {trend && (
            <span
              className={cn(
                trend.direction === 'up' && 'text-[var(--iot-success)]',
                trend.direction === 'down' && 'text-[var(--iot-danger)]'
              )}
            >
              {trend.direction === 'up' && '▲'}
              {trend.direction === 'down' && '▼'}
              {trend.direction === 'flat' && '•'} {trend.delta}
            </span>
          )}
        </div>
      )}
    </Component>
  );
};

/* ========================================================================== */
/* Badge                                                                      */
/* ========================================================================== */
type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'accent';

export interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', children, className }) => {
  const toneStyles: Record<BadgeTone, string> = {
    neutral: 'bg-[color:var(--iot-surface-2)] text-[var(--iot-ink-secondary)] border-[var(--iot-surface-border)]',
    success: 'bg-[color:var(--iot-success)]/10 text-[var(--iot-success)] border-[color:var(--iot-success)]/30',
    warning: 'bg-[color:var(--iot-warning)]/10 text-[var(--iot-warning)] border-[color:var(--iot-warning)]/30',
    danger: 'bg-[color:var(--iot-danger)]/10 text-[var(--iot-danger)] border-[color:var(--iot-danger)]/30',
    accent: 'bg-[color:var(--iot-accent-500)]/12 text-[var(--iot-accent-300)] border-[color:var(--iot-accent-500)]/30'
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
        toneStyles[tone],
        className
      )}
    >
      {children}
    </span>
  );
};

/* ========================================================================== */
/* StatusDot — indicador compacto de conexión/estado                           */
/* ========================================================================== */
export interface StatusDotProps {
  tone: 'online' | 'offline' | 'degraded' | 'error' | 'neutral';
  label?: string;
}

export const StatusDot: React.FC<StatusDotProps> = ({ tone, label }) => {
  const colors: Record<string, string> = {
    online: 'bg-[var(--iot-success)]',
    offline: 'bg-[var(--iot-ink-tertiary)]',
    degraded: 'bg-[var(--iot-warning)]',
    error: 'bg-[var(--iot-danger)]',
    neutral: 'bg-[var(--iot-ink-secondary)]'
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--iot-ink-secondary)]">
      <span className={cn('h-1.5 w-1.5 rounded-full', colors[tone])} />
      {label && <span>{label}</span>}
    </span>
  );
};

/* ========================================================================== */
/* LiveDot & LiveSignal — lenguaje de "señal viva": SOLO en datos en vivo       */
/* ========================================================================== */
export interface LiveDotProps {
  label?: string;
  className?: string;
}

export const LiveDot: React.FC<LiveDotProps> = ({ label, className }) => (
  <span className={cn('inline-flex items-center gap-1.5', className)}>
    <span className="relative inline-flex h-2 w-2 flex-shrink-0">
      <span
        className="iot-live-ping absolute inline-flex h-full w-full rounded-full"
        style={{ backgroundColor: 'var(--iot-live)' }}
      />
      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--iot-live)' }} />
    </span>
    {label && (
      <span className="text-xs font-medium" style={{ color: 'var(--iot-live-strong)' }}>
        {label}
      </span>
    )}
  </span>
);

export interface LiveSignalProps extends React.SVGProps<SVGSVGElement> {
  width?: number;
  height?: number;
}

/** Traza fina tipo osciloscopio; el barrido se confina a contextos genuinamente en vivo. */
export const LiveSignal: React.FC<LiveSignalProps> = ({ width = 72, height = 18, className, ...rest }) => (
  <svg width={width} height={height} viewBox="0 0 72 18" fill="none" role="img" className={className} {...rest}>
    <path
      d="M0 9 H13 l3 -6 l4 12 l3 -6 H39 l3 -5 l4 10 l3 -5 H72"
      stroke="var(--iot-live)"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={100}
      className="iot-signal-trace"
    />
  </svg>
);

/* ========================================================================== */
/* EmptyState                                                                 */
/* ========================================================================== */
export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, description, icon: Icon, action }) => (
  <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
    {Icon && (
      <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)]">
        <Icon className="h-5 w-5" />
      </div>
    )}
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-[var(--iot-ink-primary)]">{title}</h3>
      {description && (
        <p className="max-w-sm text-xs text-[var(--iot-ink-secondary)]">{description}</p>
      )}
    </div>
    {action && <div className="mt-2">{action}</div>}
  </div>
);

/* ========================================================================== */
/* DataTable — tabla sobria, columnas configurables                            */
/* ========================================================================== */
export interface Column<T> {
  key: string;
  header: React.ReactNode;
  width?: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: React.ReactNode;
  dense?: boolean;
}

export function DataTable<T>({ columns, rows, rowKey, onRowClick, empty, dense }: DataTableProps<T>) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 text-[11px] font-medium text-[var(--iot-ink-secondary)]">
            {columns.map((c) => (
              <th
                key={c.key}
                style={{ width: c.width, textAlign: c.align ?? 'left' }}
                className="px-4 py-2.5 font-medium"
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'border-b border-[var(--iot-surface-border)] text-[var(--iot-ink-primary)] transition-colors',
                onRowClick && 'cursor-pointer hover:bg-[var(--iot-surface-2)]'
              )}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  style={{ textAlign: c.align ?? 'left' }}
                  className={cn('px-4', dense ? 'py-2' : 'py-3')}
                >
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ========================================================================== */
/* TextInput                                                                  */
/* ========================================================================== */
export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: React.ComponentType<{ className?: string }>;
}

export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  ({ icon: Icon, className, ...rest }, ref) => (
    <div className="relative">
      {Icon && (
        <Icon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--iot-ink-tertiary)]" />
      )}
      <input
        ref={ref}
        {...rest}
        className={cn(
          'h-9 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-sm text-[var(--iot-ink-primary)] placeholder-[var(--iot-ink-tertiary)] transition-colors focus:border-[var(--iot-accent-500)] focus:outline-none',
          Icon ? 'pl-8 pr-3' : 'px-3',
          className
        )}
      />
    </div>
  )
);
TextInput.displayName = 'TextInput';

/* ========================================================================== */
/* SelectInput                                                                */
/* ========================================================================== */
export interface SelectInputProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  icon?: React.ComponentType<{ className?: string }>;
}

export const SelectInput: React.FC<SelectInputProps> = ({ icon: Icon, className, children, ...rest }) => (
  <div className="relative inline-flex items-center">
    {Icon && (
      <Icon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--iot-ink-tertiary)]" />
    )}
    <select
      {...rest}
      className={cn(
        'h-9 rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-xs text-[var(--iot-ink-primary)] transition-colors focus:border-[var(--iot-accent-500)] focus:outline-none',
        Icon ? 'pl-8 pr-7' : 'px-3',
        className
      )}
    >
      {children}
    </select>
  </div>
);

/* ========================================================================== */
/* FloatingInput & FloatingSelect — Inputs con labels flotantes                */
/* ========================================================================== */
export interface FloatingInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  helperText?: string;
  actionButton?: React.ReactNode;
  showPasswordToggle?: boolean;
}

export const FloatingInput: React.FC<FloatingInputProps> = ({
  label,
  icon: Icon,
  error,
  helperText,
  actionButton,
  showPasswordToggle = true,
  className,
  type = 'text',
  value,
  defaultValue,
  required,
  onFocus,
  onBlur,
  id,
  ...rest
}) => {
  const [isFocused, setIsFocused] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const reactId = React.useId();
  const inputId = id || reactId;

  const hasValue =
    (value !== undefined && value !== null && value !== '') ||
    (defaultValue !== undefined && defaultValue !== null && defaultValue !== '');
  const isFloating = isFocused || hasValue;
  const isPassword = type === 'password';
  const effectiveType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className="flex flex-col gap-1 w-full">
      <div
        className={cn(
          'relative flex items-center rounded-lg border bg-[var(--iot-surface-2)] transition-all duration-200',
          isFocused
            ? 'border-[var(--iot-accent-500)] ring-2 ring-[var(--iot-accent-500)]/15 bg-[var(--iot-surface-1)] shadow-sm'
            : error
            ? 'border-[var(--iot-danger)] ring-1 ring-[var(--iot-danger)]/20'
            : 'border-[var(--iot-surface-border)] hover:border-[var(--iot-surface-border-strong)]',
          rest.disabled && 'opacity-60 cursor-not-allowed bg-[var(--iot-surface-2)]/60'
        )}
      >
        {Icon && (
          <div className="pointer-events-none pl-3 text-[var(--iot-ink-tertiary)] flex items-center justify-center">
            <Icon
              className={cn(
                'h-4 w-4 transition-colors duration-200',
                error
                  ? 'text-[var(--iot-danger)]'
                  : isFocused
                  ? 'text-[var(--iot-accent-500)]'
                  : 'text-[var(--iot-ink-tertiary)]'
              )}
            />
          </div>
        )}
        <div className="relative flex-1">
          <input
            id={inputId}
            type={effectiveType}
            value={value}
            defaultValue={defaultValue}
            required={required}
            onFocus={(e) => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            placeholder=" "
            className={cn(
              'peer w-full h-12 bg-transparent px-3 pt-4.5 pb-1 text-sm text-[var(--iot-ink-primary)] placeholder-transparent focus:outline-none transition-all disabled:cursor-not-allowed',
              Icon ? 'pl-2' : 'px-3.5',
              isPassword && showPasswordToggle ? 'pr-2' : '',
              className
            )}
            {...rest}
          />
          <label
            htmlFor={inputId}
            className={cn(
              'pointer-events-none absolute transition-all duration-200 ease-out select-none truncate max-w-[calc(100%-1.5rem)]',
              Icon ? 'left-2' : 'left-3.5',
              error
                ? 'text-[var(--iot-danger)]'
                : isFloating
                ? cn(
                    'top-1.5 text-[10px] font-semibold tracking-wide',
                    isFocused ? 'text-[var(--iot-accent-500)]' : 'text-[var(--iot-ink-secondary)]'
                  )
                : 'top-1/2 -translate-y-1/2 text-sm font-normal text-[var(--iot-ink-tertiary)]'
            )}
          >
            {label}
            {required && <span className="ml-0.5 text-[var(--iot-danger)]">*</span>}
          </label>
        </div>
        {actionButton && <div className="pr-2">{actionButton}</div>}
        {isPassword && showPasswordToggle && !rest.disabled && !actionButton && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setShowPassword((prev) => !prev)}
            className="p-1.5 mr-2 text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-ink-primary)] focus:outline-none rounded transition-colors"
            title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error ? (
        <span className="text-[11px] text-[var(--iot-danger)] font-medium pl-0.5">{error}</span>
      ) : helperText ? (
        <span className="text-[11px] text-[var(--iot-ink-tertiary)] pl-0.5">{helperText}</span>
      ) : null}
    </div>
  );
};

export interface FloatingSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  helperText?: string;
  badge?: React.ReactNode;
}

export const FloatingSelect: React.FC<FloatingSelectProps> = ({
  label,
  icon: Icon,
  error,
  helperText,
  badge,
  className,
  value,
  children,
  required,
  onFocus,
  onBlur,
  id,
  ...rest
}) => {
  const [isFocused, setIsFocused] = React.useState(false);
  const reactId = React.useId();
  const selectId = id || reactId;

  return (
    <div className="flex flex-col gap-1 w-full">
      <div
        className={cn(
          'relative flex items-center rounded-md border bg-[var(--iot-surface-2)] transition-all',
          isFocused
            ? 'border-[var(--iot-accent-500)] ring-1 ring-[var(--iot-accent-500)]/20 shadow-sm'
            : error
            ? 'border-[var(--iot-danger)]'
            : 'border-[var(--iot-surface-border)] hover:border-[var(--iot-surface-border-strong)]',
          rest.disabled && 'opacity-60 cursor-not-allowed bg-[var(--iot-surface-2)]/60'
        )}
      >
        {Icon && (
          <div className="pointer-events-none pl-3 text-[var(--iot-ink-tertiary)] flex items-center justify-center">
            <Icon
              className={cn(
                'h-4 w-4 transition-colors',
                isFocused ? 'text-[var(--iot-accent-500)]' : 'text-[var(--iot-ink-tertiary)]'
              )}
            />
          </div>
        )}
        <div className="relative flex-1">
          <label
            htmlFor={selectId}
            className={cn(
              'pointer-events-none absolute top-1.5 text-[10px] font-semibold transition-colors select-none',
              Icon ? 'left-2' : 'left-3',
              isFocused ? 'text-[var(--iot-accent-500)]' : 'text-[var(--iot-ink-secondary)]'
            )}
          >
            {label}
            {required && <span className="ml-0.5 text-[var(--iot-danger)]">*</span>}
          </label>
          <select
            id={selectId}
            value={value}
            required={required}
            onFocus={(e) => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            className={cn(
              'w-full h-11 bg-transparent px-3 pt-4 pb-1 text-xs font-medium text-[var(--iot-ink-primary)] focus:outline-none cursor-pointer disabled:cursor-not-allowed',
              Icon ? 'pl-2' : 'px-3',
              className
            )}
            {...rest}
          >
            {children}
          </select>
        </div>
        {badge && <div className="pr-3">{badge}</div>}
      </div>
      {error ? (
        <span className="text-[10px] text-[var(--iot-danger)]">{error}</span>
      ) : helperText ? (
        <span className="text-[10px] text-[var(--iot-ink-tertiary)]">{helperText}</span>
      ) : null}
    </div>
  );
};

/* ========================================================================== */
/* TextArea                                                                   */
/* ========================================================================== */
export interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const TextArea: React.FC<TextAreaProps> = ({ className, ...rest }) => (
  <textarea
    {...rest}
    className={cn(
      'w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] p-2.5 text-xs text-[var(--iot-ink-primary)] placeholder-[var(--iot-ink-tertiary)] transition-colors focus:border-[var(--iot-accent-500)] focus:outline-none',
      className
    )}
  />
);

/* ========================================================================== */
/* Switch (Toggle Interactivo)                                                */
/* ========================================================================== */
export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  description?: string;
  loading?: boolean;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  size = 'md',
  label,
  description,
  loading = false
}) => {
  const sizeStyles = {
    sm: { track: 'w-7 h-4 p-0.5', thumb: 'h-3 w-3', translate: 'translate-x-3' },
    md: { track: 'w-10 h-6 p-0.5', thumb: 'h-5 w-5', translate: 'translate-x-4' },
    lg: { track: 'w-13 h-7 p-1', thumb: 'h-5 w-5', translate: 'translate-x-6' }
  };

  const currentSize = sizeStyles[size];

  return (
    <label
      className={cn(
        'inline-flex items-center gap-2.5 select-none',
        disabled || loading ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled || loading}
        onClick={(e) => {
          e.preventDefault();
          if (!disabled && !loading) {
            onChange(!checked);
          }
        }}
        className={cn(
          'relative inline-flex flex-shrink-0 rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--iot-primary)] focus-visible:ring-offset-2',
          currentSize.track,
          checked
            ? 'bg-[var(--iot-primary)]'
            : 'bg-[var(--iot-surface-border)]'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out flex items-center justify-center',
            currentSize.thumb,
            checked ? currentSize.translate : 'translate-x-0'
          )}
        >
          {loading && (
            <Loader2 className="h-2.5 w-2.5 animate-spin text-[var(--iot-primary)]" />
          )}
        </span>
      </button>

      {(label || description) && (
        <div className="flex flex-col leading-tight">
          {label && (
            <span className="text-xs font-medium text-[var(--iot-ink-primary)]">
              {label}
            </span>
          )}
          {description && (
            <span className="text-[10px] text-[var(--iot-ink-tertiary)]">
              {description}
            </span>
          )}
        </div>
      )}
    </label>
  );
};

/* ========================================================================== */
/* Breadcrumbs                                                                */
/* ========================================================================== */
export interface BreadcrumbItem {
  label: string;
  href?: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className }) => (
  <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 text-xs', className)}>
    {items.map((item, index) => {
      const isLast = index === items.length - 1;
      const Icon = item.icon;

      return (
        <React.Fragment key={index}>
          {index > 0 && (
            <span className="text-[var(--iot-ink-tertiary)] select-none">/</span>
          )}
          <div
            className={cn(
              'flex items-center gap-1 font-medium transition-colors',
              isLast
                ? 'text-[var(--iot-ink-primary)] font-semibold'
                : 'text-[var(--iot-ink-secondary)] hover:text-[var(--iot-ink-primary)]'
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />}
            {item.href && !isLast ? (
              <a href={item.href} className="hover:underline">
                {item.label}
              </a>
            ) : (
              <span>{item.label}</span>
            )}
          </div>
        </React.Fragment>
      );
    })}
  </nav>
);

/* ========================================================================== */
/* Skeleton                                                                   */
/* ========================================================================== */
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    className={cn(
      'animate-pulse rounded bg-[var(--iot-surface-2)]',
      className
    )}
  />
);




