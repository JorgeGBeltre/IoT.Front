import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import {
  extractJwtTenantId,
  reconcileAuthorizedTenantId
} from '../src/shared/store/authStore.ts';
import {
  resolveEffectiveGoogleClientId,
  sanitizeInternalReturnPath
} from '../src/shared/utils/googleAuth.ts';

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

  it('synchronizes the canonical IotAppPalette (Light & Dark) and Liquid Crystal CSS layers', () => {
    const testDir = path.dirname(fileURLToPath(import.meta.url));
    const cssPath = path.resolve(testDir, '../src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8').toLowerCase();

    // Canonical IotAppPalette.light tokens from IoT.App/lib/presentation/theme/app_tokens.dart
    for (const lightToken of [
      '--iot-background: #f6f7fb',
      '--iot-surface: #ffffff',
      '--iot-surface-secondary: #f3f5f9',
      '--iot-border: #e1e1e1',
      '--iot-primary: #1d6fe8',
      '--iot-primary-hover: #1558c0',
      '--iot-primary-accent: #2dadfe',
      '--iot-primary-soft: #dbeefc',
      '--iot-text-primary: #222222',
      '--iot-text-secondary: #565b66',
      '--iot-text-tertiary: #666a73',
      '--iot-success: #2e7d32',
      '--iot-warning: #b45309',
      '--iot-warning-soft: #fceecf',
      '--iot-danger: #c62828'
    ]) {
      assert.equal(
        css.includes(lightToken),
        true,
        `Missing canonical Light token in src/index.css: ${lightToken}`
      );
    }

    // Canonical IotAppPalette.dark tokens from IoT.App/lib/presentation/theme/app_tokens.dart
    for (const darkToken of [
      '--iot-background: #0d0d0d',
      '--iot-surface: #1a1a1a',
      '--iot-surface-secondary: #26282b',
      '--iot-border: #2c2c2c',
      '--iot-primary: #498fff',
      '--iot-primary-hover: #2dadfe',
      '--iot-primary-soft: #172b4d',
      '--iot-text-primary: #f5f7fa',
      '--iot-text-secondary: #a8b0bd',
      '--iot-text-tertiary: #8e96a4',
      '--iot-success: #61b334',
      '--iot-warning: #ef961d',
      '--iot-danger: #f1524b'
    ]) {
      assert.equal(
        css.includes(darkToken),
        true,
        `Missing canonical Dark token in src/index.css: ${darkToken}`
      );
    }

    // Liquid Crystal 3-tier material classes and reduced-transparency fallback
    for (const crystalRule of [
      '.iot-crystal-canvas',
      '.iot-crystal-chrome',
      '.iot-crystal-card',
      '.iot-crystal-pill',
      '.iot-crystal-input',
      'prefers-reduced-transparency: reduce'
    ]) {
      assert.equal(
        css.includes(crystalRule),
        true,
        `Missing Liquid Crystal rule in src/index.css: ${crystalRule}`
      );
    }
  });

  it('extracts tenant_id from JWT and replaces stale cached tenant UUIDs before SignalR JoinTenantFleet', () => {
    const payloadJson = JSON.stringify({
      sub: 'user-1',
      tenant_id: 'd5b52571-dce9-4a40-a410-108ac2fdc250',
      exp: Math.floor(Date.now() / 1000) + 3600
    });
    const fakeJwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(payloadJson).toString('base64url')}.sig`;

    assert.equal(
      extractJwtTenantId(fakeJwt),
      'd5b52571-dce9-4a40-a410-108ac2fdc250'
    );

    // Stale cached localStorage tenant ('11111111-...') must be overridden by JWT tenant_id when tenants list is empty or excludes it
    assert.equal(
      reconcileAuthorizedTenantId({
        storedTenantId: '11111111-1111-1111-1111-111111111111',
        jwtTenantId: 'd5b52571-dce9-4a40-a410-a08ac2fdc250'.replace('a08', '108'),
        tenants: []
      }),
      'd5b52571-dce9-4a40-a410-108ac2fdc250'
    );

    assert.equal(
      reconcileAuthorizedTenantId({
        storedTenantId: '11111111-1111-1111-1111-111111111111',
        jwtTenantId: 'd5b52571-dce9-4a40-a410-108ac2fdc250',
        tenants: [{ id: 'd5b52571-dce9-4a40-a410-108ac2fdc250', name: 'Caribe', code: 'CARIBE-LOG' }]
      }),
      'd5b52571-dce9-4a40-a410-108ac2fdc250'
    );
  });

  it('resolves Google OAuth Web Client ID prioritizing VITE_GOOGLE_CLIENT_ID with backend fallback and placeholder rejection', () => {
    assert.equal(
      resolveEffectiveGoogleClientId('12345-env.apps.googleusercontent.com', '99999-srv.apps.googleusercontent.com'),
      '12345-env.apps.googleusercontent.com'
    );
    assert.equal(
      resolveEffectiveGoogleClientId('', '99999-srv.apps.googleusercontent.com'),
      '99999-srv.apps.googleusercontent.com'
    );
    assert.equal(
      resolveEffectiveGoogleClientId('YOUR_WEB_CLIENT_ID.apps.googleusercontent.com', ''),
      ''
    );
  });

  it('preserves internal OAuth 2.0 consent return paths after login while blocking open-redirect vectors', () => {
    const validConsent =
      '/oauth/consent?client_id=iot-google-home&redirect_uri=https%3A%2F%2Foauth-redirect.googleusercontent.com%2Fr%2Fproj&response_type=code&state=abc123';
    assert.equal(sanitizeInternalReturnPath(validConsent), validConsent);

    assert.equal(sanitizeInternalReturnPath('https://evil.attacker.example/steal'), '/dashboard');
    assert.equal(sanitizeInternalReturnPath('//evil.attacker.example/steal'), '/dashboard');
    assert.equal(sanitizeInternalReturnPath('/\\evil.attacker.example/steal'), '/dashboard');
    assert.equal(sanitizeInternalReturnPath('javascript:alert(1)'), '/dashboard');
    assert.equal(sanitizeInternalReturnPath('/login?returnTo=/dashboard'), '/dashboard');
    assert.equal(sanitizeInternalReturnPath(''), '/dashboard');
  });
});


