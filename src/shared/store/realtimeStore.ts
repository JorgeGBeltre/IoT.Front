import { create } from 'zustand';
import { LivePosition } from '../../types';

export interface RealtimeAlertItem {
  id: string;
  deviceId: string;
  deviceName?: string;
  alertType: string;
  message: string;
  severity?: 'critical' | 'warning' | 'info';
  timestamp: string;
  read?: boolean;
}

interface RealtimeState {
  isConnected: boolean;
  positions: Record<string, LivePosition>;
  latestTelemetry: Record<string, { metrics: Record<string, number>; receivedAt: string }>;
  alerts: RealtimeAlertItem[];

  setConnected: (connected: boolean) => void;
  updatePosition: (position: LivePosition) => void;
  updateTelemetry: (deviceId: string, chipId: string, metrics: Record<string, number>) => void;
  addAlert: (alert: { deviceId: string; deviceName?: string; alertType: string; message: string; severity?: 'critical' | 'warning' | 'info' }) => void;
  markAlertAsRead: (id: string) => void;
  markAllAlertsAsRead: () => void;
  clearAlerts: () => void;
  resetRealtime: () => void;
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
        timestamp: new Date().toLocaleTimeString(),
        read: false
      },
      ...state.alerts.slice(0, 49) // Mantener últimos 50
    ]
  })),

  markAlertAsRead: (id) => set((state) => ({
    alerts: state.alerts.map((a) => (a.id === id ? { ...a, read: true } : a))
  })),

  markAllAlertsAsRead: () => set((state) => ({
    alerts: state.alerts.map((a) => ({ ...a, read: true }))
  })),

  clearAlerts: () => set({ alerts: [] }),

  resetRealtime: () =>
    set({
      isConnected: false,
      positions: {},
      latestTelemetry: {},
      alerts: []
    })
}));
