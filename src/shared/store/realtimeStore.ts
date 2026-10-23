import { create } from 'zustand';
import { LivePosition } from '../../types';

interface RealtimeState {
  isConnected: boolean;
  positions: Record<string, LivePosition>;
  latestTelemetry: Record<string, { metrics: Record<string, number>; receivedAt: string }>;
  alerts: Array<{ id: string; deviceId: string; alertType: string; message: string; timestamp: string }>;

  setConnected: (connected: boolean) => void;
  updatePosition: (position: LivePosition) => void;
  updateTelemetry: (deviceId: string, chipId: string, metrics: Record<string, number>) => void;
  addAlert: (alert: { deviceId: string; alertType: string; message: string }) => void;
  clearAlerts: () => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  isConnected: false,
  positions: {},
  latestTelemetry: {},
  alerts: [],

  setConnected: (isConnected) => set({ isConnected }),

  updatePosition: (position) => set((state) => ({
    positions: {
      ...state.positions,
      [position.deviceId]: position
    }
  })),

  updateTelemetry: (deviceId, chipId, metrics) => set((state) => ({
    latestTelemetry: {
      ...state.latestTelemetry,
      [deviceId]: { metrics, receivedAt: new Date().toISOString() },
      [chipId]: { metrics, receivedAt: new Date().toISOString() }
    }
  })),

  addAlert: (alert) => set((state) => ({
    alerts: [
      {
        ...alert,
        id: `alert-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        timestamp: new Date().toLocaleTimeString()
      },
      ...state.alerts.slice(0, 49) // Mantener últimos 50
    ]
  })),

  clearAlerts: () => set({ alerts: [] })
}));
