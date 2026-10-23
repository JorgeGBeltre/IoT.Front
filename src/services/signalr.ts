import * as signalR from '@microsoft/signalr';
import { LivePosition } from '../types';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { useAuthStore } from '../shared/store/authStore';

export interface OtaProgressEvent {
  chipId: string;
  lastChunkSent: number;
  totalChunks: number;
  completed: boolean;
  errorMessage?: string | null;
}

export class SignalRService {
  private connection: signalR.HubConnection | null = null;
  private onPositionCallbacks: ((position: LivePosition) => void)[] = [];
  private onTelemetryCallbacks: ((data: { deviceId: string; chipId: string; metrics: Record<string, number> }) => void)[] = [];
  private onAlertCallbacks: ((alert: { deviceId: string; alertType: string; message: string }) => void)[] = [];
  private onCommandCallbacks: ((data: { commandId: string; status: string; deliveredAt?: string; confirmedAt?: string }) => void)[] = [];
  private onOtaCallbacks: ((data: OtaProgressEvent) => void)[] = [];
  private onStatusCallbacks: ((isConnected: boolean) => void)[] = [];

  public isConnected = false;

  public async connect(tenantId?: string) {
    const activeTenantId = tenantId || useAuthStore.getState().currentTenantId;

    if (this.connection) {
      try {
        await this.connection.stop();
      } catch {
        // Ignorar error al detener conexión previa
      }
    }

    const hubUrl = (import.meta.env.VITE_SIGNALR_URL as string) || '/hubs/fleet';

    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => {
          return useAuthStore.getState().token || localStorage.getItem('iot_auth_token') || '';
        },
        skipNegotiation: false,
        transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    // 1. Posiciones GPS en tiempo real
    this.connection.on('DevicePositionUpdated', (data: LivePosition) => {
      useRealtimeStore.getState().updatePosition(data);
      this.onPositionCallbacks.forEach(cb => cb(data));
    });

    // 2. Telemetría en tiempo real
    this.connection.on('TelemetryReceived', (data: { deviceId: string; chipId: string; metrics: Record<string, number> }) => {
      useRealtimeStore.getState().updateTelemetry(data.deviceId, data.chipId, data.metrics);
      useDeviceStore.getState().updateDeviceMetrics(data.deviceId, data.metrics);
      this.onTelemetryCallbacks.forEach(cb => cb(data));
    });

    // 3. Alertas de dispositivos
    this.connection.on('DeviceAlertReceived', (data: { deviceId: string; alertType: string; message: string }) => {
      useRealtimeStore.getState().addAlert(data);
      this.onAlertCallbacks.forEach(cb => cb(data));
    });

    // 4. Estados de comandos (Pending -> Sent -> Delivered -> Confirmed)
    this.connection.on('CommandStatusUpdated', (data: { commandId: string; status: string; deliveredAt?: string; confirmedAt?: string }) => {
      this.onCommandCallbacks.forEach(cb => cb(data));
    });

    // 5. Progreso de OTA Firmware en tiempo real
    this.connection.on('OtaProgressUpdated', (data: OtaProgressEvent) => {
      this.onOtaCallbacks.forEach(cb => cb(data));
    });

    this.connection.onreconnecting(() => {
      this.isConnected = false;
      useRealtimeStore.getState().setConnected(false);
      this.notifyStatus(false);
    });

    this.connection.onreconnected(async () => {
      this.isConnected = true;
      useRealtimeStore.getState().setConnected(true);
      this.notifyStatus(true);
      if (this.connection && activeTenantId) {
        await this.connection.invoke('JoinTenantFleet', activeTenantId);
      }
    });

    this.connection.onclose(() => {
      this.isConnected = false;
      useRealtimeStore.getState().setConnected(false);
      this.notifyStatus(false);
    });

    try {
      await this.connection.start();
      this.isConnected = true;
      useRealtimeStore.getState().setConnected(true);
      this.notifyStatus(true);
      if (activeTenantId) {
        await this.connection.invoke('JoinTenantFleet', activeTenantId);
      }
      console.log(`[SignalR] Conectado exitosamente con accessTokenFactory al tenant: ${activeTenantId}`);
    } catch {
      console.warn('[SignalR] Conexión en vivo no disponible, activando fallback local.');
      this.isConnected = false;
      useRealtimeStore.getState().setConnected(false);
      this.notifyStatus(false);
    }
  }

  public onPositionUpdated(callback: (position: LivePosition) => void) {
    this.onPositionCallbacks.push(callback);
    return () => {
      this.onPositionCallbacks = this.onPositionCallbacks.filter(cb => cb !== callback);
    };
  }

  public onTelemetryReceived(callback: (data: { deviceId: string; chipId: string; metrics: Record<string, number> }) => void) {
    this.onTelemetryCallbacks.push(callback);
    return () => {
      this.onTelemetryCallbacks = this.onTelemetryCallbacks.filter(cb => cb !== callback);
    };
  }

  public onAlertReceived(callback: (alert: { deviceId: string; alertType: string; message: string }) => void) {
    this.onAlertCallbacks.push(callback);
    return () => {
      this.onAlertCallbacks = this.onAlertCallbacks.filter(cb => cb !== callback);
    };
  }

  public onCommandStatusUpdated(callback: (data: { commandId: string; status: string }) => void) {
    this.onCommandCallbacks.push(callback);
    return () => {
      this.onCommandCallbacks = this.onCommandCallbacks.filter(cb => cb !== callback);
    };
  }

  public onOtaProgressUpdated(callback: (data: OtaProgressEvent) => void) {
    this.onOtaCallbacks.push(callback);
    return () => {
      this.onOtaCallbacks = this.onOtaCallbacks.filter(cb => cb !== callback);
    };
  }

  public onStatusChange(callback: (isConnected: boolean) => void) {
    this.onStatusCallbacks.push(callback);
    callback(this.isConnected);
    return () => {
      this.onStatusCallbacks = this.onStatusCallbacks.filter(cb => cb !== callback);
    };
  }

  private notifyStatus(status: boolean) {
    this.onStatusCallbacks.forEach(cb => cb(status));
  }
}

export const signalRService = new SignalRService();
