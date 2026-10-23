import React from 'react';
import { AlertTriangle, Zap, Check, X, ShieldAlert } from 'lucide-react';

interface ActionConfirmModalProps {
  isOpen: boolean;
  title?: string;
  deviceName: string;
  chipId?: string;
  actionName: string;
  actionDetails: string;
  isDangerous?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const ActionConfirmModal: React.FC<ActionConfirmModalProps> = ({
  isOpen,
  title = 'Confirmación de Seguridad de Hardware',
  deviceName,
  chipId,
  actionName,
  actionDetails,
  isDangerous = true,
  onConfirm,
  onCancel,
  isLoading = false
}) => {
  if (!isOpen) return null;

  return (
    <div className="act-confirm-backdrop" onClick={onCancel}>
      <div className="act-confirm-card" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="act-confirm-header">
          <div className="act-confirm-badge">
            <ShieldAlert size={20} className="act-shield-icon" />
            <span>Control de Actuador Físico</span>
          </div>
          <button className="act-close-btn" onClick={onCancel} disabled={isLoading}>
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="act-confirm-body">
          <div className="act-warning-box">
            <AlertTriangle size={24} className="act-warning-icon" />
            <div>
              <h4 className="act-confirm-title">{title}</h4>
              <p className="act-confirm-desc">
                Esta orden se transmitirá por telemetría <strong>MQTT (QoS 1)</strong> directamente a los actuadores físicos en campo.
              </p>
            </div>
          </div>

          <div className="act-device-summary">
            <div className="act-summary-row">
              <span className="label">Dispositivo Destino:</span>
              <span className="value strong">{deviceName}</span>
            </div>
            {chipId && (
              <div className="act-summary-row">
                <span className="label">Identificador Chip:</span>
                <span className="value code">{chipId}</span>
              </div>
            )}
            <div className="act-summary-row">
              <span className="label">Comando a Ejecutar:</span>
              <span className="value badge-action">{actionName}</span>
            </div>
            <div className="act-summary-row">
              <span className="label">Impacto Operacional:</span>
              <span className="value highlight">{actionDetails}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="act-confirm-footer">
          <button
            type="button"
            className="act-btn-cancel"
            onClick={onCancel}
            disabled={isLoading}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={`act-btn-confirm ${isDangerous ? 'danger' : 'primary'}`}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? (
              <span>Despachando...</span>
            ) : (
              <>
                <Zap size={16} />
                <span>Confirmar y Ejecutar</span>
              </>
            )}
          </button>
        </div>

        <style>{`
          .act-confirm-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(4, 10, 20, 0.78);
            backdrop-filter: blur(8px);
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
            animation: actFadeIn 0.2s ease-out;
          }

          @keyframes actFadeIn {
            from { opacity: 0; transform: scale(0.97); }
            to { opacity: 1; transform: scale(1); }
          }

          .act-confirm-card {
            background: linear-gradient(135deg, rgba(16, 26, 43, 0.95), rgba(10, 16, 28, 0.98));
            border: 1px solid rgba(255, 170, 0, 0.35);
            box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(255, 170, 0, 0.15);
            border-radius: 14px;
            width: 100%;
            max-width: 480px;
            overflow: hidden;
          }

          .act-confirm-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16px 20px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            background: rgba(255, 170, 0, 0.04);
          }

          .act-confirm-badge {
            display: flex;
            align-items: center;
            gap: 8px;
            color: #FFAA00;
            font-size: 0.85rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
          }

          .act-shield-icon {
            color: #FFAA00;
          }

          .act-close-btn {
            background: transparent;
            border: none;
            color: #8A99AD;
            cursor: pointer;
            padding: 4px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: all 0.2s;
          }

          .act-close-btn:hover {
            color: #FFF;
            background: rgba(255, 255, 255, 0.08);
          }

          .act-confirm-body {
            padding: 20px;
            display: flex;
            flex-direction: column;
            gap: 16px;
          }

          .act-warning-box {
            display: flex;
            gap: 12px;
            background: rgba(255, 170, 0, 0.1);
            border: 1px solid rgba(255, 170, 0, 0.25);
            border-radius: 10px;
            padding: 14px;
          }

          .act-warning-icon {
            color: #FFAA00;
            flex-shrink: 0;
            margin-top: 2px;
          }

          .act-confirm-title {
            margin: 0 0 4px 0;
            font-size: 0.95rem;
            font-weight: 600;
            color: #FFAA00;
          }

          .act-confirm-desc {
            margin: 0;
            font-size: 0.85rem;
            color: #B4C4D8;
            line-height: 1.4;
          }

          .act-device-summary {
            background: rgba(13, 20, 35, 0.6);
            border: 1px solid rgba(255, 255, 255, 0.06);
            border-radius: 8px;
            padding: 12px 14px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            font-size: 0.85rem;
          }

          .act-summary-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
          }

          .act-summary-row .label {
            color: #7D8FA4;
          }

          .act-summary-row .value {
            color: #E2E8F0;
            text-align: right;
          }

          .act-summary-row .value.strong {
            font-weight: 600;
            color: #FFFFFF;
          }

          .act-summary-row .value.code {
            font-family: monospace;
            background: rgba(0, 242, 254, 0.1);
            color: #00F2FE;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 0.78rem;
          }

          .act-summary-row .value.badge-action {
            background: rgba(255, 170, 0, 0.15);
            color: #FFAA00;
            font-weight: 600;
            padding: 2px 8px;
            border-radius: 4px;
            font-size: 0.8rem;
          }

          .act-summary-row .value.highlight {
            color: #4EACFF;
            font-weight: 500;
          }

          .act-confirm-footer {
            padding: 14px 20px;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            background: rgba(8, 12, 22, 0.4);
            display: flex;
            justify-content: flex-end;
            gap: 12px;
          }

          .act-btn-cancel {
            padding: 9px 18px;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: #CBD5E1;
            font-size: 0.85rem;
            font-weight: 600;
            border-radius: 8px;
            cursor: pointer;
            transition: all 0.2s;
          }

          .act-btn-cancel:hover:not(:disabled) {
            background: rgba(255, 255, 255, 0.12);
            color: #FFFFFF;
          }

          .act-btn-confirm {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 9px 18px;
            font-size: 0.85rem;
            font-weight: 600;
            border-radius: 8px;
            cursor: pointer;
            border: none;
            transition: all 0.2s;
          }

          .act-btn-confirm.danger {
            background: linear-gradient(135deg, #FF5E62, #FF9966);
            color: #FFFFFF;
            box-shadow: 0 4px 14px rgba(255, 94, 98, 0.35);
          }

          .act-btn-confirm.danger:hover:not(:disabled) {
            transform: translateY(-1px);
            box-shadow: 0 6px 18px rgba(255, 94, 98, 0.5);
          }

          .act-btn-confirm.primary {
            background: linear-gradient(135deg, #00C6FF, #0072FF);
            color: #FFFFFF;
            box-shadow: 0 4px 14px rgba(0, 198, 255, 0.35);
          }

          .act-btn-confirm:disabled, .act-btn-cancel:disabled {
            opacity: 0.5;
            cursor: not-allowed;
          }
        `}</style>
      </div>
    </div>
  );
};
