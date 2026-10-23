export interface LivePosition {
  deviceId: string;
  chipId: string;
  name?: string;
  latitude: number;
  longitude: number;
  speed?: number | null;
  speedKph?: number | null;
  heading?: number | null;
  altitudeM?: number | null;
  satellites?: number | null;
  recordedAt: string;
  receivedAt?: string;
}

export interface UserProfile {
  id?: string;
  username?: string;
  email: string;
  fullName?: string;
  role?: string;
  tenantId?: string;
}

export interface Device {
  id: string;
  tenantId: string;
  chipId: string;
  macAddress: string;
  name: string;
  model: string;
  manufacturer: string;
  adminStatus: string;
  operationalStatus: 'Online' | 'Offline' | 'Moving' | 'Idle' | 'InAlert' | 'Maintenance' | 'Error' | 'Degraded';
  lastSeenAt?: string | null;
  lastCommunication?: string | null;
  createdAt: string;
  capabilities: string[];
  groupName?: string;
  latestPosition?: LivePosition | null;
  latestMetrics?: Record<string, number | boolean> | null;
}

export interface Tenant {
  id: string;
  name: string;
  code: string;
  description: string;
}

export interface HistoricalPosition {
  recordedAt: string;
  latitude: number;
  longitude: number;
  speedKph?: number | null;
  heading?: number | null;
  altitudeM?: number | null;
  satellites?: number | null;
  isValid: boolean;
  source?: string;
  messageId?: string | null;
}

export interface HistoricalTelemetry {
  recordedAt: string;
  metrics: Record<string, number | boolean>;
  rawPayload?: string;
  source?: string;
  messageId?: string | null;
}

