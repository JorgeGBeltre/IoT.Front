import { create } from 'zustand';
import { Device } from '../../types';

function extractStateVersion(metrics?: Record<string, unknown> | null): number {
  if (!metrics) return 0;
  const raw = metrics.state_version ?? metrics.stateVersion;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

interface DeviceState {
  devices: Device[];
  selectedDeviceId: string | null;
  isLoading: boolean;
  error: string | null;

  setDevices: (devices: Device[]) => void;
  addDevice: (device: Device) => void;
  patchDevice: (deviceId: string, patch: Partial<Device>) => void;
  removeDevice: (deviceId: string) => void;
  selectDevice: (deviceId: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  updateDeviceMetrics: (deviceId: string, metrics: Record<string, any>) => void;
  updateDeviceStatus: (deviceId: string, status: 'Online' | 'Offline' | 'Error' | 'Degraded') => void;
  clearDevices: () => void;
}

export const useDeviceStore = create<DeviceState>((set) => ({
  devices: [],
  selectedDeviceId: null,
  isLoading: false,
  error: null,

  setDevices: (devices) =>
    set((state) => {
      const prevById = new Map(state.devices.map((d) => [d.id, d]));
      const reconciled = devices.map((incoming) => {
        const prev = prevById.get(incoming.id);
        if (!prev) return incoming;
        const prevVer = extractStateVersion(prev.latestMetrics as Record<string, unknown> | undefined);
        const nextVer = extractStateVersion(incoming.latestMetrics as Record<string, unknown> | undefined);
        if (prevVer > 0 && nextVer < prevVer) {
          return {
            ...incoming,
            latestMetrics: { ...incoming.latestMetrics, ...prev.latestMetrics }
          };
        }
        return incoming;
      });
      return { devices: reconciled, error: null };
    }),
  addDevice: (device) =>
    set((state) => ({
      devices: [device, ...state.devices.filter((d) => d.id !== device.id)],
      selectedDeviceId: device.id
    })),
  patchDevice: (deviceId, patch) =>
    set((state) => ({
      devices: state.devices.map((d) => (d.id === deviceId ? { ...d, ...patch } : d))
    })),
  removeDevice: (deviceId) =>
    set((state) => ({
      devices: state.devices.filter((d) => d.id !== deviceId),
      selectedDeviceId: state.selectedDeviceId === deviceId ? null : state.selectedDeviceId
    })),
  selectDevice: (selectedDeviceId) => set({ selectedDeviceId }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  updateDeviceMetrics: (deviceId, metrics) =>
    set((state) => ({
      devices: state.devices.map((dev) => {
        if (dev.id !== deviceId && dev.chipId !== deviceId) {
          return dev;
        }
        const prevVer = extractStateVersion(dev.latestMetrics as Record<string, unknown> | undefined);
        const incomingVer = extractStateVersion(metrics);
        if (incomingVer > 0 && prevVer > 0 && incomingVer < prevVer && !(incomingVer <= 1 && prevVer > 2)) {
          return dev;
        }
        return {
          ...dev,
          latestMetrics: { ...dev.latestMetrics, ...metrics },
          operationalStatus: 'Online',
          lastCommunication: new Date().toISOString()
        };
      })
    })),

  updateDeviceStatus: (deviceId, status) =>
    set((state) => ({
      devices: state.devices.map((dev) =>
        dev.id === deviceId || dev.chipId === deviceId
          ? { ...dev, operationalStatus: status }
          : dev
      )
    })),

  clearDevices: () =>
    set({
      devices: [],
      selectedDeviceId: null,
      isLoading: false,
      error: null
    })
}));
