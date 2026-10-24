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
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  isConnected: false,
  positions: {},
  latestTelemetry: {},
  alerts: [
    {
      id: 'init-1',
      deviceId: 'dev-glp-01',
      deviceName: 'Sensor Presión GLP #01',
      alertType: 'Presión Crítica Alta',
      message: 'Presión superó los 9.8 bar en el Tanque 1 (Umbral 9.5 bar)',
      severity: 'critical',
      timestamp: 'Hace 4 min',
      read: false
    },
    {
      id: 'init-2',
      deviceId: 'dev-gps-102',
      deviceName: 'Camión Cisterna GLP - 04',
      alertType: 'Salida de Geocerca',
      message: 'Unidad salió del perímetro autorizado "Ruta Norte Troncal"',
      severity: 'warning',
      timestamp: 'Hace 18 min',
      read: false
    },
    {
      id: 'init-3',
      deviceId: 'dev-relay-02',
      deviceName: 'Bomba de Recirculación Salotto',
      alertType: 'Comando Ejecutado',
      message: 'Canal 1 encendido remotamente mediante regla de automatización',
      severity: 'info',
      timestamp: 'Hace 1 hora',
      read: true
    }
  ],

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

  clearAlerts: () => set({ alerts: [] })
}));
