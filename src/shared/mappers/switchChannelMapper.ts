export interface SwitchChannel {
  channelIndex: number; // 1-indexed (1, 2, 3, 4)
  key: string;          // e.g. "switch_1"
  name: string;         // e.g. "Canal 1" or "Luz Principal"
  state: boolean;       // true = ON, false = OFF
}

export interface SwitchDeviceLayout {
  isSwitch: boolean;
  channelCount: number;
  channels: SwitchChannel[];
  summaryLabel: string; // e.g. "On", "Off", or "1 On 1 Off" (iHost format)
  allOn: boolean;
  allOff: boolean;
  isMultiChannel: boolean;
}

/**
 * Automapper de canales para dispositivos de conmutación / relés.
 * Detecta automáticamente si el dispositivo es un solo canal (Single Gang)
 * o si tiene 2 o más canales (2-Gang, 3-Gang, 4-Gang).
 */
export interface SwitchDeviceLike {
  id: string;
  chipId?: string;
  name?: string;
  model?: string;
  capabilities?: string[];
  operationalStatus?: string;
  latestMetrics?: Record<string, unknown> | null;
  groupName?: string;
}

export function mapSwitchChannels(
  device: SwitchDeviceLike,
  overriddenStates?: Record<string, boolean>
): SwitchDeviceLayout {
  if (!device) {
    return {
      isSwitch: false,
      channelCount: 0,
      channels: [],
      summaryLabel: 'Off',
      allOn: false,
      allOff: true,
      isMultiChannel: false
    };
  }

  const modelLower = (device.model || '').toLowerCase();
  const nameLower = (device.name || '').toLowerCase();
  const caps = (device.capabilities || []).map((c) => c.toLowerCase());
  const metrics = (device.latestMetrics || {}) as Record<string, unknown>;

  // 1. Detect if it's a switch/relay
  const isSwitch =
    caps.some((c) => c.includes('switch') || c.includes('relay') || c.includes('conmutador') || c.includes('actuator')) ||
    modelLower.includes('relay') ||
    modelLower.includes('switch') ||
    modelLower.includes('minir') ||
    modelLower.includes('dual') ||
    modelLower.includes('4ch') ||
    modelLower.includes('2ch') ||
    modelLower.includes('nspanel') ||
    nameLower.includes('interruptor') ||
    nameLower.includes('bomba') ||
    nameLower.includes('relay');

  if (!isSwitch) {
    return {
      isSwitch: false,
      channelCount: 0,
      channels: [],
      summaryLabel: 'N/A',
      allOn: false,
      allOff: true,
      isMultiChannel: false
    };
  }

  // 2. Automapper: detect channel count (1, 2, 3, 4+)
  let detectedCount = 1;

  // Check metrics keys first
  if (
    metrics.switch_4 !== undefined ||
    metrics.channel_4 !== undefined ||
    metrics.relay_4 !== undefined
  ) {
    detectedCount = 4;
  } else if (
    metrics.switch_3 !== undefined ||
    metrics.channel_3 !== undefined ||
    metrics.relay_3 !== undefined
  ) {
    detectedCount = 3;
  } else if (
    metrics.switch_2 !== undefined ||
    metrics.channel_2 !== undefined ||
    metrics.relay_2 !== undefined ||
    metrics.power_2 !== undefined
  ) {
    detectedCount = 2;
  }
  // Check model & name if metrics didn't specify multi-channel
  else if (
    modelLower.includes('4ch') ||
    modelLower.includes('4-gang') ||
    modelLower.includes('4gang') ||
    nameLower.includes('4 canales') ||
    caps.some((c) => c.includes('4ch') || c.includes('4-gang'))
  ) {
    detectedCount = 4;
  } else if (
    modelLower.includes('3ch') ||
    modelLower.includes('3-gang') ||
    modelLower.includes('3gang') ||
    nameLower.includes('3 canales')
  ) {
    detectedCount = 3;
  } else if (
    modelLower.includes('2ch') ||
    modelLower.includes('dual') ||
    modelLower.includes('2-gang') ||
    modelLower.includes('2gang') ||
    modelLower.includes('nspanel') ||
    nameLower.includes('2 canales') ||
    nameLower.includes('doble') ||
    nameLower.includes('dual') ||
    caps.some((c) => c.includes('2ch') || c.includes('dual') || c.includes('2-gang'))
  ) {
    detectedCount = 2;
  }

  // 3. Build channels array and extract states
  const channels: SwitchChannel[] = [];

  for (let i = 1; i <= detectedCount; i++) {
    const overrideKey = `${device.id}_ch${i}`;
    let state = false;

    if (overriddenStates && overriddenStates[overrideKey] !== undefined) {
      state = overriddenStates[overrideKey];
    } else {
      // Lookup state in canonical and legacy relay metric keys
      const chipPrefix = device.chipId ? `${device.chipId}-${String(i).padStart(2, '0')}_state_binary` : '';
      const rawVal =
        metrics[`switch_${i}`] ??
        metrics[`relay_state_${i}`] ??
        metrics[`relay_${i}_state_binary`] ??
        metrics[`device_switch${i}_state_binary`] ??
        (chipPrefix ? metrics[chipPrefix] : undefined) ??
        metrics[`channel_${i}`] ??
        metrics[`relay_${i}`] ??
        metrics[`power_${i}`] ??
        (i === 1
          ? (metrics.relay_state ??
             metrics.relay_state_binary ??
             metrics.state ??
             metrics.power ??
             metrics.power_state)
          : undefined);

      if (typeof rawVal === 'boolean') {
        state = rawVal;
      } else if (typeof rawVal === 'number') {
        state = rawVal > 0;
      } else if (typeof rawVal === 'string') {
        const s = rawVal.toLowerCase();
        state = s === 'on' || s === 'true' || s === '1';
      } else {
        // Sin telemetría explícita de encendido, el estado inicial seguro es apagado (false),
        // nunca asumir encendido sólo porque el equipo esté Online.
        state = false;
      }
    }

    channels.push({
      channelIndex: i,
      key: `channel_${i}`,
      name: detectedCount > 1 ? `Canal ${i}` : 'Interruptor',
      state
    });
  }

  const onCount = channels.filter((c) => c.state).length;
  const offCount = channels.length - onCount;
  const allOn = onCount === channels.length;
  const allOff = onCount === 0;

  // Format summary label (e.g. iHost style: "0 On 2 Off" or single "On" / "Off")
  let summaryLabel = 'Off';
  if (detectedCount === 1) {
    summaryLabel = channels[0].state ? 'On' : 'Off';
  } else {
    summaryLabel = `${onCount} On ${offCount} Off`;
  }

  return {
    isSwitch: true,
    channelCount: detectedCount,
    channels,
    summaryLabel,
    allOn,
    allOff,
    isMultiChannel: detectedCount > 1
  };
}
