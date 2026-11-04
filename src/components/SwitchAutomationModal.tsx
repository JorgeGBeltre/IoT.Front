import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  RotateCcw,
  Plus,
  Trash2,
  X,
  Power,
  AlertCircle,
  CheckCircle2,
  Pencil
} from 'lucide-react';
import { DeviceTimerItem } from '../services/api';
import { SwitchChannel } from '../shared/mappers/switchChannelMapper';
import { Badge, Button, Switch, SelectInput, cn } from '../shared/ui';

export type SwitchAutomationMode = 'schedule' | 'countdown' | 'loop';

interface SwitchAutomationModalProps {
  mode: SwitchAutomationMode;
  timers: DeviceTimerItem[];
  channels: SwitchChannel[];
  onSave: (nextTimers: DeviceTimerItem[]) => Promise<void>;
  onClose: () => void;
}

const WEEKDAY_ITEMS = [
  { bit: 0, short: 'D', full: 'Dom' },
  { bit: 1, short: 'L', full: 'Lun' },
  { bit: 2, short: 'M', full: 'Mar' },
  { bit: 3, short: 'X', full: 'Mié' },
  { bit: 4, short: 'J', full: 'Jue' },
  { bit: 5, short: 'V', full: 'Vie' },
  { bit: 6, short: 'S', full: 'Sáb' }
] as const;

const COUNTDOWN_PRESETS = [
  { label: '1 min', seconds: 60 },
  { label: '5 min', seconds: 5 * 60 },
  { label: '15 min', seconds: 15 * 60 },
  { label: '30 min', seconds: 30 * 60 },
  { label: '1 h', seconds: 60 * 60 },
  { label: '2 h', seconds: 2 * 60 * 60 }
] as const;

function shiftWeekdayMask(mask: number, dayShift: number): number {
  if (mask <= 0 || dayShift === 0) return mask & 0x7f;
  let result = 0;
  for (let d = 0; d < 7; d++) {
    if ((mask & (1 << d)) !== 0) {
      const shifted = (((d + dayShift) % 7) + 7) % 7;
      result |= 1 << shifted;
    }
  }
  return result & 0x7f;
}

export function localScheduleToUtc(
  localHour: number,
  localMinute: number,
  localWeekdaysMask: number
): { hourUtc: number; minuteUtc: number; weekdaysUtc: number } {
  const tzOffsetToUtcMinutes = new Date().getTimezoneOffset();
  const totalUtcMinutes = localHour * 60 + localMinute + tzOffsetToUtcMinutes;
  const dayShift = Math.floor(totalUtcMinutes / 1440);
  const utcMinutesOfDay = ((totalUtcMinutes % 1440) + 1440) % 1440;
  return {
    hourUtc: Math.floor(utcMinutesOfDay / 60),
    minuteUtc: utcMinutesOfDay % 60,
    weekdaysUtc: localWeekdaysMask === 0 ? 0 : shiftWeekdayMask(localWeekdaysMask, dayShift)
  };
}

export function utcScheduleToLocal(
  hourUtc: number,
  minuteUtc: number,
  weekdaysUtc: number
): { hourLocal: number; minuteLocal: number; weekdaysLocal: number } {
  const tzOffsetToLocalMinutes = -new Date().getTimezoneOffset();
  const totalLocalMinutes = hourUtc * 60 + minuteUtc + tzOffsetToLocalMinutes;
  const dayShift = Math.floor(totalLocalMinutes / 1440);
  const localMinutesOfDay = ((totalLocalMinutes % 1440) + 1440) % 1440;
  return {
    hourLocal: Math.floor(localMinutesOfDay / 60),
    minuteLocal: localMinutesOfDay % 60,
    weekdaysLocal: weekdaysUtc === 0 ? 0 : shiftWeekdayMask(weekdaysUtc, dayShift)
  };
}

function formatWeekdaysLabel(localMask: number): string {
  if (localMask === 0) return 'Una sola vez';
  if (localMask === 0x7f) return 'Todos los días';
  if (localMask === 0x3e) return 'Lun a Vie';
  if (localMask === 0x41) return 'Fin de semana';
  return WEEKDAY_ITEMS.filter((w) => (localMask & (1 << w.bit)) !== 0)
    .map((w) => w.full)
    .join(', ');
}

function formatDurationHuman(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} h`);
  if (m > 0) parts.push(`${m} min`);
  if (s > 0 || parts.length === 0) parts.push(`${s} s`);
  return parts.join(' ');
}

function pad2(val: number): string {
  return String(Math.max(0, Math.floor(val))).padStart(2, '0');
}

function makeTimerId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36).slice(-5)}_${rand}`.slice(0, 22);
}

export const SwitchAutomationModal: React.FC<SwitchAutomationModalProps> = ({
  mode,
  timers,
  channels,
  onSave,
  onClose
}) => {
  const isMultiChannel = channels.length > 1;
  const targetType = mode === 'schedule' ? 'repeat' : mode === 'countdown' ? 'once' : 'duration';

  const modeTimers = useMemo(
    () => timers.filter((t) => t.type === targetType),
    [timers, targetType]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState<boolean>(modeTimers.length === 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Shared form fields
  const [actionSwitch, setActionSwitch] = useState<'on' | 'off'>('on');
  const [selectedChannel, setSelectedChannel] = useState<number>(isMultiChannel ? 0 : 1);

  // Schedule ('repeat') form fields (in local wall-clock time)
  const [timeStr, setTimeStr] = useState('07:30');
  const [weekdaysMask, setWeekdaysMask] = useState<number>(0x3e); // Lun-Vie por defecto

  // Countdown ('once') form fields
  const [cdHours, setCdHours] = useState(0);
  const [cdMinutes, setCdMinutes] = useState(15);
  const [cdSeconds, setCdSeconds] = useState(0);

  // Loop ('duration') form fields
  const [loopOnMin, setLoopOnMin] = useState(30);
  const [loopOnSec, setLoopOnSec] = useState(0);
  const [loopOffMin, setLoopOffMin] = useState(15);
  const [loopOffSec, setLoopOffSec] = useState(0);
  const [loopStartOn, setLoopStartOn] = useState(true);

  const meta = useMemo(() => {
    if (mode === 'schedule') {
      return {
        title: 'Programación horaria',
        subtitle: 'Enciende o apaga automáticamente a una hora exacta y en los días elegidos.',
        icon: Calendar,
        emptyTitle: 'Sin horarios configurados',
        emptyDescription: 'Agrega un horario para accionar el interruptor automáticamente según el reloj.',
        addButtonLabel: 'Nuevo horario'
      };
    }
    if (mode === 'countdown') {
      return {
        title: 'Temporizador de cuenta regresiva',
        subtitle: 'Ejecuta un cambio de estado una sola vez al finalizar el tiempo indicado.',
        icon: Clock,
        emptyTitle: 'Sin cuentas regresivas activas',
        emptyDescription: 'Define en cuántos minutos u horas deseas encender o apagar el equipo.',
        addButtonLabel: 'Nueva cuenta regresiva'
      };
    }
    return {
      title: 'Temporizador cíclico',
      subtitle: 'Alterna continuamente entre tiempo de encendido y tiempo de apagado.',
      icon: RotateCcw,
      emptyTitle: 'Sin ciclos configurados',
      emptyDescription: 'Configura duraciones periódicas de encendido y apagado continuo.',
      addButtonLabel: 'Nuevo ciclo'
    };
  }, [mode]);

  const resetEditorForNew = () => {
    setEditingId(null);
    setError('');
    setStatusMsg('');
    setActionSwitch('on');
    setSelectedChannel(isMultiChannel ? 0 : 1);
    setTimeStr('07:30');
    setWeekdaysMask(0x3e);
    setCdHours(0);
    setCdMinutes(15);
    setCdSeconds(0);
    setLoopOnMin(30);
    setLoopOnSec(0);
    setLoopOffMin(15);
    setLoopOffSec(0);
    setLoopStartOn(true);
    setShowEditor(true);
  };

  const openEditorForItem = (item: DeviceTimerItem) => {
    setEditingId(item.id);
    setError('');
    setStatusMsg('');
    setSelectedChannel(isMultiChannel ? item.channel : item.channel || 1);

    if (item.type === 'repeat') {
      const local = utcScheduleToLocal(item.hour ?? 0, item.minute ?? 0, item.weekdays ?? 0x7f);
      setTimeStr(`${pad2(local.hourLocal)}:${pad2(local.minuteLocal)}`);
      setWeekdaysMask(local.weekdaysLocal);
      setActionSwitch(item.do?.switch === 'off' ? 'off' : 'on');
    } else if (item.type === 'once') {
      const nowSec = Math.floor(Date.now() / 1000);
      const remaining = Math.max(60, (item.at ?? nowSec + 900) - nowSec);
      setCdHours(Math.floor(remaining / 3600));
      setCdMinutes(Math.floor((remaining % 3600) / 60));
      setCdSeconds(remaining % 60);
      setActionSwitch(item.do?.switch === 'off' ? 'off' : 'on');
    } else if (item.type === 'duration') {
      const onSec = Math.max(1, item.onDurationSec ?? 60);
      const period = Math.max(onSec + 1, item.periodSec ?? onSec + 60);
      const offSec = Math.max(1, period - onSec);
      setLoopOnMin(Math.floor(onSec / 60));
      setLoopOnSec(onSec % 60);
      setLoopOffMin(Math.floor(offSec / 60));
      setLoopOffSec(offSec % 60);
      setLoopStartOn(item.startDo?.switch !== 'off');
    }
    setShowEditor(true);
  };

  const channelLabel = (channel: number): string => {
    if (!isMultiChannel) return 'Canal principal';
    if (channel === 0) return 'Todos los canales';
    const found = channels.find((c) => c.channelIndex === channel);
    return found ? found.name : `Interruptor ${channel}`;
  };

  const handleToggleWeekdayBit = (bit: number) => {
    setWeekdaysMask((prev) => prev ^ (1 << bit));
  };

  const handlePersistList = async (nextTimers: DeviceTimerItem[], feedback: string) => {
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      await onSave(nextTimers);
      setStatusMsg(feedback);
    } catch (e) {
      setError((e as Error).message || 'No se pudo guardar la configuración en el dispositivo.');
      throw e;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!editingId && timers.length >= 8) {
      setError('El dispositivo admite hasta 8 temporizadores combinados. Elimina alguno antes de agregar otro.');
      return;
    }

    let built: DeviceTimerItem;

    if (mode === 'schedule') {
      const [hRaw, mRaw] = timeStr.split(':').map((v) => Number(v));
      if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw) || hRaw < 0 || hRaw > 23 || mRaw < 0 || mRaw > 59) {
        setError('Selecciona una hora válida en formato HH:MM.');
        return;
      }
      const utc = localScheduleToUtc(hRaw, mRaw, weekdaysMask);
      built = {
        id: editingId || makeTimerId('sch'),
        enabled: true,
        type: 'repeat',
        channel: isMultiChannel ? selectedChannel : 1,
        hour: utc.hourUtc,
        minute: utc.minuteUtc,
        weekdays: utc.weekdaysUtc,
        do: { switch: actionSwitch }
      };
    } else if (mode === 'countdown') {
      const totalSeconds = cdHours * 3600 + cdMinutes * 60 + cdSeconds;
      if (totalSeconds < 5 || totalSeconds > 86400 * 7) {
        setError('Indica una duración entre 5 segundos y 7 días.');
        return;
      }
      const targetAt = Math.floor(Date.now() / 1000) + totalSeconds;
      built = {
        id: editingId || makeTimerId('cd'),
        enabled: true,
        type: 'once',
        channel: isMultiChannel ? selectedChannel : 1,
        at: targetAt,
        do: { switch: actionSwitch }
      };
    } else {
      const onSec = loopOnMin * 60 + loopOnSec;
      const offSec = loopOffMin * 60 + loopOffSec;
      if (onSec < 1 || offSec < 1) {
        setError('Tanto el tiempo encendido como el tiempo apagado deben ser de al menos 1 segundo.');
        return;
      }
      if (onSec + offSec > 604800) {
        setError('El período total del ciclo no puede superar 7 días.');
        return;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      built = {
        id: editingId || makeTimerId('loop'),
        enabled: true,
        type: 'duration',
        channel: isMultiChannel ? selectedChannel : 1,
        startAt: nowSec,
        periodSec: onSec + offSec,
        onDurationSec: onSec,
        startDo: { switch: loopStartOn ? 'on' : 'off' },
        endDo: { switch: loopStartOn ? 'off' : 'on' }
      };
    }

    const nextTimers = editingId
      ? timers.map((t) => (t.id === editingId ? built : t))
      : [...timers, built];

    try {
      await handlePersistList(
        nextTimers,
        editingId ? 'Configuración actualizada y enviada al equipo.' : 'Programación guardada y sincronizada por MQTT 5.0.'
      );
      setShowEditor(false);
      setEditingId(null);
    } catch {
      // El mensaje de error ya quedó expuesto en `error`
    }
  };

  const handleToggleItemEnabled = async (item: DeviceTimerItem, nextEnabled: boolean) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const updated: DeviceTimerItem =
      item.type === 'once' && nextEnabled && (item.at ?? 0) <= nowSec
        ? { ...item, enabled: true, at: nowSec + 15 * 60 }
        : { ...item, enabled: nextEnabled };

    const nextTimers = timers.map((t) => (t.id === item.id ? updated : t));
    await handlePersistList(
      nextTimers,
      nextEnabled ? 'Temporizador activado.' : 'Temporizador pausado.'
    ).catch(() => undefined);
  };

  const handleDeleteItem = async (id: string) => {
    const nextTimers = timers.filter((t) => t.id !== id);
    await handlePersistList(nextTimers, 'Elemento eliminado correctamente.').catch(() => undefined);
    if (editingId === id) {
      setEditingId(null);
      setShowEditor(false);
    }
  };

  const renderItemSummary = (item: DeviceTimerItem) => {
    if (item.type === 'repeat') {
      const local = utcScheduleToLocal(item.hour ?? 0, item.minute ?? 0, item.weekdays ?? 0x7f);
      const isOn = item.do?.switch !== 'off';
      return {
        primary: `${pad2(local.hourLocal)}:${pad2(local.minuteLocal)}`,
        secondary: formatWeekdaysLabel(local.weekdaysLocal),
        badgeText: isOn ? 'Encender' : 'Apagar',
        badgeTone: (isOn ? 'success' : 'neutral') as 'success' | 'neutral'
      };
    }
    if (item.type === 'once') {
      const nowSec = Math.floor(Date.now() / 1000);
      const target = item.at ?? nowSec;
      const diff = target - nowSec;
      const targetDate = new Date(target * 1000);
      const isOn = item.do?.switch !== 'off';
      return {
        primary: diff > 0 ? `En ${formatDurationHuman(diff)}` : 'Finalizado',
        secondary: `Ejecución: ${targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
        badgeText: isOn ? 'Encender' : 'Apagar',
        badgeTone: (isOn ? 'success' : 'neutral') as 'success' | 'neutral'
      };
    }
    const onSec = item.onDurationSec ?? 60;
    const offSec = Math.max(1, (item.periodSec ?? onSec + 60) - onSec);
    const startsOn = item.startDo?.switch !== 'off';
    return {
      primary: `${formatDurationHuman(onSec)} encendido · ${formatDurationHuman(offSec)} apagado`,
      secondary: startsOn ? 'Inicia encendido y alterna en bucle' : 'Inicia apagado y alterna en bucle',
      badgeText: 'Ciclo activo',
      badgeTone: 'accent' as const
    };
  };

  const HeaderIcon = meta.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-automation-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-primary)] shadow-2xl">
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-[var(--iot-surface-border)] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] text-[var(--iot-primary)]">
              <HeaderIcon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="switch-automation-title" className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                  {meta.title}
                </h2>
                <Badge tone="neutral">{timers.length}/8 ranuras</Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--iot-ink-secondary)]">{meta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md p-1.5 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
            aria-label="Cerrar ventana"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] px-3 py-2.5 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {statusMsg && !error && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--iot-success)]/30 bg-[var(--iot-success-soft)] px-3 py-2 text-xs text-[var(--iot-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Lista de elementos existentes de ESTE modo exclusivamente */}
          {modeTimers.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--iot-ink-tertiary)]">
                  Configurados ({modeTimers.length})
                </span>
                {!showEditor && timers.length < 8 && (
                  <Button variant="secondary" size="sm" icon={Plus} onClick={resetEditorForNew}>
                    {meta.addButtonLabel}
                  </Button>
                )}
              </div>

              {modeTimers.map((item) => {
                const summary = renderItemSummary(item);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/60 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--iot-ink-primary)]">
                          {summary.primary}
                        </span>
                        <Badge tone={summary.badgeTone}>{summary.badgeText}</Badge>
                        {isMultiChannel && (
                          <Badge tone="neutral">{channelLabel(item.channel)}</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--iot-ink-secondary)]">
                        {summary.secondary}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        size="sm"
                        checked={item.enabled}
                        disabled={saving}
                        onChange={(next) => handleToggleItemEnabled(item, next)}
                      />
                      <button
                        type="button"
                        onClick={() => openEditorForItem(item)}
                        disabled={saving}
                        className="rounded p-1.5 text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)]"
                        title="Editar"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        disabled={saving}
                        className="rounded p-1.5 text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-danger-soft)] hover:text-[var(--iot-danger)]"
                        title="Eliminar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {modeTimers.length === 0 && !showEditor && (
            <div className="rounded-lg border border-dashed border-[var(--iot-surface-border)] px-4 py-8 text-center">
              <p className="text-sm font-medium text-[var(--iot-ink-primary)]">{meta.emptyTitle}</p>
              <p className="mt-1 text-xs text-[var(--iot-ink-secondary)]">{meta.emptyDescription}</p>
              <div className="mt-4">
                <Button variant="primary" size="sm" icon={Plus} onClick={resetEditorForNew}>
                  {meta.addButtonLabel}
                </Button>
              </div>
            </div>
          )}

          {/* Formulario específico del modo seleccionado */}
          {showEditor && (
            <form
              onSubmit={handleSaveEntry}
              className="space-y-4 rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 p-4"
            >
              <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] pb-2.5">
                <span className="text-xs font-semibold text-[var(--iot-ink-primary)]">
                  {editingId ? 'Editar configuración' : meta.addButtonLabel}
                </span>
                {modeTimers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowEditor(false);
                      setEditingId(null);
                    }}
                    className="text-xs font-medium text-[var(--iot-ink-secondary)] hover:underline"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {/* MODO 1: PROGRAMACIÓN HORARIA ('repeat') */}
              {mode === 'schedule' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Hora local de ejecución
                    </label>
                    <input
                      type="time"
                      value={timeStr}
                      onChange={(e) => setTimeStr(e.target.value)}
                      required
                      className="h-11 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-3 text-base font-semibold text-[var(--iot-ink-primary)] focus:border-[var(--iot-primary)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-medium text-[var(--iot-ink-secondary)]">
                        Repetición por días
                      </label>
                      <div className="flex gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setWeekdaysMask(0x7f)}
                          className="text-[var(--iot-primary)] hover:underline"
                        >
                          Todos
                        </button>
                        <button
                          type="button"
                          onClick={() => setWeekdaysMask(0x3e)}
                          className="text-[var(--iot-primary)] hover:underline"
                        >
                          Lun–Vie
                        </button>
                        <button
                          type="button"
                          onClick={() => setWeekdaysMask(0)}
                          className="text-[var(--iot-ink-secondary)] hover:underline"
                        >
                          Una vez
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAY_ITEMS.map((day) => {
                        const active = (weekdaysMask & (1 << day.bit)) !== 0;
                        return (
                          <button
                            key={day.bit}
                            type="button"
                            onClick={() => handleToggleWeekdayBit(day.bit)}
                            className={cn(
                              'flex h-9 items-center justify-center rounded-md border text-xs font-semibold transition-colors',
                              active
                                ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                                : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)] hover:border-[var(--iot-primary)]'
                            )}
                            title={day.full}
                          >
                            {day.short}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[var(--iot-ink-tertiary)]">
                      Seleccionado: {formatWeekdaysLabel(weekdaysMask)}
                    </p>
                  </div>
                </>
              )}

              {/* MODO 2: CUENTA REGRESIVA ('once') */}
              {mode === 'countdown' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Ajustes rápidos
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {COUNTDOWN_PRESETS.map((preset) => {
                        const currentSec = cdHours * 3600 + cdMinutes * 60 + cdSeconds;
                        const active = currentSec === preset.seconds;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setCdHours(Math.floor(preset.seconds / 3600));
                              setCdMinutes(Math.floor((preset.seconds % 3600) / 60));
                              setCdSeconds(0);
                            }}
                            className={cn(
                              'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                              active
                                ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                                : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)] hover:border-[var(--iot-primary)]'
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--iot-ink-secondary)]">
                        Horas
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={167}
                        value={cdHours}
                        onChange={(e) => setCdHours(Math.max(0, Math.min(167, Number(e.target.value) || 0)))}
                        className="h-10 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 text-sm font-semibold text-[var(--iot-ink-primary)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--iot-ink-secondary)]">
                        Minutos
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={59}
                        value={cdMinutes}
                        onChange={(e) => setCdMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                        className="h-10 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 text-sm font-semibold text-[var(--iot-ink-primary)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--iot-ink-secondary)]">
                        Segundos
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={59}
                        value={cdSeconds}
                        onChange={(e) => setCdSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                        className="h-10 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] px-2.5 text-sm font-semibold text-[var(--iot-ink-primary)]"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* MODO 3: CICLO ('duration') */}
              {mode === 'loop' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3">
                      <span className="mb-2 block text-xs font-semibold text-[var(--iot-ink-primary)]">
                        Duración encendido
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-[var(--iot-ink-tertiary)]">Minutos</label>
                          <input
                            type="number"
                            min={0}
                            max={1440}
                            value={loopOnMin}
                            onChange={(e) => setLoopOnMin(Math.max(0, Number(e.target.value) || 0))}
                            className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-[var(--iot-ink-tertiary)]">Segundos</label>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            value={loopOnSec}
                            onChange={(e) => setLoopOnSec(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                            className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2 text-xs font-semibold"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3">
                      <span className="mb-2 block text-xs font-semibold text-[var(--iot-ink-primary)]">
                        Duración apagado
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] text-[var(--iot-ink-tertiary)]">Minutos</label>
                          <input
                            type="number"
                            min={0}
                            max={1440}
                            value={loopOffMin}
                            onChange={(e) => setLoopOffMin(Math.max(0, Number(e.target.value) || 0))}
                            className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] text-[var(--iot-ink-tertiary)]">Segundos</label>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            value={loopOffSec}
                            onChange={(e) => setLoopOffSec(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                            className="h-9 w-full rounded border border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)] px-2 text-xs font-semibold"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                      Estado inicial del ciclo
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setLoopStartOn(true)}
                        className={cn(
                          'flex h-9 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors',
                          loopStartOn
                            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                            : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                        )}
                      >
                        <Power className="h-3.5 w-3.5" />
                        Iniciar encendido
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoopStartOn(false)}
                        className={cn(
                          'flex h-9 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors',
                          !loopStartOn
                            ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                            : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                        )}
                      >
                        <Power className="h-3.5 w-3.5" />
                        Iniciar apagado
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* Acción Encender / Apagar para Schedule y Countdown */}
              {mode !== 'loop' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                    Acción a ejecutar
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setActionSwitch('on')}
                      className={cn(
                        'flex h-9 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors',
                        actionSwitch === 'on'
                          ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                          : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                      )}
                    >
                      <Power className="h-3.5 w-3.5" />
                      Encender
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionSwitch('off')}
                      className={cn(
                        'flex h-9 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors',
                        actionSwitch === 'off'
                          ? 'border-[var(--iot-primary)] bg-[var(--iot-primary)] text-white'
                          : 'border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] text-[var(--iot-ink-secondary)]'
                      )}
                    >
                      <Power className="h-3.5 w-3.5" />
                      Apagar
                    </button>
                  </div>
                </div>
              )}

              {/* Selector de canal cuando el interruptor es multicanal */}
              {isMultiChannel && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--iot-ink-secondary)]">
                    Interruptor / canal objetivo
                  </label>
                  <SelectInput
                    value={String(selectedChannel)}
                    onChange={(e) => setSelectedChannel(Number(e.target.value))}
                    className="w-full"
                  >
                    <option value="0">Todos los canales ({channels.length})</option>
                    {channels.map((ch) => (
                      <option key={ch.channelIndex} value={String(ch.channelIndex)}>
                        {ch.name}
                      </option>
                    ))}
                  </SelectInput>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="submit" variant="primary" loading={saving}>
                  {editingId ? 'Guardar cambios' : 'Guardar y sincronizar'}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-[var(--iot-surface-border)] bg-[var(--iot-surface-2)]/40 px-5 py-3 text-[11px] text-[var(--iot-ink-tertiary)]">
          <span>Ejecución autónoma en el relé con persistencia NVS y nube</span>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cerrar
          </Button>
        </footer>
      </div>
    </div>
  );
};

