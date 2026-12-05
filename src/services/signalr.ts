import * as signalR from '@microsoft/signalr';
import { LivePosition } from '../types';
import { useRealtimeStore } from '../shared/store/realtimeStore';
import { useDeviceStore } from '../shared/store/deviceStore';
import { useAuthStore, extractJwtTenantId } from '../shared/store/authStore';

export interface OtaProgressEvent {
  deviceId?: string;
  chipId: string;
  version?: string;
  currentChunk: number;
  lastChunkSent: number;
  totalChunks: number;
  percentage: number;
  status: string;
  completed: boolean;
  errorMessage?: string | null;
  timestamp?: string;
}

export interface CommandStatusEvent {
  commandId: string;
  deviceId?: string;
  status: string;
  resultJson?: string;
  deliveredAt?: string;
  confirmedAt?: string;
  timestamp?: string;
}

export class SignalRService {
  private connection: signalR.HubConnection | null = null;
  private connectedTenantId: string | null = null;
  private onPositionCallbacks: ((position: LivePosition) => void)[] = [];
  private onTelemetryCallbacks: ((data: { deviceId: string; chipId: string; metrics: Record<string, number> }) => void)[] = [];
  private onAlertCallbacks: ((alert: { deviceId: string; alertType: string; message: string }) => void)[] = [];
  private onCommandCallbacks: ((data: CommandStatusEvent) => void)[] = [];
  private onOtaCallbacks: ((data: OtaProgressEvent) => void)[] = [];
  private onStatusCallbacks: ((isConnected: boolean) => void)[] = [];
  private onDeviceStatusCallbacks: ((data: { deviceId: string; chipId?: string; status: 'Online' | 'Offline' | 'Error' | 'Degraded' | 'Unlinked'; timestamp?: string }) => void)[] = [];

  public isConnected = false;

  public async connect(tenantId?: string) {
    const currentToken = useAuthStore.getState().token || localStorage.getItem('iot_auth_token') || '';
    const jwtTenantId = extractJwtTenantId(currentToken);
    const activeTenantId = jwtTenantId || tenantId || useAuthStore.getState().currentTenantId;
    if (jwtTenantId && useAuthStore.getState().currentTenantId !== jwtTenantId) {
      useAuthStore.getState().setTenantId(jwtTenantId);
    }

    if (
      this.connection &&
      this.connection.state === signalR.HubConnectionState.Connected &&
      this.connectedTenantId === (activeTenantId || null)
    ) {
      return;
    }

    if (this.connection) {
      try {
        await this.connection.stop();
      } catch {
        // Ignorar error al detener conexión previa
      }
    }
    this.connectedTenantId = activeTenantId || null;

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

    // 4. Estados de comandos (Pending -> Sent -> Delivered -> Confirmed -> Failed / TimedOut)
    this.connection.on('CommandStatusUpdated', (data: CommandStatusEvent) => {
      this.onCommandCallbacks.forEach(cb => cb(data));
    });

    // 5. Progreso de OTA Firmware en tiempo real (maneja DeviceOtaProgressUpdated del backend y OtaProgressUpdated legacy)
    const handleOta = (raw: Record<string, unknown>) => {
      const chipId = String(raw.chipId || '');
      const currentChunk = Number(raw.currentChunk ?? raw.lastChunkSent ?? 0);
      const totalChunks = Number(raw.totalChunks ?? 0);
      const status = String(raw.status || '');
      const percentage = Number(raw.percentage ?? (totalChunks > 0 ? Math.round((currentChunk / totalChunks) * 100) : 0));
      const completed = Boolean(raw.completed || status === 'Completed' || percentage >= 100);
      const errorMessage = raw.errorMessage ? String(raw.errorMessage) : null;

      const event: OtaProgressEvent = {
        deviceId: raw.deviceId ? String(raw.deviceId) : undefined,
        chipId,
        version: raw.version ? String(raw.version) : undefined,
        currentChunk,
        lastChunkSent: currentChunk,
        totalChunks,
        percentage,
        status: status || (completed ? 'Completed' : 'InProgress'),
        completed,
        errorMessage,
        timestamp: raw.timestamp ? String(raw.timestamp) : new Date().toISOString()
      };

      this.onOtaCallbacks.forEach(cb => cb(event));
    };

    this.connection.on('DeviceOtaProgressUpdated', handleOta);
    this.connection.on('OtaProgressUpdated', handleOta);

    // 6. Estado operacional, presencia y desvinculación de dispositivos (Online / Offline / Error / Unlinked)
    this.connection.on('DeviceStatusUpdated', (data: { deviceId: string; chipId?: string; status: 'Online' | 'Offline' | 'Error' | 'Degraded' | 'Unlinked'; timestamp?: string }) => {
      if (data?.deviceId && data?.status) {
        if (String(data.status).toLowerCase() === 'unlinked') {
          useDeviceStore.getState().removeDevice(data.deviceId);
        } else {
          useDeviceStore.getState().updateDeviceStatus(data.deviceId, data.status as 'Online' | 'Offline' | 'Error' | 'Degraded');
        }
      }
      this.onDeviceStatusCallbacks.forEach(cb => cb(data));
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
      const latestToken = useAuthStore.getState().token || localStorage.getItem('iot_auth_token') || '';
      const currentTenant =
        extractJwtTenantId(latestToken) ||
        tenantId ||
        useAuthStore.getState().currentTenantId ||
        this.connectedTenantId;
      if (this.connection && currentTenant) {
        this.connectedTenantId = currentTenant;
        await this.connection.invoke('JoinTenantFleet', currentTenant);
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

  public async disconnect(): Promise<void> {
    const active = this.connection;
    this.connection = null;
    this.connectedTenantId = null;
    this.isConnected = false;
    useRealtimeStore.getState().setConnected(false);
    this.notifyStatus(false);
    if (active) {
      try {
        await active.stop();
      } catch {
        // Ignorar errores al cerrar transporte en logout
      }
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

  public onCommandStatusUpdated(callback: (data: CommandStatusEvent) => void) {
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

  public onDeviceStatusUpdated(callback: (data: { deviceId: string; chipId?: string; status: 'Online' | 'Offline' | 'Error' | 'Degraded' | 'Unlinked'; timestamp?: string }) => void) {
    this.onDeviceStatusCallbacks.push(callback);
    return () => {
      this.onDeviceStatusCallbacks = this.onDeviceStatusCallbacks.filter(cb => cb !== callback);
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
