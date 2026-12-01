import {
  CreateUserRequest,
  CreateUserResponse,
  Customer,
  Device,
  DeviceAttributes,
  EditableAttributeScope,
  GatewayEndpoints,
  HistoricalPosition,
  HistoricalTelemetry,
  EventItem,
  ProtocolProfile,
  TenantUser,
  Tenant
} from '../types';
import { apiClient, tryRefreshAccessToken } from '../shared/api/client';
import { generateUuid } from '../shared/utils/uuid';

/**
 * Cliente legacy (fetch directo). Conservado durante la migración mientras los
 * componentes antiguos migran al cliente axios de `shared/api/client.ts`.
 *
 * Cambios endurecidos vs versión anterior:
 *  - **NO envía `X-Tenant-Id`** (ADR-004: el tenant se resuelve en el backend
 *    desde la claim JWT; enviar el header es el vector de spoofing que se cerró).
 *  - **NO fabrica datos mock** cuando el API falla. Si no hay datos, devuelve
 *    arreglos vacíos o re-lanza; la UI debe mostrar estado vacío o error, nunca
 *    valores inventados que parezcan reales (`DIAGNOSTIC-FASE1.md` §3.2).
 */

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

export interface DeviceTimerItem {
  id: string;
  enabled: boolean;
  type: 'repeat' | 'once' | 'duration';
  channel: number;
  hour?: number | null;
  minute?: number | null;
  weekdays?: number | null;
  at?: number | null;
  startAt?: number | null;
  periodSec?: number | null;
  onDurationSec?: number | null;
  do?: { switch: 'on' | 'off' } | null;
  startDo?: { switch: 'on' | 'off' } | null;
  endDo?: { switch: 'on' | 'off' } | null;
}

export interface LocalLanProbeResult {
  reachable: boolean;
  ssid?: string;
  localIp?: string;
  lanProof?: string;
}

export const api = {
  async request(url: string, init?: RequestInit): Promise<Response> {
    let res = await fetch(url, { credentials: 'include', ...init });
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout');
    if (res.status === 401 && !isAuthEndpoint) {
      const refreshedToken = await tryRefreshAccessToken();
      if (refreshedToken) {
        const retryHeaders = new Headers(init?.headers);
        retryHeaders.set('Authorization', `Bearer ${refreshedToken}`);
        res = await fetch(url, { credentials: 'include', ...init, headers: retryHeaders });
      }
      if (res.status === 401) {
        localStorage.removeItem('iot_auth_token');
        localStorage.removeItem('iot_auth_user');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('iot:unauthorized'));
        }
      }
    }
    return res;
  },

  getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    const token = localStorage.getItem('iot_auth_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },

  async getTenants(): Promise<Tenant[]> {
    try {
      const res = await this.request(`${API_BASE}/auth/demo-tenants`, {
        headers: this.getHeaders()
      });
      if (!res.ok) return [];
      return await res.json();
    } catch {
      return [];
    }
  },

  async getDevices(_tenantId: string): Promise<Device[]> {
    try {
      const { data } = await apiClient.get<Device[]>('/devices');
      return data ?? [];
    } catch {
      return [];
    }
  },

  async getDeviceById(deviceId: string): Promise<Device | null> {
    try {
      const { data } = await apiClient.get<Device>(`/devices/${deviceId}`);
      return data ?? null;
    } catch {
      return null;
    }
  },

  async updateDevice(
    deviceId: string,
    payload: {
      name?: string;
      model?: string;
      manufacturer?: string;
      room?: string;
      displayAs?: string;
      lanControlEnabled?: boolean;
      pushNoticeEnabled?: boolean;
      offlineAlertEnabled?: boolean;
      tempUnit?: string;
    }
  ): Promise<Device> {
    try {
      const { data } = await apiClient.patch<Device>(`/devices/${deviceId}`, payload);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.detail || err.message;
      throw new Error(serverMsg || 'No se pudo actualizar la configuración del dispositivo');
    }
  },

  async getAvailableDeviceFirmware(deviceId: string): Promise<{
    deviceId: string;
    currentVersion: string;
    updateAvailable: boolean;
    availableVersion?: string | null;
    releaseNotes?: string | null;
    channel?: string;
  }> {
    try {
      const { data } = await apiClient.get(`/firmware/devices/${deviceId}/available`);
      return {
        deviceId: String(data?.deviceId ?? deviceId),
        currentVersion: String(data?.currentVersion ?? ''),
        updateAvailable: Boolean(data?.updateAvailable && data?.availableVersion),
        availableVersion: data?.availableVersion ?? null,
        releaseNotes: data?.releaseNotes ?? null,
        channel: data?.channel ?? 'stable'
      };
    } catch {
      return {
        deviceId,
        currentVersion: '',
        updateAvailable: false
      };
    }
  },

  async applyAvailableDeviceFirmware(deviceId: string): Promise<void> {
    try {
      await apiClient.post(`/firmware/devices/${deviceId}/apply-available`, {});
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo iniciar la actualización del dispositivo');
    }
  },

  async unlinkDevice(deviceId: string): Promise<{
    deviceId: string;
    chipId: string;
    unlinked: boolean;
    factoryResetDispatchedViaMqtt: boolean;
    pendingOfflineUnlinkTombstoneRecorded: boolean;
    unlinkProof?: string | null;
    localIp?: string | null;
    unlinkedAt: string;
  }> {
    try {
      const { data } = await apiClient.post(`/devices/${deviceId}/unlink`, {});
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.detail || err.message;
      throw new Error(serverMsg || 'No se pudo desvincular el dispositivo');
    }
  },

  async deleteDevice(deviceId: string): Promise<void> {
    await this.unlinkDevice(deviceId);
  },

  async registerDevice(payload: {
    chipId: string;
    macAddress?: string;
    name: string;
    model: string;
    manufacturer: string;
    capabilities?: number[];
  }): Promise<{ id: string }> {
    try {
      const { data } = await apiClient.post<{ id: string }>('/devices', {
        chipId: payload.chipId,
        macAddress:
          payload.macAddress ||
          `00:${payload.chipId.slice(-10).match(/../g)?.join(':') || '11:22:33:44:55'}`,
        name: payload.name,
        model: payload.model,
        manufacturer: payload.manufacturer,
        capabilities: payload.capabilities || [1]
      });
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'Error al registrar dispositivo');
    }
  },

  async sendCommand(
    firstArg: string,
    secondArg: string,
    thirdArg?: unknown,
    fourthArg?: unknown
  ): Promise<{ commandId: string }> {
    // Compat con dos firmas:
    //   sendCommand(deviceId, commandName, payload?)
    //   sendCommand(tenantId, deviceId, commandName, payload)  (legacy)
    let deviceId = firstArg;
    let commandName = secondArg;
    let payload = thirdArg;
    if (typeof fourthArg !== 'undefined') {
      deviceId = secondArg;
      commandName = thirdArg as string;
      payload = fourthArg;
    }

    const res = await this.request(`${API_BASE}/devices/${deviceId}/commands`, {
      method: 'POST',
      headers: {
        ...this.getHeaders(),
        'Idempotency-Key': generateUuid()
      },
      body: JSON.stringify({
        commandName,
        payloadJson: payload ? JSON.stringify(payload) : null
        // requestedBy OMITIDO deliberadamente: el backend lo toma de la claim JWT (ADR-006).
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Error al enviar comando' }));
      throw new Error(err.message || `Comando falló con status ${res.status}`);
    }
    return await res.json();
  },

  async getHistoricalPositions(
    _tenantId: string,
    deviceId: string,
    source?: string
  ): Promise<HistoricalPosition[]> {
    try {
      const url = source
        ? `${API_BASE}/devices/${deviceId}/positions?source=${encodeURIComponent(source)}`
        : `${API_BASE}/devices/${deviceId}/positions`;
      const res = await this.request(url, { headers: this.getHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return data.positions || [];
    } catch {
      return [];
    }
  },

  async getHistoricalMetrics(
    _tenantId: string,
    deviceId: string,
    source?: string
  ): Promise<HistoricalTelemetry[]> {
    try {
      const url = source
        ? `${API_BASE}/devices/${deviceId}/metrics?source=${encodeURIComponent(source)}`
        : `${API_BASE}/devices/${deviceId}/metrics`;
      const res = await this.request(url, { headers: this.getHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return data.metrics || [];
    } catch {
      return [];
    }
  },

  async login(username: string, password: string, tenantId?: string) {
    const res = await this.request(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, tenantId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Credenciales inválidas' }));
      throw new Error(err.message || 'Error de autenticación');
    }
    const data = await res.json();
    if (data.token) {
      localStorage.setItem('iot_auth_token', data.token);
      localStorage.setItem('iot_auth_user', JSON.stringify(data.user));
    }
    return data;
  },

  async getCurrentUser() {
    const token = localStorage.getItem('iot_auth_token');
    if (!token) return null;
    try {
      const res = await this.request(`${API_BASE}/auth/me`, { headers: this.getHeaders() });
      if (!res.ok) {
        localStorage.removeItem('iot_auth_token');
        return null;
      }
      return await res.json();
    } catch {
      return null;
    }
  },

  async forgotPassword(email: string, tenantId?: string) {
    const res = await this.request(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, tenantId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Error al solicitar código OTP' }));
      throw new Error(err.message || 'Error en recuperación');
    }
    return await res.json();
  },

  async verifyOtp(email: string, otpCode: string, tenantId?: string) {
    const res = await this.request(`${API_BASE}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otpCode, tenantId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Código OTP inválido o expirado' }));
      throw new Error(err.message || 'Error al validar OTP');
    }
    return await res.json();
  },

  async resetPassword(email: string, resetToken: string, newPassword: string, tenantId?: string) {
    const res = await this.request(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, resetToken, newPassword, tenantId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Error al restablecer contraseña' }));
      throw new Error(err.message || 'Error al restablecer contraseña');
    }
    return await res.json();
  },

  async changeTemporaryPassword(
    username: string,
    currentPassword: string,
    newPassword: string,
    tenantId?: string
  ) {
    const res = await this.request(`${API_BASE}/auth/change-temporary-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, currentPassword, newPassword, tenantId })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Error al cambiar contraseña' }));
      throw new Error(err.message || 'Error al actualizar contraseña temporal');
    }
    return await res.json();
  },

  /**
   * Catálogo de dispositivos que la plataforma sabe decodificar. Es la ÚNICA fuente de
   * verdad: viene del ProtocolRegistry del backend. Antes el formulario de alta duplicaba
   * el catálogo en el cliente, con los puertos cableados a mano y TODOS equivocados.
   */
  async getProtocolProfiles(): Promise<ProtocolProfile[]> {
    const res = await this.request(`${API_BASE}/profiles`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error("No se pudo obtener el catálogo de dispositivos compatibles");
    return await res.json();
  },

  /**
   * Host y puertos REALES a los que apuntar los dispositivos, leídos de la misma
   * configuración con la que el gateway abre los listeners.
   */
  async getGatewayEndpoints(): Promise<GatewayEndpoints> {
    const res = await this.request(`${API_BASE}/gateways`, { headers: this.getHeaders() });
    if (!res.ok) throw new Error("No se pudieron obtener los canales de conexión de la plataforma");
    return await res.json();
  },

  /**
   * Árbol de clientes/organizaciones visible para el usuario. El backend devuelve la
   * lista plana ya acotada a lo que el usuario puede administrar; el frontend reconstruye
   * la jerarquía a partir de `parentCustomerId`/`level`. Requiere rol admin.
   */
  async getCustomers(): Promise<Customer[]> {
    const { data } = await apiClient.get<Customer[]>('/customers');
    return data ?? [];
  },

  async getCustomer(id: string): Promise<Customer> {
    const { data } = await apiClient.get<Customer>(`/customers/${id}`);
    return data;
  },

  /**
   * Crea un cliente. Si `parentCustomerId` se omite, el backend lo cuelga del nodo del
   * propio usuario. No envía más datos que los indicados: la jerarquía la resuelve el backend.
   */
  async createCustomer(body: {
    parentCustomerId?: string;
    name: string;
    code?: string;
  }): Promise<Customer> {
    try {
      const { data } = await apiClient.post<Customer>('/customers', body);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo crear el cliente');
    }
  },

  async updateCustomer(
    id: string,
    body: { name?: string; isActive?: boolean }
  ): Promise<Customer> {
    try {
      const { data } = await apiClient.put<Customer>(`/customers/${id}`, body);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo actualizar el cliente');
    }
  },

  async reparentCustomer(
    id: string,
    newParentCustomerId: string | null
  ): Promise<Customer> {
    try {
      const { data } = await apiClient.post<Customer>(`/customers/${id}/reparent`, {
        newParentCustomerId: newParentCustomerId || null
      });
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo reubicar el cliente');
    }
  },

  /**
   * Listado de usuarios del tenant (GET /api/v1/users). El backend acota automáticamente al
   * subárbol visible y añade `customerName` (E8.6b) para mostrar a qué cliente pertenece cada
   * cuenta. Requiere rol admin. Re-lanza con el mensaje del servidor si falla.
   */
  async getUsers(): Promise<TenantUser[]> {
    try {
      const { data } = await apiClient.get<TenantUser[]>('/users');
      return data ?? [];
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudieron cargar los usuarios');
    }
  },

  /**
   * Alta de usuario (POST /api/v1/users, E8.6a). Devuelve la contraseña TEMPORAL en claro UNA sola
   * vez: el llamante debe mostrarla en un aviso de un solo uso y NO persistirla. Traduce los
   * errores de negocio del backend (username tomado, rol inválido, cliente fuera de alcance) a un
   * `Error` con el mensaje del servidor para que la UI lo muestre tal cual.
   */
  async createUser(body: CreateUserRequest): Promise<CreateUserResponse> {
    try {
      const { data } = await apiClient.post<CreateUserResponse>('/users', body);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo crear el usuario');
    }
  },

  /**
   * Atributos del dispositivo agrupados por ámbito (GET /devices/{id}/attributes, P1b).
   * Devuelve los tres grupos (client/server/shared) que la UI traduce a lenguaje de negocio.
   * Re-lanza con el mensaje de negocio del backend si falla.
   */
  async getDeviceAttributes(deviceId: string): Promise<DeviceAttributes> {
    try {
      const { data } = await apiClient.get<DeviceAttributes>(`/devices/${deviceId}/attributes`);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudieron cargar los atributos del dispositivo');
    }
  },

  /**
   * Fija (upsert) uno o más atributos de un ámbito editable (PUT /devices/{id}/attributes/{scope}).
   * Sólo `server` y `shared` son editables; el backend rechaza `client` con 400. El cuerpo es un
   * mapa clave→valor. Devuelve 204 sin cuerpo. Re-lanza el mensaje de negocio del backend.
   */
  async setDeviceAttributes(
    deviceId: string,
    scope: EditableAttributeScope,
    attributes: Record<string, string>
  ): Promise<void> {
    try {
      await apiClient.put(`/devices/${deviceId}/attributes/${scope}`, attributes);
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo guardar el atributo');
    }
  },

  /**
   * Elimina un atributo fijado por el operador (DELETE /devices/{id}/attributes/{scope}/{key}).
   * Sólo aplica a `server`/`shared`. Re-lanza el mensaje de negocio del backend.
   */
  async deleteDeviceAttribute(
    deviceId: string,
    scope: EditableAttributeScope,
    key: string
  ): Promise<void> {
    try {
      await apiClient.delete(`/devices/${deviceId}/attributes/${scope}/${encodeURIComponent(key)}`);
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo eliminar el atributo');
    }
  },

  /** Asigna/reasigna un dispositivo a un cliente del árbol. Requiere rol admin. */
  async assignDeviceToCustomer(deviceId: string, targetCustomerId: string): Promise<void> {
    try {
      await apiClient.post(`/devices/${deviceId}/customer`, { targetCustomerId });
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo asignar el dispositivo al cliente');
    }
  },

  /**
   * Consulta la bitácora y stream histórico de eventos (GET /api/v1/events).
   */
  async getEvents(params?: {
    deviceId?: string;
    severity?: string;
    eventType?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<EventItem[]> {
    try {
      const res = await apiClient.get<EventItem[]>('/events', { params });
      return res.data;
    } catch (err: any) {
      console.error('Error fetching events:', err);
      return [];
    }
  },

  /**
   * Reclama un dispositivo mediante su ChipId y BindToken / DeviceKey (POST /api/v1/devices/claim).
   */
  async claimDevice(payload: {
    chipId: string;
    claimSecret: string;
    name?: string;
    model?: string;
    manufacturer?: string;
    macAddress?: string;
    targetCustomerId?: string;
  }) {
    try {
      const { data } = await apiClient.post('/devices/claim', payload);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo reclamar el dispositivo');
    }
  },

  /**
   * Ejecuta un comando directo contra la API HTTP LAN local (:8081/zeroconf/*) del dispositivo.
   */
  async sendLanDeviceCommand(
    deviceId: string,
    payload: {
      host: string;
      port?: number;
      endpoint: string;
      data?: Record<string, unknown>;
      encrypt?: boolean;
      deviceKey?: string;
    }
  ) {
    try {
      const { data } = await apiClient.post(`/devices/${deviceId}/lan-command`, payload);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo enviar el comando LAN al dispositivo');
    }
  },

  async getDeviceTimers(deviceId: string): Promise<{
    deviceId: string;
    timers: DeviceTimerItem[];
    deliveredViaMqtt: boolean;
    updatedAtUtc: string;
  }> {
    try {
      const { data } = await apiClient.get<{
        deviceId: string;
        timers: DeviceTimerItem[];
        deliveredViaMqtt: boolean;
        updatedAtUtc: string;
      }>(`/devices/${deviceId}/timers`);
      return {
        deviceId: data.deviceId,
        timers: Array.isArray(data.timers) ? data.timers : [],
        deliveredViaMqtt: Boolean(data.deliveredViaMqtt),
        updatedAtUtc: data.updatedAtUtc
      };
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudieron cargar los temporizadores del dispositivo');
    }
  },

  async updateDeviceTimers(
    deviceId: string,
    timers: DeviceTimerItem[]
  ): Promise<{
    deviceId: string;
    timers: DeviceTimerItem[];
    deliveredViaMqtt: boolean;
    updatedAtUtc: string;
  }> {
    try {
      const { data } = await apiClient.put<{
        deviceId: string;
        timers: DeviceTimerItem[];
        deliveredViaMqtt: boolean;
        updatedAtUtc: string;
      }>(`/devices/${deviceId}/timers`, { timers });
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(serverMsg || 'No se pudo guardar la programación del dispositivo');
    }
  },

  async probeDeviceLocalLan(localIp?: string | null, port = 8081): Promise<LocalLanProbeResult> {
    const cleanIp = (localIp || '').trim();
    if (!cleanIp) {
      return { reachable: false };
    }
    try {
      const { data } = await apiClient.post<{
        reachable?: boolean;
        ssid?: string | null;
        localIp?: string | null;
        lanProof?: string | null;
        rawPayload?: Record<string, unknown> | null;
      }>('/devices/lan-probe', {
        host: cleanIp,
        port,
        mode: 'lan_zeroconf'
      });
      if (data?.reachable) {
        const rawData = (data.rawPayload ?? {}) as Record<string, unknown>;
        const ssid =
          (typeof data.ssid === 'string' && data.ssid.trim()) ||
          (typeof rawData.ssid === 'string' && rawData.ssid.trim()) ||
          (typeof rawData.configured_ssid === 'string' && rawData.configured_ssid.trim()) ||
          undefined;
        const reportedIp =
          (typeof data.localIp === 'string' && data.localIp.trim()) ||
          (typeof rawData.local_ip === 'string' && rawData.local_ip.trim()) ||
          cleanIp;
        const lanProof =
          (typeof data.lanProof === 'string' && data.lanProof.trim()) ||
          (typeof rawData.lan_proof === 'string' && rawData.lan_proof.trim()) ||
          undefined;
        return {
          reachable: true,
          ssid,
          localIp: reportedIp,
          lanProof
        };
      }
    } catch {
      // Fallback solo en contexto HTTP local (evita bloqueo CSP / Mixed Content bajo HTTPS)
    }

    if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
      return { reachable: false };
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2400);
    try {
      const res = await fetch(`http://${cleanIp}:${port}/zeroconf/info`, {
        method: 'GET',
        signal: controller.signal
      });
      if (!res.ok) {
        return { reachable: false };
      }
      const raw = await res.json();
      const d = raw?.data ?? raw ?? {};
      const ssid = typeof d.ssid === 'string' && d.ssid.trim()
        ? d.ssid.trim()
        : typeof d.configured_ssid === 'string' && d.configured_ssid.trim()
        ? d.configured_ssid.trim()
        : undefined;
      const reportedIp = typeof d.local_ip === 'string' && d.local_ip.trim()
        ? d.local_ip.trim()
        : cleanIp;
      const lanProof = typeof d.lan_proof === 'string' && d.lan_proof.trim()
        ? d.lan_proof.trim()
        : undefined;
      return {
        reachable: true,
        ssid,
        localIp: reportedIp,
        lanProof
      };
    } catch {
      return { reachable: false };
    } finally {
      window.clearTimeout(timer);
    }
  },

  async changeDeviceWifi(
    deviceId: string,
    payload: {
      ssid: string;
      password?: string;
      clientWifiSsid?: string | null;
      lanProof?: string | null;
      clientPlatform?: string;
    }
  ): Promise<{
    deviceId: string;
    chipId: string;
    targetSsid: string;
    requestId: string;
    dispatchedAtUtc: string;
  }> {
    try {
      const { data } = await apiClient.post(`/devices/${deviceId}/wifi`, payload);
      return data;
    } catch (err: any) {
      const serverMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      throw new Error(
        serverMsg ||
          'No se pudo actualizar la red Wi-Fi del dispositivo. Verifique que esté en la misma red local.'
      );
    }
  },

  logout() {
    apiClient.post('/auth/logout').catch(() => {});
    localStorage.removeItem('iot_auth_token');
    localStorage.removeItem('iot_refresh_token');
    localStorage.removeItem('iot_auth_user');
    localStorage.removeItem('iot_tenant_id');
  }
};
