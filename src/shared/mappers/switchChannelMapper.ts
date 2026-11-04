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
  channelCount?: number | null;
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

  // 2. Automapper: detect channel count (1..16 actuators) from explicit metadata, telemetry keys, or model/name
  let detectedCount = 1;

  const parseChannelNum = (val: unknown): number => {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 1 && val <= 16) {
      return Math.round(val);
    }
    if (typeof val === 'string') {
      const parsed = Number.parseInt(val.trim(), 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 16) {
        return parsed;
      }
    }
    return 0;
  };

  detectedCount = Math.max(
    detectedCount,
    parseChannelNum(device.channelCount),
    parseChannelNum(metrics.channel_count),
    parseChannelNum(metrics.devices_count),
    parseChannelNum(metrics.channels)
  );

  // Scan all indexed relay/switch metric keys (1..16)
  for (let i = 1; i <= 16; i++) {
    const chipKey = device.chipId
      ? `${device.chipId}-${String(i).padStart(2, '0')}_state_binary`
      : '';
    if (
      metrics[`switch_${i}`] !== undefined ||
      metrics[`relay_state_${i}`] !== undefined ||
      metrics[`relay_${i}_state_binary`] !== undefined ||
      metrics[`device_switch${i}_state_binary`] !== undefined ||
      (chipKey !== '' && metrics[chipKey] !== undefined) ||
      metrics[`channel_${i}`] !== undefined ||
      metrics[`relay_${i}`] !== undefined ||
      metrics[`power_${i}`] !== undefined
    ) {
      detectedCount = Math.max(detectedCount, i);
    }
  }

  // Fallback to model / name / capability patterns when telemetry hasn't arrived yet
  const combinedDescriptor = `${modelLower} ${nameLower} ${caps.join(' ')}`;
  const explicitGangMatch = combinedDescriptor.match(
    /\b([1-9]|1[0-6])\s*(?:-?\s*(?:ch|canales|gang|relays|switches))\b/i
  );
  if (explicitGangMatch) {
    const matchedCount = Number.parseInt(explicitGangMatch[1], 10);
    if (matchedCount >= 1 && matchedCount <= 16) {
      detectedCount = Math.max(detectedCount, matchedCount);
    }
  } else if (
    modelLower.includes('quad')
  ) {
    detectedCount = Math.max(detectedCount, 4);
  } else if (
    modelLower.includes('triple')
  ) {
    detectedCount = Math.max(detectedCount, 3);
  } else if (
    modelLower.includes('dual') ||
    modelLower.includes('nspanel') ||
    nameLower.includes('doble') ||
    nameLower.includes('dual') ||
    caps.some((c) => c.includes('dual'))
  ) {
    detectedCount = Math.max(detectedCount, 2);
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
