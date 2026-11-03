import { create } from 'zustand';
import { Device } from '../../types';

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
}

export const useDeviceStore = create<DeviceState>((set) => ({
  devices: [],
  selectedDeviceId: null,
  isLoading: false,
  error: null,

  setDevices: (devices) => set({ devices, error: null }),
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


  updateDeviceMetrics: (deviceId, metrics) => set((state) => ({
    devices: state.devices.map((dev) =>
      dev.id === deviceId || dev.chipId === deviceId
        ? {
            ...dev,
            latestMetrics: { ...dev.latestMetrics, ...metrics },
            operationalStatus: 'Online',
            lastCommunication: new Date().toISOString()
          }
        : dev
    )
  })),

  updateDeviceStatus: (deviceId, status) => set((state) => ({
    devices: state.devices.map((dev) =>
      dev.id === deviceId || dev.chipId === deviceId
        ? { ...dev, operationalStatus: status }
        : dev
    )
  }))
}));
