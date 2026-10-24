import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  X,
  CheckCheck,
  AlertTriangle,
  AlertCircle,
  Info,
  Volume2,
  VolumeX,
  ExternalLink,
  Trash2,
  Clock,
  Radio
} from 'lucide-react';
import { useRealtimeStore, RealtimeAlertItem } from '../shared/store/realtimeStore';
import { Badge, Button, cn } from '../shared/ui';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { alerts, markAlertAsRead, markAllAlertsAsRead, clearAlerts, isConnected } = useRealtimeStore();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'critical' | 'warning' | 'info'>('all');

  if (!isOpen) return null;

  const unreadCount = alerts.filter((a) => !a.read).length;

  const filteredAlerts = alerts.filter((a) => {
    if (filterSeverity === 'all') return true;
    return (a.severity || 'warning') === filterSeverity;
  });

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  const getSeverityIcon = (severity?: string) => {
    switch (severity) {
      case 'critical':
        return <AlertCircle className="h-4 w-4 text-[var(--iot-danger)] shrink-0" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-[var(--iot-warning)] shrink-0" />;
      case 'info':
      default:
        return <Info className="h-4 w-4 text-[var(--iot-primary)] shrink-0" />;
    }
  };

  const getSeverityTone = (severity?: string): 'danger' | 'warning' | 'accent' | 'neutral' => {
    switch (severity) {
      case 'critical':
        return 'danger';
      case 'warning':
        return 'warning';
      case 'info':
      default:
        return 'accent';
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 flex max-w-full pl-10">
        <div className="w-screen max-w-md border-l border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--iot-surface-border)] px-4 py-3.5 bg-[var(--iot-surface-1)]">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--iot-primary-soft)] text-[var(--iot-primary)]">
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--iot-danger)] text-[9px] font-bold text-white ring-2 ring-[var(--iot-surface-1)]">
                    {unreadCount}
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[var(--iot-ink-primary)]">Notificaciones</h2>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--iot-ink-tertiary)]">
                  <span className={cn('h-1.5 w-1.5 rounded-full', isConnected ? 'bg-[var(--iot-success)]' : 'bg-[var(--iot-warning)]')} />
                  <span>{isConnected ? 'SignalR en vivo' : 'Desconectado'}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={soundEnabled ? 'Silenciar sonidos de alerta' : 'Activar sonido de alerta'}
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-md border border-[var(--iot-surface-border)] transition-colors',
                  soundEnabled
                    ? 'text-[var(--iot-primary)] bg-[var(--iot-primary-soft)]'
                    : 'text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--iot-ink-tertiary)] hover:bg-[var(--iot-surface-2)] hover:text-[var(--iot-ink-primary)] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Subheader Toolbar & Filters */}
          <div className="border-b border-[var(--iot-surface-border)] bg-[var(--iot-surface-0)] px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto text-[11px]">
              <button
                type="button"
                onClick={() => setFilterSeverity('all')}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  filterSeverity === 'all'
                    ? 'bg-[var(--iot-primary)] text-white'
                    : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                Todas ({alerts.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('critical')}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  filterSeverity === 'critical'
                    ? 'bg-[var(--iot-danger)] text-white'
                    : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                Críticas
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('warning')}
                className={cn(
                  'rounded-md px-2 py-1 font-medium transition-colors',
                  filterSeverity === 'warning'
                    ? 'bg-[var(--iot-warning)] text-white'
                    : 'text-[var(--iot-ink-secondary)] hover:bg-[var(--iot-surface-2)]'
                )}
              >
                Advertencias
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAlertsAsRead}
                className="flex items-center gap-1 text-[11px] font-medium text-[var(--iot-primary)] hover:underline whitespace-nowrap"
              >
                <CheckCheck className="h-3 w-3" />
                <span>Marcar leídas</span>
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--iot-surface-border)] p-2">
            {filteredAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center px-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--iot-surface-2)] text-[var(--iot-ink-tertiary)] mb-3">
                  <Bell className="h-6 w-6 opacity-40" />
                </div>
                <p className="text-xs font-semibold text-[var(--iot-ink-primary)]">Sin notificaciones</p>
                <p className="text-[11px] text-[var(--iot-ink-tertiary)] mt-1 max-w-[200px]">
                  No hay alertas registradas bajo el filtro seleccionado en este momento.
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={cn(
                    'group relative rounded-lg p-3 transition-colors text-xs',
                    !alert.read
                      ? 'bg-[var(--iot-surface-0)] border-l-2 border-l-[var(--iot-primary)]'
                      : 'hover:bg-[var(--iot-surface-2)]/60'
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    {getSeverityIcon(alert.severity)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-semibold text-[var(--iot-ink-primary)] truncate">
                          {alert.alertType}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-[var(--iot-ink-tertiary)] flex items-center gap-1">
                            <Clock className="h-2.5 w-2.5" />
                            {alert.timestamp}
                          </span>
                          {!alert.read && (
                            <span className="h-2 w-2 rounded-full bg-[var(--iot-primary)]" title="No leída" />
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-[var(--iot-ink-secondary)] leading-relaxed mb-2">
                        {alert.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--iot-surface-border)]/50">
                        <span className="text-[10px] font-medium text-[var(--iot-ink-tertiary)] truncate">
                          {alert.deviceName || alert.deviceId}
                        </span>

                        <div className="flex items-center gap-2">
                          {!alert.read && (
                            <button
                              type="button"
                              onClick={() => markAlertAsRead(alert.id)}
                              className="text-[10px] text-[var(--iot-primary)] hover:underline"
                            >
                              Leído
                            </button>
                          )}
                          {alert.deviceId && (
                            <button
                              type="button"
                              onClick={() => handleNavigate(`/devices/${alert.deviceId}`)}
                              className="flex items-center gap-0.5 text-[10px] font-medium text-[var(--iot-ink-secondary)] hover:text-[var(--iot-primary)]"
                            >
                              <span>Ver equipo</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer Actions */}
          <div className="border-t border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] p-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={clearAlerts}
              className="flex items-center gap-1.5 text-xs text-[var(--iot-ink-tertiary)] hover:text-[var(--iot-danger)] transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Limpiar historial</span>
            </button>

            <Button
              variant="primary"
              size="sm"
              icon={ExternalLink}
              onClick={() => handleNavigate('/alerts')}
            >
              Centro de Alertas
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NotificationDrawer;
