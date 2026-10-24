import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cn } from '../shared/ui';

export interface DeviceTypeOption {
  id: string;
  group: string;
  model: string;
  displayName: string;
  category: 'gps' | 'relay' | 'sensor' | 'http';
  transport: 'TCP' | 'HTTP' | 'MQTT';
  protocol: 'GT06' | 'Queclink' | 'Coban' | 'iStartek' | 'Jointech' | 'Mictrack' | 'MQTT5' | 'HTTP_REST';
  defaultPort: number;
  framing?: string;
  capabilities: string[];
  suggestedName: string;
  idLabel: string;
}

export const DEVICE_CATALOG: DeviceTypeOption[] = [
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
    suggestedName: 'Seeworld R12L-F - Vehicular',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Seeworld R11 - Rastreador',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GV50CG - Flota',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GV55 - Flota',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GV55W - Flota',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GV300 - Camión',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GV300W - Camión Pesado',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink GL300 - Activo Portátil',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Queclink Garmin-FMI - Terminal',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Concox GT06N - Vehicular',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Concox TR06 - Moto / Activo',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Coban TK103 - GPS Vehicular',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Coban TK303G - Resistente Agua',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek VT100 - Rastreador',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek VT100-L (4G LTE-M)',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek VT200 - Flota Pesada',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek VT200-L (4G LTE)',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek VT900 - Industrial',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'iStartek PT60 - Rastreador Carga',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Jointech JT701D - Candado Satelital',
    idLabel: 'IMEI / ID (15 dígitos)'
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
    suggestedName: 'Benway BW02 - Rastreador',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Benway BW08 - Flota',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Benway BW09 - Camión',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Benway ET300 - Rastreador',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'X3Tech NT20 - Vehicular',
    idLabel: 'IMEI (15 dígitos)'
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
    suggestedName: 'Mictrack M558G-V2 (4G Cat 1)',
    idLabel: 'IMEI (15 dígitos)'
  },

  // Sonoff / eWeLink
  {
    id: 'sonoff-basic-r2',
    group: 'Sonoff / eWeLink',
    model: 'Sonoff Basic R2/R3',
    displayName: 'Sonoff Basic R2/R3 (1-CH)',
    category: 'relay',
    transport: 'MQTT',
    protocol: 'MQTT5',
    defaultPort: 1883,
    framing: 'JSON MQTT Payload / HTTP LAN',
    capabilities: ['Switch'],
    suggestedName: 'Sonoff Basic - Luz',
    idLabel: 'Device ID / MAC (12 caracteres)'
  },
  {
    id: 'sonoff-dual-r3',
    group: 'Sonoff / eWeLink',
    model: 'Sonoff Dual R2/R3',
    displayName: 'Sonoff Dual R2/R3 (2-CH)',
    category: 'relay',
    transport: 'MQTT',
    protocol: 'MQTT5',
    defaultPort: 1883,
    framing: 'JSON MQTT Payload / HTTP LAN',
    capabilities: ['Switch_1', 'Switch_2', 'PowerMeter'],
    suggestedName: 'Sonoff Dual R3 - 2 Canales',
    idLabel: 'Device ID / MAC (12 caracteres)'
  },
  {
    id: 'sonoff-4ch-pro',
    group: 'Sonoff / eWeLink',
    model: 'Sonoff 4CH Pro',
    displayName: 'Sonoff 4CH Pro (4-CH)',
    category: 'relay',
    transport: 'MQTT',
    protocol: 'MQTT5',
    defaultPort: 1883,
    framing: 'JSON MQTT Payload / HTTP LAN',
    capabilities: ['Switch_1', 'Switch_2', 'Switch_3', 'Switch_4'],
    suggestedName: 'Sonoff 4CH Pro - Cuadro Eléctrico',
    idLabel: 'Device ID / MAC (12 caracteres)'
  },
  {
    id: 'sonoff-nspanel',
    group: 'Sonoff / eWeLink',
    model: 'Sonoff NSPanel',
    displayName: 'Sonoff NSPanel Smart Switch',
    category: 'relay',
    transport: 'MQTT',
    protocol: 'MQTT5',
    defaultPort: 1883,
    framing: 'JSON MQTT Payload / HTTP LAN',
    capabilities: ['Switch_1', 'Switch_2', 'ScreenThermostat'],
    suggestedName: 'Sonoff NSPanel - Panel Táctil',
    idLabel: 'Device ID / MAC (12 caracteres)'
  },

  // ESP32 Sensores Industriales
  {
    id: 'esp32-glp-sensor',
    group: 'ESP32 / Industrial',
    model: 'ESP32 GLP Sensor Node',
    displayName: 'ESP32 Presión y Nivel GLP',
    category: 'sensor',
    transport: 'MQTT',
    protocol: 'MQTT5',
    defaultPort: 1883,
    framing: 'Protobuf / JSON MQTT 5.0',
    capabilities: ['LevelTelemetry', 'PressureBar', 'TemperatureC'],
    suggestedName: 'Sensor Tanque GLP #01',
    idLabel: 'Chip ID (Ej: ESP32-84F3EB)'
  },

  // HTTP / REST Webhooks
  {
    id: 'http-rest-generic',
    group: 'HTTP / REST Webhook',
    model: 'Generic HTTP Ingest Node',
    displayName: 'HTTP / REST Dispositivo Genérico',
    category: 'http',
    transport: 'HTTP',
    protocol: 'HTTP_REST',
    defaultPort: 443,
    framing: 'JSON HTTP POST Body',
    capabilities: ['HttpPush', 'CustomTelemetry'],
    suggestedName: 'HTTP Dispositivo Ingesta',
    idLabel: 'API Key / Token Identificador'
  },
  {
    id: 'http-lorawan-webhook',
    group: 'HTTP / REST Webhook',
    model: 'LoRaWAN TTN Gateway Webhook',
    displayName: 'LoRaWAN Gateway (The Things Network)',
    category: 'http',
    transport: 'HTTP',
    protocol: 'HTTP_REST',
    defaultPort: 443,
    framing: 'Uplink JSON Format',
    capabilities: ['LoRaUplink', 'MultiSensor'],
    suggestedName: 'Gateway LoRaWAN TTN',
    idLabel: 'DevEUI (16 caracteres hexadecimales)'
  }
];

interface DeviceTypeSelectProps {
  value: string;
  onChange: (selected: DeviceTypeOption) => void;
  className?: string;
}

export const DeviceTypeSelect: React.FC<DeviceTypeSelectProps> = ({
  value,
  onChange,
  className
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption =
    DEVICE_CATALOG.find((d) => d.id === value || d.model === value) || DEVICE_CATALOG[0];

  // Cerrar al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filtrado por búsqueda
  const filteredCatalog = DEVICE_CATALOG.filter(
    (item) =>
      item.model.toLowerCase().includes(search.toLowerCase()) ||
      item.group.toLowerCase().includes(search.toLowerCase()) ||
      item.displayName.toLowerCase().includes(search.toLowerCase())
  );

  // Agrupación por fabricante/familia respetando el orden del screenshot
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
      {/* Input de Selección Principal con estilo exacto de la captura */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'relative flex h-14 w-full cursor-pointer flex-col justify-center rounded-lg border-2 bg-[var(--iot-surface-1)] px-3.5 transition-all select-none',
          isOpen
            ? 'border-[#3157D5] ring-2 ring-[#3157D5]/20 shadow-sm'
            : 'border-[#3157D5] hover:border-[#2747B5]'
        )}
      >
        <span className="text-[11px] font-semibold text-[#3157D5]">
          Tipo de dispositivo <span className="text-red-500 font-bold">*</span>
        </span>
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--iot-ink-primary)] truncate">
            {selectedOption.model}
          </span>
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--iot-ink-secondary)] transition-transform duration-200',
              isOpen && 'rotate-180 text-[#3157D5]'
            )}
          />
        </div>
      </div>

      {/* Menú Desplegable con grupos indentados exactos al screenshot */}
      {isOpen && (
        <div className="absolute left-0 top-[calc(100%+4px)] z-50 w-full rounded-lg border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          {/* Barra de búsqueda rápida */}
          <div className="border-b border-[var(--iot-surface-border)] p-2 bg-[var(--iot-surface-0)]">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--iot-ink-tertiary)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar modelo (ej: R12L-F, GV55, TK103, VT100)..."
                className="h-7 w-full rounded-md border border-[var(--iot-surface-border)] bg-[var(--iot-surface-1)] pl-8 pr-2.5 text-xs text-[var(--iot-ink-primary)] placeholder-[var(--iot-ink-tertiary)] focus:border-[#3157D5] focus:outline-none"
                autoFocus
              />
            </div>
          </div>

          {/* Lista con scrollbar idéntica a la captura */}
          <div className="max-h-72 overflow-y-auto py-1 text-xs divide-y divide-[var(--iot-surface-border)]/40">
            {groups.length === 0 ? (
              <div className="p-4 text-center text-xs text-[var(--iot-ink-tertiary)]">
                No se encontraron dispositivos que coincidan con "{search}"
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.name} className="py-1">
                  {/* Encabezado de Grupo (Fabricante) */}
                  <div className="px-4 py-1.5 text-xs font-bold text-[var(--iot-ink-primary)] select-none">
                    {group.name}
                  </div>

                  {/* Elementos con sangría idéntica al screenshot */}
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
