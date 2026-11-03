import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Wrench, X } from 'lucide-react';
import { cn } from '../shared/ui';

export interface DeviceTypeOption {
  id: string;
  group: string;
  model: string;
  displayName: string;
  category: 'gps' | 'iot';
  transport: 'TCP' | 'MQTT';
  protocol: 'GT06' | 'Queclink' | 'Coban' | 'iStartek' | 'Jointech' | 'Mictrack' | 'MQTTv5-JSON';
  defaultPort: number;
  framing: string;
  capabilities: string[];
  suggestedName: string;
}

export const DEVICE_CATALOG: DeviceTypeOption[] = [
  // ESP32 IoT / Microcontroladores
  {
    id: 'esp32-gps',
    group: 'Espressif',
    model: 'ESP32 GPS Tracker',
    displayName: 'Localizador GPS Inteligente',
    category: 'gps',
    transport: 'MQTT',
    protocol: 'MQTTv5-JSON',
    defaultPort: 1883,
    framing: 'Telemetría en tiempo real',
    capabilities: ['GPS', 'Accident', 'RelayCutoff', 'Telemetry'],
    suggestedName: 'Localizador GPS - Flota'
  },
  {
    id: 'esp32-relay',
    group: 'Espressif',
    model: 'ESP32 Relay Switch Pro',
    displayName: 'Interruptor Inteligente Wi-Fi',
    category: 'iot',
    transport: 'MQTT',
    protocol: 'MQTTv5-JSON',
    defaultPort: 1883,
    framing: 'Control y estado en tiempo real',
    capabilities: ['RelayCutoff', 'Telemetry'],
    suggestedName: 'Interruptor Inteligente'
  },

  // SEEWORLD
  {
    id: 'seeworld-r12l-f',
    group: 'SEEWORLD',
    model: 'Seeworld R12L-F',
    displayName: 'Seeworld R12L-F',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (GT06 Binary Packet)',
    capabilities: ['GPS', 'Accident', 'RelayCutoff'],
    suggestedName: 'Seeworld R12L-F - Vehicular'
  },
  {
    id: 'seeworld-r11',
    group: 'SEEWORLD',
    model: 'Seeworld R11',
    displayName: 'Seeworld R11',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (GT06 Binary Packet)',
    capabilities: ['GPS', 'RelayCutoff'],
    suggestedName: 'Seeworld R11 - Rastreador'
  },

  // Queclink
  {
    id: 'queclink-gv50cg',
    group: 'Queclink',
    model: 'Queclink GV50CG',
    displayName: 'Queclink GV50CG',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII Protocol',
    capabilities: ['GPS', 'Accident', 'Overspeed'],
    suggestedName: 'Queclink GV50CG - Flota'
  },
  {
    id: 'queclink-gv55',
    group: 'Queclink',
    model: 'Queclink GV55',
    displayName: 'Queclink GV55',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII Protocol',
    capabilities: ['GPS', 'Accident', 'GeofenceAlert'],
    suggestedName: 'Queclink GV55 - Flota'
  },
  {
    id: 'queclink-gv55w',
    group: 'Queclink',
    model: 'Queclink GV55W',
    displayName: 'Queclink GV55W',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII Protocol',
    capabilities: ['GPS', 'Accident', '3G/WCDMA'],
    suggestedName: 'Queclink GV55W - Flota'
  },
  {
    id: 'queclink-gv300',
    group: 'Queclink',
    model: 'Queclink GV300',
    displayName: 'Queclink GV300',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII Protocol',
    capabilities: ['GPS', 'Accident', 'IgnitionSense', 'FuelSensor'],
    suggestedName: 'Queclink GV300 - Camión'
  },
  {
    id: 'queclink-gv300w',
    group: 'Queclink',
    model: 'Queclink GV300W',
    displayName: 'Queclink GV300W',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII Protocol',
    capabilities: ['GPS', 'Accident', '3G', 'FuelSensor'],
    suggestedName: 'Queclink GV300W - Camión Pesado'
  },
  {
    id: 'queclink-gl300',
    group: 'Queclink',
    model: 'Queclink GL300',
    displayName: 'Queclink GL300',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track ASCII (Batería Autónoma)',
    capabilities: ['GPS', 'BatteryTelemetry', 'MotionWakeup'],
    suggestedName: 'Queclink GL300 - Activo Portátil'
  },
  {
    id: 'queclink-garmin-fmi',
    group: 'Queclink',
    model: 'Queclink Garmin-FMI',
    displayName: 'Queclink Garmin-FMI',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Queclink',
    defaultPort: 5027,
    framing: '@Track Garmin FMI Dispatch',
    capabilities: ['GPS', 'GarminConsole', 'TwoWayMessaging'],
    suggestedName: 'Queclink Garmin-FMI - Terminal'
  },

  // Concox
  {
    id: 'concox-gt06n',
    group: 'Concox',
    model: 'Concox GT06N',
    displayName: 'Concox GT06N',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Standard GT06)',
    capabilities: ['GPS', 'SOSButton', 'AudioMonitor', 'RelayCutoff'],
    suggestedName: 'Concox GT06N - Vehicular'
  },
  {
    id: 'concox-tr06',
    group: 'Concox',
    model: 'Concox TR06',
    displayName: 'Concox TR06',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Standard GT06)',
    capabilities: ['GPS', 'RelayCutoff'],
    suggestedName: 'Concox TR06 - Moto / Activo'
  },

  // Coban
  {
    id: 'coban-tk103',
    group: 'Coban',
    model: 'Coban TK103',
    displayName: 'Coban TK103',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Coban',
    defaultPort: 5013,
    framing: '##,imei:...,A (Coban Text Frame)',
    capabilities: ['GPS', 'DoorSensor', 'RelayCutoff'],
    suggestedName: 'Coban TK103 - GPS Vehicular'
  },
  {
    id: 'coban-tk303g',
    group: 'Coban',
    model: 'Coban TK303G',
    displayName: 'Coban TK303G',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Coban',
    defaultPort: 5013,
    framing: '##,imei:...,A (Coban Text Frame)',
    capabilities: ['GPS', 'RelayCutoff', 'Waterproof'],
    suggestedName: 'Coban TK303G - Resistente Agua'
  },

  // iStartek
  {
    id: 'istartek-vt100',
    group: 'iStartek',
    model: 'iStartek VT100',
    displayName: 'iStartek VT100',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek Binary/ASCII)',
    capabilities: ['GPS', 'CrashDetection', 'IgnitionSense'],
    suggestedName: 'iStartek VT100 - Rastreador'
  },
  {
    id: 'istartek-vt100-l',
    group: 'iStartek',
    model: 'iStartek VT100-L',
    displayName: 'iStartek VT100-L',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek 4G LTE-M)',
    capabilities: ['GPS', 'LTE-M', 'CrashDetection'],
    suggestedName: 'iStartek VT100-L (4G LTE-M)'
  },
  {
    id: 'istartek-vt200',
    group: 'iStartek',
    model: 'iStartek VT200',
    displayName: 'iStartek VT200',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek Multi-IO)',
    capabilities: ['GPS', 'DualSIM', 'FuelTelemetry', 'RFID'],
    suggestedName: 'iStartek VT200 - Flota Pesada'
  },
  {
    id: 'istartek-vt200-l',
    group: 'iStartek',
    model: 'iStartek VT200-L',
    displayName: 'iStartek VT200-L',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek 4G LTE)',
    capabilities: ['GPS', 'DualSIM', 'FuelTelemetry', 'BLE5'],
    suggestedName: 'iStartek VT200-L (4G LTE)'
  },
  {
    id: 'istartek-vt900',
    group: 'iStartek',
    model: 'iStartek VT900',
    displayName: 'iStartek VT900',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek Industrial IP67)',
    capabilities: ['GPS', 'IP67', 'CanBus', 'FuelTelemetry'],
    suggestedName: 'iStartek VT900 - Industrial'
  },
  {
    id: 'istartek-pt60',
    group: 'iStartek',
    model: 'iStartek PT60',
    displayName: 'iStartek PT60',
    category: 'gps',
    transport: 'TCP',
    protocol: 'iStartek',
    defaultPort: 5001,
    framing: '$$ (iStartek Asset Tracker)',
    capabilities: ['GPS', 'MagneticMount', 'LightSensorTamper'],
    suggestedName: 'iStartek PT60 - Rastreador Carga'
  },

  // Jointech
  {
    id: 'jointech-jt701d',
    group: 'Jointech',
    model: 'Jointech JT701D',
    displayName: 'Jointech JT701D',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Jointech',
    defaultPort: 5002,
    framing: '(P...) Smart E-Lock Protocol',
    capabilities: ['GPS', 'ElectronicLock', 'RfidUnlock', 'TamperAlarm'],
    suggestedName: 'Jointech JT701D - Candado Satelital'
  },

  // Benway
  {
    id: 'benway-bw02',
    group: 'Benway',
    model: 'Benway BW02',
    displayName: 'Benway BW02',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Benway GT06)',
    capabilities: ['GPS', 'RelayCutoff'],
    suggestedName: 'Benway BW02 - Rastreador'
  },
  {
    id: 'benway-bw08',
    group: 'Benway',
    model: 'Benway BW08',
    displayName: 'Benway BW08',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Benway GT06)',
    capabilities: ['GPS', 'Accident', 'Overspeed'],
    suggestedName: 'Benway BW08 - Flota'
  },
  {
    id: 'benway-bw09',
    group: 'Benway',
    model: 'Benway BW09',
    displayName: 'Benway BW09',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Benway GT06)',
    capabilities: ['GPS', 'FuelMonitor'],
    suggestedName: 'Benway BW09 - Camión'
  },
  {
    id: 'benway-et300',
    group: 'Benway',
    model: 'Benway ET300',
    displayName: 'Benway ET300',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (Benway GT06)',
    capabilities: ['GPS', 'RelayCutoff'],
    suggestedName: 'Benway ET300 - Rastreador'
  },

  // X3Tech
  {
    id: 'x3tech-nt20',
    group: 'X3Tech',
    model: 'X3Tech NT20',
    displayName: 'X3Tech NT20',
    category: 'gps',
    transport: 'TCP',
    protocol: 'GT06',
    defaultPort: 5023,
    framing: '0x78 0x78 (X3Tech Dialect)',
    capabilities: ['GPS', 'Overspeed'],
    suggestedName: 'X3Tech NT20 - Vehicular'
  },

  // Mictrack
  {
    id: 'mictrack-m558g-v2',
    group: 'Mictrack',
    model: 'Mictrack M558G-V2',
    displayName: 'Mictrack M558G-V2',
    category: 'gps',
    transport: 'TCP',
    protocol: 'Mictrack',
    defaultPort: 5024,
    framing: '0x22 / 0x26 Dialect GT06',
    capabilities: ['GPS', '4G-Cat-1', 'BluetoothSensor', 'RelayCutoff'],
    suggestedName: 'Mictrack M558G-V2 (4G Cat 1)'
  }
];

export interface DeviceTypeSelectProps {
  value: string;
  onChange: (selected: DeviceTypeOption) => void;
  className?: string;
  showWrench?: boolean;
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
}

export const DeviceTypeSelect: React.FC<DeviceTypeSelectProps> = ({
  value,
  onChange,
  className,
  showWrench = false,
  label,
  required = false,
  error,
  helperText
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption =
    DEVICE_CATALOG.find((d) => d.id === value || d.model === value) || DEVICE_CATALOG[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCatalog = DEVICE_CATALOG.filter(
    (item) =>
      item.model.toLowerCase().includes(search.toLowerCase()) ||
      item.group.toLowerCase().includes(search.toLowerCase()) ||
      item.displayName.toLowerCase().includes(search.toLowerCase())
  );

  const groups: { name: string; items: DeviceTypeOption[] }[] = [];
  filteredCatalog.forEach((item) => {
    let grp = groups.find((g) => g.name === item.group);
    if (!grp) {
      grp = { name: item.group, items: [] };
      groups.push(grp);
    }
    grp.items.push(item);
  });

  return (
    <div className={cn('relative w-full text-left', className)} ref={dropdownRef}>
      {/* Campo Select con diseño exacto del screenshot y soporte para Floating Label */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'relative flex w-full cursor-pointer items-center justify-between rounded-lg border bg-[var(--iot-surface-2)] px-3.5 text-xs transition-all select-none',
          label ? 'h-12' : 'h-10',
          isOpen
            ? 'border-[var(--iot-accent-500)] ring-2 ring-[var(--iot-accent-500)]/15 bg-[var(--iot-surface-1)] shadow-sm'
            : error
            ? 'border-[var(--iot-danger)] ring-1 ring-[var(--iot-danger)]/20'
            : 'border-[var(--iot-surface-border)] hover:border-[var(--iot-surface-border-strong)]'
        )}
      >
        <div className="flex flex-col flex-1 min-w-0 justify-center">
          {label && (
            <span className="pointer-events-none text-[10px] font-semibold text-[var(--iot-ink-secondary)] transition-colors select-none truncate">
              {label} {required && <span className="text-[var(--iot-danger)]">*</span>}
            </span>
          )}
          <span className={cn('font-medium text-[var(--iot-ink-primary)] truncate', label ? 'text-xs mt-0.5' : 'text-xs')}>
            {selectedOption.model}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[var(--iot-ink-tertiary)] shrink-0 ml-2">
          {showWrench && <Wrench className="h-3.5 w-3.5 text-[var(--iot-ink-tertiary)]" />}
          <ChevronDown
            className={cn('h-4 w-4 transition-transform duration-200', isOpen && 'rotate-180 text-[var(--iot-accent-500)]')}
          />
        </div>
      </div>
      {error ? (
        <span className="text-[10px] text-[var(--iot-danger)] pl-1 mt-0.5 block">{error}</span>
      ) : helperText ? (
        <span className="text-[10px] text-[var(--iot-ink-tertiary)] pl-1 mt-0.5 block">{helperText}</span>
      ) : null}

      {/* Menú Desplegable con grupos indentados exactos a los screenshots 1 & 2 */}
      {isOpen && (
        <div className="absolute left-0 top-[calc(100%+4px)] z-50 w-full rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="border-b border-[var(--iot-surface-border)] p-2 bg-[var(--iot-surface-0)]">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--iot-ink-tertiary)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar rastreador (R11, R12L-F, GV55, VT100, TK103)..."
                className="h-7 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] pl-8 pr-2.5 text-xs text-[var(--iot-ink-primary)] placeholder-[var(--iot-ink-tertiary)] focus:border-[#3157D5] focus:outline-none"
                autoFocus
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto py-1 text-xs divide-y divide-[var(--iot-surface-border)]/40">
            {groups.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--iot-ink-tertiary)]">
                No se encontraron rastreadores con "{search}"
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.name} className="py-1">
                  <div className="px-4 py-1.5 text-xs font-bold text-[var(--iot-ink-primary)] select-none">
                    {group.name}
                  </div>

                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const isSelected = selectedOption.id === item.id;
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            onChange(item);
                            setIsOpen(false);
                            setSearch('');
                          }}
                          className={cn(
                            'cursor-pointer pl-8 pr-4 py-1.5 text-xs transition-colors truncate',
                            isSelected
                              ? 'bg-[#1976D2] text-white font-medium'
                              : 'text-[var(--iot-ink-primary)] hover:bg-[#1976D2] hover:text-white'
                          )}
                        >
                          {item.model}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DeviceTypeSelect;
