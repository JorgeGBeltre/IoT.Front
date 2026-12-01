import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_STAGE_LABELS,
  PROVISIONING_METHOD_PRESENTATION,
  resolveDeviceCategory,
  formatDeviceCategoryLabel,
  formatOperationalStatusLabel,
  sanitizeUserFacingError
} from '../src/shared/presentation/labels.ts';
import { mapSwitchChannels } from '../src/shared/mappers/switchChannelMapper.ts';
import {
  DISPLAY_AS_OPTIONS,
  getDisplayAsOption,
  normalizeDisplayAs
} from '../src/shared/presentation/displayAsCatalog.ts';
import { escapeCsvCell } from '../src/shared/utils/csv.ts';

const FORBIDDEN_UI_TERMS = [
  'psc-b67',
  'gatt',
  '0xbbb0',
  '0xfff6',
  '192.168.4.1',
  '10.10.7.1',
  '8081',
  'zeroconf',
  'mqtt',
  'chipid',
  'mapbox',
  'aes-128',
  'sha-256'
];

describe('Web Presentation Translation & Provisioning Standardization', () => {
  it('exposes all 11 mandatory commercial onboarding states without technical jargon', () => {
    const requiredStages = [
      'searching',
      'deviceFound',
      'connecting',
      'configuringWifi',
      'sendingCredentials',
      'awaitingConnection',
      'registeringDevice',
      'deviceAdded',
      'pairingError',
      'timeout',
      'alreadyBound'
    ];

    for (const stage of requiredStages) {
      const entry = ONBOARDING_STAGE_LABELS[stage];
      assert.ok(entry, `Missing stage ${stage}`);
      assert.ok(entry.title.length > 3);
      assert.ok(entry.description.length > 10);

      const combined = `${entry.title} ${entry.description}`.toLowerCase();
      for (const term of FORBIDDEN_UI_TERMS) {
        assert.equal(
          combined.includes(term),
          false,
          `Stage ${stage} leaked forbidden term "${term}"`
        );
      }
    }

    assert.equal(ONBOARDING_STAGE_LABELS.searching.title, 'Buscando dispositivos');
    assert.equal(ONBOARDING_STAGE_LABELS.deviceFound.title, 'Dispositivo encontrado');
    assert.equal(ONBOARDING_STAGE_LABELS.connecting.title, 'Conectando');
    assert.equal(ONBOARDING_STAGE_LABELS.configuringWifi.title, 'Configurando Wi-Fi');
    assert.equal(ONBOARDING_STAGE_LABELS.sendingCredentials.title, 'Enviando credenciales');
    assert.equal(ONBOARDING_STAGE_LABELS.awaitingConnection.title, 'Esperando conexión');
    assert.equal(ONBOARDING_STAGE_LABELS.registeringDevice.title, 'Registrando dispositivo');
    assert.equal(ONBOARDING_STAGE_LABELS.deviceAdded.title, 'Dispositivo agregado');
    assert.equal(ONBOARDING_STAGE_LABELS.pairingError.title, 'Error de emparejamiento');
    assert.equal(ONBOARDING_STAGE_LABELS.timeout.title, 'Tiempo de espera agotado');
    assert.equal(ONBOARDING_STAGE_LABELS.alreadyBound.title, 'Dispositivo ya vinculado');
  });

  it('presents commercial provisioning methods without exposing transport protocols', () => {
    for (const method of Object.values(PROVISIONING_METHOD_PRESENTATION)) {
      const combined =
        `${method.shortLabel} ${method.title} ${method.subtitle} ${method.helperHint}`.toLowerCase();
      for (const term of FORBIDDEN_UI_TERMS) {
        assert.equal(
          combined.includes(term),
          false,
          `Method ${method.id} leaked forbidden term "${term}"`
        );
      }
    }
  });

  it('classifies device categories and operational status accurately', () => {
    assert.equal(resolveDeviceCategory(['Gps', 'Accident'], 'GV50CG'), 'gps');
    assert.equal(formatDeviceCategoryLabel(['Gps'], 'ESP32-GPS'), 'Localizador GPS');

    assert.equal(resolveDeviceCategory(['LevelTelemetry', 'Pressure'], 'GLP-Pro'), 'sensor');
    assert.equal(
      formatDeviceCategoryLabel(['LevelTelemetry'], 'GLP-Pro'),
      'Sensor de telemetría'
    );

    assert.equal(resolveDeviceCategory(['Switch'], 'Vesis Switch 1CH'), 'switch');
    assert.equal(
      formatDeviceCategoryLabel(['Switch'], 'Vesis Switch 1CH'),
      'Interruptor inteligente'
    );

    assert.equal(formatOperationalStatusLabel('Online'), 'En línea');
    assert.equal(formatOperationalStatusLabel('Offline'), 'Sin conexión');
    assert.equal(formatOperationalStatusLabel('Error'), 'Con alerta');
  });

  it('sanitizes technical error messages, IPs, ports, and protocol identifiers', () => {
    const rawConflict = new Error('El dispositivo pertenece a otro tenant registrado');
    assert.equal(
      sanitizeUserFacingError(rawConflict),
      'Este dispositivo ya se encuentra vinculado a otra cuenta.'
    );

    const rawLeak = new Error('Fallo en http://192.168.4.1:8081/zeroconf/wifi por MQTT GATT');
    const sanitized = sanitizeUserFacingError(rawLeak);
    assert.equal(sanitized.includes('192.168.4.1'), false);
    assert.equal(sanitized.includes('8081'), false);
    assert.equal(sanitized.toLowerCase().includes('mqtt'), false);
    assert.equal(sanitized.toLowerCase().includes('gatt'), false);
    assert.equal(sanitized.toLowerCase().includes('zeroconf'), false);
  });

  it('maps single-channel and multi-channel switches according to capabilities', () => {
    const singleSwitch = mapSwitchChannels({
      id: 'dev-1',
      name: 'Luz Sala',
      model: 'Interruptor 1CH',
      capabilities: ['Switch'],
      latestMetrics: { switch_1: true }
    });
    assert.equal(singleSwitch.isSwitch, true);
    assert.equal(singleSwitch.channelCount, 1);
    assert.equal(singleSwitch.channels[0].state, true);

    const multiSwitch = mapSwitchChannels({
      id: 'dev-4',
      name: 'Tablero Principal',
      model: 'Interruptor 4CH',
      capabilities: ['Switch'],
      latestMetrics: { switch_1: true, switch_2: false, switch_3: true, switch_4: false }
    });
    assert.equal(multiSwitch.isSwitch, true);
    assert.equal(multiSwitch.channelCount, 4);
    assert.equal(multiSwitch.isMultiChannel, true);
    assert.equal(multiSwitch.channels[0].state, true);
    assert.equal(multiSwitch.channels[1].state, false);

    const dynamicTelemetrySwitch = mapSwitchChannels({
      id: 'dev-3ch-telemetry',
      chipId: 'B81B05BBBC2C',
      name: 'Interruptor Cocina',
      model: 'Relay-Wifi',
      capabilities: ['Switch'],
      latestMetrics: {
        devices_count: 3,
        'B81B05BBBC2C-01_state_binary': 0,
        'B81B05BBBC2C-02_state_binary': 1,
        'B81B05BBBC2C-03_state_binary': 0
      }
    });
    assert.equal(dynamicTelemetrySwitch.channelCount, 3);
    assert.equal(dynamicTelemetrySwitch.isMultiChannel, true);
    assert.equal(dynamicTelemetrySwitch.allOff, false);
    assert.equal(dynamicTelemetrySwitch.channels[0].state, false);
    assert.equal(dynamicTelemetrySwitch.channels[1].state, true);
    assert.equal(dynamicTelemetrySwitch.channels[2].state, false);
    assert.equal(dynamicTelemetrySwitch.summaryLabel, '1 On 2 Off');

    const provisionedDtoCountSwitch = mapSwitchChannels({
      id: 'dev-2ch-dto',
      name: 'Interruptor Pasillo',
      model: 'Relay-Wifi',
      capabilities: ['Switch'],
      channelCount: 2,
      latestMetrics: {}
    });
    assert.equal(provisionedDtoCountSwitch.channelCount, 2);
    assert.equal(provisionedDtoCountSwitch.allOff, true);

    const gpsOnly = mapSwitchChannels({
      id: 'dev-gps',
      name: 'Camión Norte',
      model: 'GV50CG',
      capabilities: ['Gps']
    });
    assert.equal(gpsOnly.isSwitch, false);
  });

  it('provides all 12 canonical Display As appliance profiles with zero third-party branding', () => {
    assert.equal(DISPLAY_AS_OPTIONS.length, 12);
    assert.equal(normalizeDisplayAs('Electric Heater'), 'heater');
    assert.equal(normalizeDisplayAs('air-conditioner'), 'air_conditioner');
    assert.equal(normalizeDisplayAs('unsupported_value'), 'switch');
    assert.equal(getDisplayAsOption('fan').labelEs, 'Ventilador');
    assert.equal(getDisplayAsOption('outlet').labelEs, 'Tomacorriente');

    for (const opt of DISPLAY_AS_OPTIONS) {
      const combined = `${opt.id} ${opt.labelEs} ${opt.labelEn}`.toLowerCase();
      assert.equal(combined.includes('ewelink'), false);
      assert.equal(combined.includes('coolkit'), false);
      assert.equal(combined.includes('itead'), false);
    }
  });

  it('neutralizes OWASP CSV formula injection triggers while preserving negative GPS coordinates', () => {
    assert.equal(escapeCsvCell('=CMD|\' /C calc\'!A0'), '"\'=CMD|\' /C calc\'!A0"');
    assert.equal(escapeCsvCell('+SUM(A1:A5)'), '"\'+SUM(A1:A5)"');
    assert.equal(escapeCsvCell('@IMPORTXML()'), '"\'@IMPORTXML()"');
    assert.equal(escapeCsvCell('-2+3+cmd'), '"\'-2+3+cmd"');
    assert.equal(escapeCsvCell('-69.931212'), '"-69.931212"');
    assert.equal(escapeCsvCell('Sensor #1 "Norte"'), '"Sensor #1 ""Norte"""');
  });
});

