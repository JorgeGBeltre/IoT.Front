import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus
} from 'lucide-react';
import { DeviceTimerItem } from '../services/api';
import { SwitchChannel } from '../shared/mappers/switchChannelMapper';
import { Switch, cn } from '../shared/ui';

export type SwitchAutomationMode = 'schedule' | 'countdown' | 'loop';

interface SwitchAutomationModalProps {
  mode: SwitchAutomationMode;
  timers: DeviceTimerItem[];
  channels: SwitchChannel[];
  onSave: (nextTimers: DeviceTimerItem[]) => Promise<void>;
  onClose: () => void;
}

const WEEKDAY_ITEMS = [
  { bit: 0, short: 'D', full: 'Domingo' },
  { bit: 1, short: 'L', full: 'Lunes' },
  { bit: 2, short: 'M', full: 'Martes' },
  { bit: 3, short: 'X', full: 'Miércoles' },
  { bit: 4, short: 'J', full: 'Jueves' },
  { bit: 5, short: 'V', full: 'Viernes' },
  { bit: 6, short: 'S', full: 'Sábado' }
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
    .map((w) => w.full.slice(0, 3))
    .join(', ');
}

function pad2(val: number): string {
  return String(Math.max(0, Math.floor(val))).padStart(2, '0');
}

function formatStartDateTimeLocal(epochSec?: number | null): string {
  const dt = epochSec && epochSec > 1000000000 ? new Date(epochSec * 1000) : new Date();
  const y = dt.getFullYear();
  const m = pad2(dt.getMonth() + 1);
  const d = pad2(dt.getDate());
  const hh = pad2(dt.getHours());
  const mm = pad2(dt.getMinutes());
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function makeTimerId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36).slice(-5)}_${rand}`.slice(0, 22);
}

/**
 * Columna de rueda vertical estilo tambor (5 filas visibles: -2, -1, 0 seleccionada, +1, +2)
 * Soporta giro de rueda del ratón y clic directo en cualquier fila vecina.
 */
const DrumWheelColumn: React.FC<{
  itemCount: number;
  selectedIndex: number;
  labelBuilder: (index: number) => string;
  onChange: (nextIndex: number) => void;
}> = ({ itemCount, selectedIndex, labelBuilder, onChange }) => {
  const offsets = [-2, -1, 0, 1, 2];

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 1 : -1;
    const next = Math.max(0, Math.min(itemCount - 1, selectedIndex + delta));
    if (next !== selectedIndex) {
      onChange(next);
    }
  };

  return (
    <div
      onWheel={handleWheel}
      className="flex flex-1 flex-col items-center justify-center py-2 select-none"
    >
      {offsets.map((offset) => {
        const idx = selectedIndex + offset;
        const inBounds = idx >= 0 && idx < itemCount;
        const isCenter = offset === 0;
        const isOuter = Math.abs(offset) === 2;

        return (
          <button
            key={offset}
            type="button"
            disabled={!inBounds}
            onClick={() => {
              if (inBounds) onChange(idx);
            }}
            className={cn(
              'flex h-9 w-full items-center justify-center transition-all focus:outline-none',
              !inBounds && 'pointer-events-none opacity-0',
              isCenter
                ? 'text-[17px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]'
                : isOuter
                ? 'text-[14px] font-normal text-[#B6BBC2] dark:text-white/30'
                : 'text-[15px] font-normal text-[#9AA0A6] dark:text-white/50 hover:text-[#5A6068]'
            )}
          >
            {inBounds ? labelBuilder(idx) : ''}
          </button>
        );
      })}
    </div>
  );
};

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

  const initialExisting = modeTimers[0] ?? null;
  const initialLocalSchedule =
    initialExisting?.type === 'repeat'
      ? utcScheduleToLocal(
          initialExisting.hour ?? 7,
          initialExisting.minute ?? 0,
          initialExisting.weekdays ?? 0x7f
        )
      : null;

  const nowSecInit = Math.floor(Date.now() / 1000);
  const initialRemSec =
    initialExisting?.type === 'once' && (initialExisting.at ?? 0) > nowSecInit
      ? (initialExisting.at ?? nowSecInit + 1800) - nowSecInit
      : 30 * 60;

  const initialLoopOnSec =
    initialExisting?.type === 'duration' ? Math.max(60, initialExisting.onDurationSec ?? 1800) : 1800;

  const [editingId, setEditingId] = useState<string | null>(initialExisting?.id ?? null);
  const [isEditingForm, setIsEditingForm] = useState<boolean>(mode !== 'schedule' || modeTimers.length === 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Shared action & channel
  const [actionSwitch, setActionSwitch] = useState<'on' | 'off'>(
    initialExisting
      ? (initialExisting.do?.switch ?? initialExisting.startDo?.switch) === 'off'
        ? 'off'
        : 'on'
      : mode === 'schedule'
      ? 'off'
      : 'on'
  );
  const [selectedChannel, setSelectedChannel] = useState<number>(
    initialExisting?.channel ?? (isMultiChannel ? 0 : 1)
  );
  const [showActionPicker, setShowActionPicker] = useState(false);

  // Schedule ('repeat') fields
  const [schHour, setSchHour] = useState<number>(initialLocalSchedule?.hourLocal ?? 7);
  const [schMinute, setSchMinute] = useState<number>(initialLocalSchedule?.minuteLocal ?? 0);
  const [weekdaysMask, setWeekdaysMask] = useState<number>(
    initialLocalSchedule?.weekdaysLocal ?? 0x7f
  );
  const [showRepeatPicker, setShowRepeatPicker] = useState(false);

  // Timer ('once') fields
  const [cdHours, setCdHours] = useState<number>(
    Math.min(23, Math.floor(initialRemSec / 3600))
  );
  const [cdMinutes, setCdMinutes] = useState<number>(
    Math.max(
      Math.floor(initialRemSec / 3600) === 0 ? 1 : 0,
      Math.min(59, Math.floor((initialRemSec % 3600) / 60))
    )
  );

  // Loop Timer ('duration') fields
  const [loopMethod, setLoopMethod] = useState<'Repeat' | 'Alternate'>('Repeat');
  const [loopStartDateTime, setLoopStartDateTime] = useState<string>(
    formatStartDateTimeLocal(initialExisting?.startAt)
  );
  const [ editingStartDateTime, setEditingStartDateTime] = useState(false);
  const [loopHours, setLoopHours] = useState<number>(
    Math.min(23, Math.floor(initialLoopOnSec / 3600))
  );
  const [loopMinutes, setLoopMinutes] = useState<number>(
    Math.max(
      Math.floor(initialLoopOnSec / 3600) === 0 ? 1 : 0,
      Math.min(59, Math.floor((initialLoopOnSec % 3600) / 60))
    )
  );
  const [showLoopDurationWheel, setShowLoopDurationWheel] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(
    initialExisting?.type === 'duration' ? initialExisting.enabled : false
  );

  const headerTitle =
    mode === 'schedule'
      ? 'Programación'
      : mode === 'countdown'
      ? 'Temporizador'
      : 'Temporizador cíclico';

  const loadItemIntoForm = (item: DeviceTimerItem) => {
    setIsEditingForm(true);
    setEditingId(item.id);
    setError('');
    setStatusMsg('');
    setSelectedChannel(isMultiChannel ? item.channel : item.channel || 1);
    if (item.type === 'repeat') {
      const local = utcScheduleToLocal(item.hour ?? 7, item.minute ?? 0, item.weekdays ?? 0x7f);
      setSchHour(local.hourLocal);
      setSchMinute(local.minuteLocal);
      setWeekdaysMask(local.weekdaysLocal);
      setActionSwitch(item.do?.switch === 'off' ? 'off' : 'on');
    } else if (item.type === 'once') {
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = Math.max(60, (item.at ?? nowSec + 1800) - nowSec);
      setCdHours(Math.min(23, Math.floor(rem / 3600)));
      setCdMinutes(Math.min(59, Math.floor((rem % 3600) / 60)));
      setActionSwitch(item.do?.switch === 'off' ? 'off' : 'on');
    } else if (item.type === 'duration') {
      const onSec = Math.max(60, item.onDurationSec ?? 1800);
      setLoopHours(Math.min(23, Math.floor(onSec / 3600)));
      setLoopMinutes(Math.min(59, Math.floor((onSec % 3600) / 60)));
      setLoopStartDateTime(formatStartDateTimeLocal(item.startAt));
      setActionSwitch(item.startDo?.switch === 'off' ? 'off' : 'on');
      setLoopEnabled(item.enabled);
    }
  };

  const resetForNew = () => {
    setIsEditingForm(true);
    setEditingId(null);
    setError('');
    setStatusMsg('');
    if (mode === 'schedule') {
      setSchHour(7);
      setSchMinute(0);
      setWeekdaysMask(0x7f);
      setActionSwitch('off');
    } else if (mode === 'countdown') {
      setCdHours(0);
      setCdMinutes(30);
      setActionSwitch('on');
    } else {
      setLoopHours(0);
      setLoopMinutes(30);
      setLoopStartDateTime(formatStartDateTimeLocal());
      setActionSwitch('on');
      setLoopEnabled(true);
    }
  };

  const handlePersistList = async (nextTimers: DeviceTimerItem[], feedback: string) => {
    setSaving(true);
    setError('');
    setStatusMsg('');
    try {
      await onSave(nextTimers);
      setStatusMsg(feedback);
    } catch (e) {
      setError((e as Error).message || 'No se pudo sincronizar la programación con el dispositivo.');
      throw e;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEntry = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');

    if (!editingId && timers.length >= 8) {
      setError('El dispositivo admite hasta 8 temporizadores combinados.');
      return;
    }

    let built: DeviceTimerItem;

    if (mode === 'schedule') {
      const utc = localScheduleToUtc(schHour, schMinute, weekdaysMask);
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
      const totalSeconds = cdHours * 3600 + cdMinutes * 60;
      if (totalSeconds < 60) {
        setError('Selecciona una duración de al menos 1 minuto.');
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
      const onSec = Math.max(60, loopHours * 3600 + loopMinutes * 60);
      const offSec = onSec;
      const parsedStart = Date.parse(loopStartDateTime.replace(' ', 'T'));
      const startEpoch = Number.isFinite(parsedStart)
        ? Math.floor(parsedStart / 1000)
        : Math.floor(Date.now() / 1000);
      built = {
        id: editingId || makeTimerId('loop'),
        enabled: loopEnabled,
        type: 'duration',
        channel: isMultiChannel ? selectedChannel : 1,
        startAt: startEpoch,
        periodSec: onSec + offSec,
        onDurationSec: onSec,
        startDo: { switch: actionSwitch },
        endDo: { switch: actionSwitch === 'on' ? 'off' : 'on' }
      };
    }

    const exists = timers.some((t) => t.id === built.id);
    const nextTimers = exists
      ? timers.map((t) => (t.id === built.id ? built : t))
      : [...timers, built];

    try {
      await handlePersistList(nextTimers, 'Guardado y sincronizado.');
      setEditingId(built.id);
      if (mode === 'schedule') setIsEditingForm(false);
    } catch {
      // Error ya mostrado en pantalla
    }
  };

  const handleDeleteCurrent = async () => {
    const idToDelete = editingId ?? modeTimers[0]?.id;
    if (!idToDelete) {
      onClose();
      return;
    }
    const nextTimers = timers.filter((t) => t.id !== idToDelete);
    await handlePersistList(nextTimers, 'Eliminado correctamente.').catch(() => undefined);
    resetForNew();
    if (mode === 'schedule') setIsEditingForm(false);
  };

  const handleToggleItemEnabled = async (item: DeviceTimerItem, nextEnabled: boolean) => {
    const nowSec = Math.floor(Date.now() / 1000);
    const updated: DeviceTimerItem =
      item.type === 'once' && nextEnabled && (item.at ?? 0) <= nowSec
        ? { ...item, enabled: true, at: nowSec + 30 * 60 }
        : { ...item, enabled: nextEnabled };
    const nextTimers = timers.map((t) => (t.id === item.id ? updated : t));
    await handlePersistList(nextTimers, 'Estado actualizado.').catch(() => undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-automation-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--iot-surface-border)] bg-[#F4F5F7] dark:bg-[var(--iot-surface)] text-[#1A1D21] dark:text-[var(--iot-ink-primary)] shadow-2xl">
        {/* Sub-vista dedicada: Acción (Switch: ON | OFF) */}
        {showActionPicker ? (
          <>
            <header className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <button
                type="button"
                onClick={() => setShowActionPicker(false)}
                className="rounded-lg p-1 text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                aria-label="Volver"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="text-[16.5px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Acción
              </h2>
              <button
                type="button"
                onClick={() => setShowActionPicker(false)}
                className="px-1.5 py-0.5 text-[15px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF]"
              >
                Guardar
              </button>
            </header>
            <div className="py-3 pb-10">
              <div className="bg-white dark:bg-[var(--iot-surface-1)] px-5 pt-4 pb-6">
                <div className="text-[15px] font-normal text-[#333333] dark:text-[var(--iot-ink-primary)]">
                  Interruptor
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3.5">
                  {(['on', 'off'] as const).map((st) => {
                    const active = actionSwitch === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setActionSwitch(st)}
                        className="flex h-[74px] items-center justify-center gap-2 rounded-[10px] bg-[#F8F9FB] dark:bg-[var(--iot-surface-2)] text-[15px] transition-colors"
                      >
                        {active && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#3598FF] text-white">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        )}
                        <span
                          className={cn(
                            active
                              ? 'font-medium text-[#3598FF]'
                              : 'font-normal text-[#333333] dark:text-[var(--iot-ink-primary)]'
                          )}
                        >
                          {st.toUpperCase()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : showRepeatPicker ? (
          /* Sub-vista dedicada: Repetir (Sun..Sat / Dom..Sáb checklist) */
          <>
            <header className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <button
                type="button"
                onClick={() => setShowRepeatPicker(false)}
                className="rounded-lg p-1 text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                aria-label="Volver"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="text-[16.5px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Repetir
              </h2>
              <button
                type="button"
                onClick={() => setShowRepeatPicker(false)}
                className="px-1.5 py-0.5 text-[15px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF]"
              >
                Guardar
              </button>
            </header>
            <div className="py-3 pb-8">
              <div className="divide-y divide-[#F1F3F5] dark:divide-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)]">
                {WEEKDAY_ITEMS.map((day) => {
                  const active = (weekdaysMask & (1 << day.bit)) !== 0;
                  return (
                    <button
                      key={day.bit}
                      type="button"
                      onClick={() => setWeekdaysMask((prev) => prev ^ (1 << day.bit))}
                      className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-black/[0.015] dark:hover:bg-white/[0.02]"
                    >
                      <span className="text-[15px] font-normal text-[#1F2937] dark:text-[var(--iot-ink-primary)]">
                        {day.full.slice(0, 3)}
                      </span>
                      {active && <Check className="h-4 w-4 text-[#3598FF]" strokeWidth={2.3} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : mode === 'schedule' && modeTimers.length > 0 && !isEditingForm ? (
          /* Vista de lista de Programación (Schedule) cuando hay >= 1 horarios configurados */
          <>
            <header className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg p-1 text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                aria-label="Volver"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <h2 className="text-[16.5px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                Programación
              </h2>
              <button
                type="button"
                disabled={saving || timers.length >= 8}
                onClick={resetForNew}
                title="Nuevo horario"
                className="rounded-lg p-1 text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40"
              >
                <Plus className="h-5 w-5" />
              </button>
            </header>
            <div className="flex-1 overflow-y-auto space-y-2.5 py-3 pb-8">
              {modeTimers.map((item) => {
                const local = utcScheduleToLocal(
                  item.hour ?? 7,
                  item.minute ?? 0,
                  item.weekdays ?? 0x7f
                );
                const timeStr = `${pad2(local.hourLocal)}:${pad2(local.minuteLocal)}`;
                const actStr = (item.do?.switch ?? 'off').toUpperCase();
                const repStr = formatWeekdaysLabel(local.weekdaysLocal);
                return (
                  <div
                    key={item.id}
                    onClick={() => loadItemIntoForm(item)}
                    className="flex cursor-pointer items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-4 transition-colors hover:bg-black/[0.015]"
                  >
                    <div>
                      <div className="text-[30px] font-normal leading-tight tracking-tight text-[#333333] dark:text-[var(--iot-ink-primary)]">
                        {timeStr}
                      </div>
                      <div className="mt-1 text-[13px] text-[#8C9198]">
                        {actStr}  {repStr}
                      </div>
                    </div>
                    <div onClick={(ev) => ev.stopPropagation()}>
                      <Switch
                        checked={item.enabled}
                        disabled={saving}
                        onChange={(next) => handleToggleItemEnabled(item, next)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
        {/* Header blanco limpio: `<-`, título centrado, `Guardar` a la derecha */}
        <header className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-4 py-3.5 border-b border-black/5 dark:border-[var(--iot-surface-border)]">
          <button
            type="button"
            onClick={() => {
              if (mode === 'schedule' && modeTimers.length > 0 && isEditingForm) {
                setIsEditingForm(false);
              } else {
                onClose();
              }
            }}
            disabled={saving}
            className="rounded-lg p-1 text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Volver"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <h2
            id="switch-automation-title"
            className="text-[16px] font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]"
          >
            {headerTitle}
          </h2>

          <div className="flex items-center gap-1.5">
            {modeTimers.length > 0 && timers.length < 8 && (
              <button
                type="button"
                onClick={resetForNew}
                title="Nuevo"
                className="rounded-lg p-1 text-[#5A6068] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveEntry()}
              className="px-1.5 py-0.5 text-[14.5px] font-medium text-[#1A1D21] dark:text-[var(--iot-ink-primary)] hover:text-[#3598FF] disabled:opacity-50"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </header>

        {/* Cuerpo sobre lienzo #F4F5F7 con bloques blancos separados */}
        <div className="flex-1 overflow-y-auto space-y-2.5 py-2.5">
          {error && (
            <div className="mx-4 flex items-center gap-2 rounded-xl border border-[var(--iot-danger)]/30 bg-[var(--iot-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--iot-danger)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {statusMsg && !error && (
            <div className="mx-4 flex items-center gap-2 rounded-xl border border-[var(--iot-success)]/30 bg-[var(--iot-success-soft)] px-3.5 py-2 text-xs text-[var(--iot-success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* MODO SCHEDULE (Screenshot 3): Rueda 2 columnas (`07 h` | `00 min`) + Repeat + Add action + Delete */}
          {mode === 'schedule' && (
            <>
              <div className="flex items-center justify-around bg-white dark:bg-[var(--iot-surface-1)] px-6 py-3">
                <DrumWheelColumn
                  itemCount={24}
                  selectedIndex={schHour}
                  labelBuilder={(idx) => `${pad2(idx)} h`}
                  onChange={setSchHour}
                />
                <DrumWheelColumn
                  itemCount={60}
                  selectedIndex={schMinute}
                  labelBuilder={(idx) => `${pad2(idx)} min`}
                  onChange={setSchMinute}
                />
              </div>

              {/* Fila blanca: Repetir (Repeat -> Everyday >) */}
              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setShowRepeatPicker((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Repetir
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{formatWeekdaysLabel(weekdaysMask)}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {showRepeatPicker && (
                  <div className="border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-5 py-3.5 space-y-3">
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {[
                        { label: 'Una sola vez', mask: 0 },
                        { label: 'Todos los días', mask: 0x7f },
                        { label: 'Lun a Vie', mask: 0x3e },
                        { label: 'Fin de semana', mask: 0x41 }
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setWeekdaysMask(p.mask)}
                          className={cn(
                            'rounded-full px-3 py-1 font-medium transition-colors',
                            weekdaysMask === p.mask
                              ? 'bg-[#3598FF] text-white'
                              : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#5A6068]'
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAY_ITEMS.map((day) => {
                        const active = (weekdaysMask & (1 << day.bit)) !== 0;
                        return (
                          <button
                            key={day.bit}
                            type="button"
                            onClick={() => setWeekdaysMask((prev) => prev ^ (1 << day.bit))}
                            className={cn(
                              'flex h-8 items-center justify-center rounded-lg text-xs font-semibold transition-colors',
                              active
                                ? 'bg-[#3598FF] text-white'
                                : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#5A6068]'
                            )}
                            title={day.full}
                          >
                            {day.short}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Fila blanca: Añadir acción (Add action -> OFF > / ON >) */}
              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setShowActionPicker((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Añadir acción
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{actionSwitch.toUpperCase()}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {showActionPicker && (
                  <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-5">
                    {(['on', 'off'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setActionSwitch(st);
                          setShowActionPicker(false);
                        }}
                        className="flex w-full items-center justify-between py-3 text-left text-xs font-medium"
                      >
                        <span>{st === 'on' ? 'ON (Encender)' : 'OFF (Apagar)'}</span>
                        {actionSwitch === st && <Check className="h-4 w-4 text-[#3598FF]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* MODO TIMER (Screenshot 2): Rueda 2 columnas (`00 h` | `30 Minute`) + Add action (`ON >`) */}
          {mode === 'countdown' && (
            <>
              <div className="flex items-center justify-around bg-white dark:bg-[var(--iot-surface-1)] px-6 py-3">
                <DrumWheelColumn
                  itemCount={24}
                  selectedIndex={cdHours}
                  labelBuilder={(idx) => `${pad2(idx)} h`}
                  onChange={setCdHours}
                />
                <DrumWheelColumn
                  itemCount={60}
                  selectedIndex={cdMinutes}
                  labelBuilder={(idx) => `${pad2(idx)} Minute`}
                  onChange={setCdMinutes}
                />
              </div>

              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setShowActionPicker((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Añadir acción
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{actionSwitch.toUpperCase()}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>

                {showActionPicker && (
                  <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-5">
                    {(['on', 'off'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setActionSwitch(st);
                          setShowActionPicker(false);
                        }}
                        className="flex w-full items-center justify-between py-3 text-left text-xs font-medium"
                      >
                        <span>{st === 'on' ? 'ON (Encender)' : 'OFF (Apagar)'}</span>
                        {actionSwitch === st && <Check className="h-4 w-4 text-[#3598FF]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* MODO LOOP TIMER (Screenshot 1): 5 tarjetas blancas separadas */}
          {mode === 'loop' && (
            <>
              {/* 1. Loop method -> Repeat > */}
              <button
                type="button"
                onClick={() =>
                  setLoopMethod((prev) => (prev === 'Repeat' ? 'Alternate' : 'Repeat'))
                }
                className="flex w-full items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-4 text-left"
              >
                <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Método de ciclo
                </span>
                <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                  <span>{loopMethod === 'Repeat' ? 'Repetir' : 'Alternar'}</span>
                  <ChevronRight className="h-4 w-4 opacity-70" />
                </span>
              </button>

              {/* 2. Start Time -> 2026-11-07 04:14 > */}
              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setEditingStartDateTime((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Hora de inicio
                  </span>
                  <span className="inline-flex items-center gap-1 iot-tabnum text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{loopStartDateTime}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>
                {editingStartDateTime && (
                  <div className="border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-5 py-3">
                    <input
                      type="text"
                      value={loopStartDateTime}
                      onChange={(e) => setLoopStartDateTime(e.target.value)}
                      placeholder="YYYY-MM-DD HH:mm"
                      className="w-full rounded-lg border border-[#E2E5EA] dark:border-[var(--iot-surface-border)] bg-[#F7F8FA] dark:bg-[var(--iot-surface-2)] px-3 py-2 text-xs iot-mono"
                    />
                  </div>
                )}
              </div>

              {/* 3. Repeat -> 0h30Minute > */}
              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setShowLoopDurationWheel((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Repetir
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>
                      {loopHours}h{loopMinutes}Minute
                    </span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>
                {showLoopDurationWheel && (
                  <div className="flex items-center justify-around border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-6 py-2">
                    <DrumWheelColumn
                      itemCount={24}
                      selectedIndex={loopHours}
                      labelBuilder={(idx) => `${pad2(idx)} h`}
                      onChange={setLoopHours}
                    />
                    <DrumWheelColumn
                      itemCount={60}
                      selectedIndex={loopMinutes}
                      labelBuilder={(idx) => `${pad2(idx)} Minute`}
                      onChange={setLoopMinutes}
                    />
                  </div>
                )}
              </div>

              {/* 4. Add action -> ON > */}
              <div className="bg-white dark:bg-[var(--iot-surface-1)]">
                <button
                  type="button"
                  onClick={() => setShowActionPicker((v) => !v)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left"
                >
                  <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                    Añadir acción
                  </span>
                  <span className="inline-flex items-center gap-1 text-[13.5px] text-[#8C9198] dark:text-[var(--iot-ink-secondary)]">
                    <span>{actionSwitch.toUpperCase()}</span>
                    <ChevronRight className="h-4 w-4 opacity-70" />
                  </span>
                </button>
                {showActionPicker && (
                  <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] border-t border-[#EEEEEE] dark:border-[var(--iot-surface-border)] px-5">
                    {(['on', 'off'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setActionSwitch(st);
                          setShowActionPicker(false);
                        }}
                        className="flex w-full items-center justify-between py-3 text-left text-xs font-medium"
                      >
                        <span>{st === 'on' ? 'ON (Encender)' : 'OFF (Apagar)'}</span>
                        {actionSwitch === st && <Check className="h-4 w-4 text-[#3598FF]" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 5. Enable -> Switch toggle */}
              <div className="flex items-center justify-between bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5">
                <span className="text-[14.5px] font-normal text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                  Habilitar
                </span>
                <Switch checked={loopEnabled} onChange={() => setLoopEnabled((v) => !v)} />
              </div>
            </>
          )}

          {/* Selector de canal en equipos multicanal */}
          {isMultiChannel && (
            <div className="bg-white dark:bg-[var(--iot-surface-1)] px-5 py-3.5">
              <span className="mb-2 block text-xs font-medium text-[#8C9198]">Canal objetivo</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedChannel(0)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium',
                    selectedChannel === 0
                      ? 'bg-[#3598FF] text-white'
                      : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#5A6068]'
                  )}
                >
                  Todos
                </button>
                {channels.map((ch) => (
                  <button
                    key={ch.channelIndex}
                    type="button"
                    onClick={() => setSelectedChannel(ch.channelIndex)}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium',
                      selectedChannel === ch.channelIndex
                        ? 'bg-[#3598FF] text-white'
                        : 'bg-[#F4F5F7] dark:bg-[var(--iot-surface-2)] text-[#5A6068]'
                    )}
                  >
                    {ch.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Lista compacta de elementos guardados en este modo */}
          {modeTimers.length > 0 && (
            <div className="pt-2">
              <div className="px-5 pb-1.5 text-[11.5px] font-medium text-[#8C9198]">
                Guardados ({modeTimers.length})
              </div>
              <div className="divide-y divide-[#EEEEEE] dark:divide-[var(--iot-surface-border)] bg-white dark:bg-[var(--iot-surface-1)]">
                {modeTimers.map((item) => {
                  const isSelected = editingId === item.id;
                  const local =
                    item.type === 'repeat'
                      ? utcScheduleToLocal(item.hour ?? 7, item.minute ?? 0, item.weekdays ?? 0x7f)
                      : null;
                  const titleText =
                    item.type === 'repeat' && local
                      ? `${pad2(local.hourLocal)}:${pad2(local.minuteLocal)}`
                      : item.type === 'once'
                      ? `${Math.max(1, Math.round(((item.at ?? nowSecInit) - nowSecInit) / 60))} min`
                      : `${Math.floor((item.onDurationSec ?? 1800) / 3600)}h${Math.floor(((item.onDurationSec ?? 1800) % 3600) / 60)}Minute`;
                  const subText =
                    item.type === 'repeat' && local
                      ? formatWeekdaysLabel(local.weekdaysLocal)
                      : item.type === 'once'
                      ? 'Cuenta regresiva'
                      : 'Ciclo continuo';
                  const actText = (
                    item.do?.switch ??
                    item.startDo?.switch ??
                    'on'
                  ).toUpperCase();

                  return (
                    <div
                      key={item.id}
                      onClick={() => loadItemIntoForm(item)}
                      className={cn(
                        'flex cursor-pointer items-center justify-between px-5 py-3 transition-colors hover:bg-black/[0.015]',
                        isSelected && 'bg-[#3598FF]/[0.04]'
                      )}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="iot-tabnum text-sm font-semibold text-[#1A1D21] dark:text-[var(--iot-ink-primary)]">
                            {titleText}
                          </span>
                          <span className="text-xs font-semibold text-[#3598FF]">{actText}</span>
                        </div>
                        <span className="text-[11.5px] text-[#8C9198]">{subText}</span>
                      </div>
                      <div onClick={(ev) => ev.stopPropagation()}>
                        <Switch
                          size="sm"
                          checked={item.enabled}
                          disabled={saving}
                          onChange={(next) => handleToggleItemEnabled(item, next)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

              {/* Botón inferior de ancho completo con texto rojo centrado: Delete / Eliminar */}
              <div className="pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteCurrent}
                  className="flex w-full items-center justify-center bg-white dark:bg-[var(--iot-surface-1)] py-4 text-[15px] font-normal text-[#E53935] transition-colors hover:bg-[#FFF5F5] dark:hover:bg-red-500/10"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
