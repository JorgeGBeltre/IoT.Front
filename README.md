# IoT.Front — Multi-Tenant Web Administration & Real-Time Fleet Console

**Modern React 18 + TypeScript Web Console with 3-Tier Liquid Crystal UI (`IotAppPalette`), 11-State Multi-Transport Device Onboarding (Web Bluetooth, SoftAP, LAN, USB Serial & Cellular IMEI), Tactile Switch Control, Live PostGIS Fleet Maps, and Signed OTA Management**

[![React 18](https://img.shields.io/badge/React-18.3-61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6.0-646CFF)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4.3-06B6D4)](https://tailwindcss.com/)
[![State](https://img.shields.io/badge/State-Zustand%205-orange)](https://zustand.docs.pmnd.rs/)
[![Realtime](https://img.shields.io/badge/Realtime-SignalR%208-00A4EF)](https://learn.microsoft.com/en-us/aspnet/core/signalr/javascript-client)
[![Maps](https://img.shields.io/badge/Maps-Mapbox%20GL%20%7C%20Leaflet-4264FB)](#step-by-step-workflows)
[![Docker](https://img.shields.io/badge/Docker-Nginx%20%2B%20TLS-2496ED)](#production-deployment-with-docker--tls)

---

**IoT.Front** is the commercial web administration, fleet operations, and telemetry analytics console of the **VESIS IoT Platform**. Built with **React 18**, **TypeScript 5**, **Vite 6**, **Zustand 5**, **Tailwind CSS v4**, **SignalR**, and **Mapbox GL / Leaflet**, it delivers low-latency real-time device supervision across smart buildings, industrial LPG distribution networks, public/private transit fleets, and commercial GPS tracking deployments.

It operates seamlessly alongside the **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** Clean Architecture backend (including its embedded MQTT 3.1.1 / 5.0 broker and multi-protocol TCP gateways) and shares a unified **Light/Dark `IotAppPalette` + 3-Tier Liquid Crystal** visual design language and **11-state onboarding state machine** with the **[IoT.App](https://github.com/JorgeGBeltre/IoT.App)** Flutter mobile application.

---

## Table of Contents

- [Platform Ecosystem](#platform-ecosystem)
- [Features](#features)
- [Compatible Devices & Web Onboarding Matrix](#compatible-devices--web-onboarding-matrix)
  - [Open-Source ESP32 / ESP32-S3 / ESP8266 Firmwares](#open-source-esp32--esp32-s3--esp8266-firmwares)
  - [Commercial Cellular GPS & Cargo Trackers](#commercial-cellular-gps--cargo-trackers)
- [Architecture](#architecture)
  - [Frontend Data Flow](#frontend-data-flow)
  - [Layer & Module Organization](#layer--module-organization)
  - [Directory Tree](#directory-tree)
- [Step-by-Step Workflows](#step-by-step-workflows)
  - [Step 1: Authentication, Token Rotation & Multi-Tenant Context](#step-1-authentication-token-rotation--multi-tenant-context)
  - [Step 2: 11-State Multi-Transport Device Onboarding](#step-2-11-state-multi-transport-device-onboarding)
  - [Step 3: Real-Time SignalR Synchronization & Tactile Actuation](#step-3-real-time-signalr-synchronization--tactile-actuation)
  - [Step 4: Live Fleet Maps, Geofencing & Route Playback](#step-4-live-fleet-maps-geofencing--route-playback)
  - [Step 5: Industrial Telemetry Analytics & Signed OTA Rollouts](#step-5-industrial-telemetry-analytics--signed-ota-rollouts)
- [Prerequisites](#prerequisites)
- [Step-by-Step Configuration (`.env`)](#step-by-step-configuration-env)
- [Step-by-Step Local Development (`pnpm`)](#step-by-step-local-development-pnpm)
- [Automated Verification & Testing](#automated-verification--testing)
- [Production Deployment with Docker & TLS](#production-deployment-with-docker--tls)
- [License](#license)
- [Contact](#contact)
- [Support](#support)

---

## Platform Ecosystem

| Component | Repository | Stack | Role |
|---|---|---|---|
| **Web Administration Console** | **[IoT.Front](https://github.com/JorgeGBeltre/IoT.Front)** *(this repo)* | React 18, TypeScript, Vite 6, Zustand, Tailwind CSS v4, SignalR | Multi-tenant operations console, Web Bluetooth / USB Serial / LAN / IMEI onboarding, tactile switch control, live maps, analytics, and OTA campaigns |
| **Backend, Broker & Gateways** | **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** | .NET 8, PostgreSQL 16 + PostGIS 3.4, Redis 7, MQTTnet 5, SignalR | REST API (`/api/v1`), embedded MQTT 3.1.1/5.0 broker (`:1883`/`:8883`), binary/ASCII TCP gateways (`:5001..:5027`), RLS multi-tenancy, and chunked OTA engine |
| **Cross-Platform Mobile App** | **[IoT.App](https://github.com/JorgeGBeltre/IoT.App)** | Flutter 3, Dart 3 (`Android` / `iOS`) | Field Quick Pairing (`BLE GATT` + `SmartConfig` + `SoftAP` + `QR/NFC`), `AES-128-CBC` offline-first local LAN (`/zeroconf/*`) control, and mobile fleet map |

---

## Features

| Feature | Description |
|---|---|
| **Unified `IotAppPalette` + 3-Tier Liquid Crystal UI** | Coherent Light (`#F6F7FB` canvas) and Dark (`#0D0D0D` canvas) semantic design tokens shared 1:1 with **[IoT.App](https://github.com/JorgeGBeltre/IoT.App)**, featuring `.iot-crystal-*` (`CrystalAmbientCanvas`, `CrystalChrome`, `CrystalCard`) surfaces, solid readability-first data tables, and `prefers-reduced-transparency` / `prefers-reduced-motion` accessibility |
| **Standardized 11-State Onboarding Engine** | Deterministic `IProvisioningStrategy` workflow (`Searching` → `Found` → `Connecting` → `Configuring Wi-Fi` → `Sending Credentials` → `Waiting Connection` → `Registering` → `Added` / `Failed` / `Timed Out` / `Already Bound`) with commercial Spanish/English localization |
| **Web Bluetooth, USB Serial, SoftAP, LAN & IMEI Onboarding** | Pair nearby ESP32 hardware directly from Chrome/Edge via **Web Bluetooth GATT** (`BleProvisioningModal`) or **Web Serial (`115200` baud)**, adopt local `/zeroconf/*` devices, or claim cellular trackers by `IMEI` / security code (`RegisterDeviceModal`) |
| **Tactile Multi-Channel Switch Control** | Interactive `1..4+` channel relay controls (`TactileSwitchControl`, `SwitchControlCard`) with deterministic command sequencing, correlated hardware ACKs, power-on `StartupMode` (`Off`, `On`, `Stay`), `Pulse` inching timers, and up to `8` UTC schedules |
| **Dual-Engine Real-Time Fleet Mapping** | Live vehicle clustering, heading arrows, ignition/speed badges, historical route trails, and interactive circular/polygon geofences powered by **Mapbox GL JS** with automatic zero-config fallback to **Leaflet / OpenStreetMap** when `VITE_MAPBOX_TOKEN` is omitted |
| **Capability-Driven Telemetry Views** | Specialized dashboards for **2D EKF LPG Tanks** (`liters_15c`, `%` fill, pressure/temperature consistency, autonomy days, tamper/seismic guard), **Power Metering** (`V`, `A`, `W`, `kWh`), **Transit Ticket Validators**, and **GNSS + Cellular LBS** diagnostics |
| **Signed Over-The-Air (OTA) Campaign Console** | Upload `.bin` firmware releases, inspect `SHA-256` / `HMAC-SHA256` signatures, target compatible hardware models, and watch live chunk-by-chunk OTA progress over SignalR |
| **Custom Converter & Broker Management** | Author and dry-run JavaScript (`Jint`) uplink/downlink payload converters, inspect `ProtocolRegistry` profiles, and monitor embedded MQTT broker sessions and TCP gateway ports |
| **Multi-Tenant RBAC, Spaces & Security Hardening** | Hierarchical `Customer` space switching, role-based route/action guards, silent JWT refresh rotation with concurrency locking, strict URL validation, and OWASP formula-injection sanitization on CSV reports |

---

## Compatible Devices & Web Onboarding Matrix

Every hardware project and commercial tracker below connects through **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** and is natively supported in **IoT.Front**:

### Open-Source ESP32 / ESP32-S3 / ESP8266 Firmwares

| Device Project | Hardware | Supported Web Onboarding Flows | Web Console Capabilities |
|---|---|---|---|
| **[Relay-Wifi (`Relay_Wifi_Esp32`)](https://github.com/JorgeGBeltre/Relay_Wifi_Esp32)** | ESP32 / ESP32-S3 (`1..4` CH Smart Switch) | Web Bluetooth (`VESIS-<ID>`), Local LAN Sync, SoftAP, Pre-Provision Bundle | Tactile `1..4` CH actuation, GPIO readback ACK status, `StartupMode`, `Pulse`, 8 UTC timers, key rotation, cryptographic unlink, and OTA |
| **Smart Wi-Fi Power-Metering Switch (`PSC-B67-GL` + VESIS)** | ESP32 / ESP8266 + `CSE7766` | Local LAN Sync, SoftAP, Pre-Provision Bundle | Relay switching, `StartupMode`, `Pulse`, timers, and live `V` / `A` / `W` / `kWh` electrical telemetry charts |
| **[VESIS GPS-ESP32 (`GPS-ESP32`)](https://github.com/JorgeGBeltre/GPS-ESP32)** | ESP32 + SIM7000G + NEO-6M/8M + MPU6050 + Relay | Web Bluetooth (`GPS-<ID>`), USB Serial, SoftAP, Pre-Provision Bundle | Real-time fleet map, GNSS + LBS fallback, `IMPACT`/`ROLLOVER` crash alerts, remote immobilizer relay control, and OTA |
| **[GPS Accident Detection System (`GPS`)](https://github.com/JorgeGBeltre/GPS)** | ESP8266 + SIM800L + NEO-6M + MPU6050 | SoftAP (`GPS-ESP8266-<ID>`), USB Serial, Pre-Provision Bundle | Live vehicle tracking, SIM800L LBS fallback, crash/rollover/harsh-driving alerts, remote commands, and `MQTTOTA` rollouts |
| **[LPG IoT Measurement System (`GLP_Presure`)](https://github.com/JorgeGBeltre/GLP_Presure)** | ESP32-S3 + SIM7600 + Ultrasonic + Pt1000 + Pressure | Web Bluetooth (`GLP-<ID>`), Local LAN Sync, SoftAP, Pre-Provision Bundle | 2D EKF liquid level, `15 °C` billing volume, mass, remaining autonomy days, tank geometry calibration, tamper/seismic alerts, and OTA |
| **[Toour IoT (`Toour_IoT`)](https://github.com/ProjectToour/Toour_IoT)** & **Fligo IoT (`FligoV0.0.1`)** | ESP32 + W5500 Ethernet + SIM7670C 4G + NFC/QR + GNSS | Web Bluetooth (`TOOUR-<ID>` / `FLIGO-<ID>`), SoftAP, Pre-Provision Bundle | Transit unit metadata (`placa`, `modelo`, `marca`, `transport_code`), live route map, NFC/QR ticket validation events, and OTA |
| **Queclink GV50CG Clean Architecture (`GPS_GV50CG`)** | ESP32 / ASR1603 (`@Track v3.03`) | Web Bluetooth (`0xFFF0`), Cellular `IMEI` Registration (`:5027`), Local LAN | `@Track` telemetry, virtual ignition, crash/HBM/tow/geofence alarms, and speed-safe immobilizer (`GTDOS` / `GTGDO`) |
| **Embedded SDKs: [ESP32_MQTTv5](https://github.com/JorgeGBeltre/ESP32_MQTTv5) (`v1.0.10`), [MQTTOTAv5](https://github.com/JorgeGBeltre/MQTTOTAv5) (`v1.0.6`), [MQTTOTA](https://github.com/JorgeGBeltre/MQTTOTA) (`v1.2.3`)** | Custom ESP32 / ESP8266 Nodes | Pre-Provision Bundle, Custom Profile / Converter | Custom JSON telemetry visualization, dynamic command dispatch, and signed chunked OTA campaigns |

### Commercial Cellular GPS & Cargo Trackers

Register any commercial tracker in seconds via **Inventory → Add Device → Cellular Tracker (`IMEI`)** and point the tracker's server IP/port to **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)**:
- **Queclink (`:5027`)**: `GV50CG`, `GV55`, `GV55W`, `GV300`, `GV300W`, `GL300`, `Garmin-FMI`
- **SEEWORLD / Concox / Benway / X3Tech (`:5023`)**: `R12L-F`, `R11`, `GT06N`, `TR06`, `BW02`, `BW08`, `BW09`, `ET300`, `NT20`
- **Mictrack (`:5024`)**: `M558G-V2`
- **Coban (`:5013`)**: `TK103`, `TK303G`
- **iStartek (`:5001`)**: `VT100`, `VT100-L`, `VT200`, `VT200-L`, `VT900`, `PT60`
- **Jointech (`:5002`)**: `JT701D` Electronic Cargo Lock

---

## Architecture

### Frontend Data Flow

```mermaid
flowchart LR
    subgraph UI["Presentation & Feature Routes (src/routes & src/components)"]
        SHELL["Liquid Crystal App Shell\n(.iot-crystal-* / IotAppPalette)"]
        ONB["11-State Onboarding Modals\n(Web BLE, USB Serial, SoftAP, LAN, IMEI)"]
        PAGES["Dashboard, Inventory, DeviceDetail,\nFleet, Maps, Telemetry, Firmware, Audit"]
    end

    subgraph State["Application State & Domain Mapping (src/shared)"]
        AUTH["authStore (Zustand)\nJWT + Tenant + RBAC Context"]
        DEV["deviceStore (Zustand)\nOptimistic Commands & Live Presence"]
        PROV["Provisioning Engine\n(src/shared/provisioning)"]
        MAP["Capability Mappers & Labels\n(src/shared/mappers & presentation)"]
    end

    subgraph Transport["Infrastructure Clients (src/services & Web APIs)"]
        HTTP["Axios API Client (src/shared/api/client.ts)\nAuto Refresh-Token Queue"]
        SR["SignalR Service (src/services/signalr.ts)\n/hubs/fleet Auto-Reconnect"]
        HW["Browser Hardware APIs\n(navigator.bluetooth & navigator.serial)"]
    end

    SHELL --> PAGES
    SHELL --> ONB
    PAGES <--> DEV
    PAGES --> MAP
    ONB <--> PROV
    PROV <--> HW
    PROV <--> HTTP
    DEV <--> HTTP
    DEV <--> SR
    AUTH <--> HTTP
    AUTH --> SR
```

### Layer & Module Organization

1. **Feature Routes (`src/routes/`)**:
   - Domain-focused pages covering `auth`, `dashboard`, `inventory`, `devices` (`DeviceDetailPage`), `fleet`, `maps`, `monitoring`, `telemetry`, `commands`, `automations`, `alerts`, `events`, `firmware`, `profiles`, `brokers`, `integrations`, `customers`, `groups`, `users`, `reports`, `diagnostics`, `audit`, and `settings`.
2. **Reusable Components (`src/components/`)**:
   - Interactive controls and modals including `BleProvisioningModal`, `RegisterDeviceModal`, `TactileSwitchControl`, `SwitchControlCard`, `MapboxComponent`, `FleetMap` (Leaflet fallback), and `components/ui` primitives.
3. **Shared Core (`src/shared/`)**:
   - `api/`: Axios client with silent `401` refresh-token rotation and tenant header injection.
   - `auth/`: Role-based route guards and permission hooks.
   - `mappers/` & `presentation/`: Commercial Spanish/English labels and capability normalization (zero raw firmware/protocol jargon leaked to end users).
   - `provisioning/`: 11-state provisioning state machine and transport strategies.
   - `store/`: `authStore` and `deviceStore` (`Zustand` v5).
   - `theme/` & `ui/`: `IotAppPalette` Light/Dark CSS custom properties and 3-tier Liquid Crystal surface primitives.
   - `utils/`: Formatting, input validation, and CSV export formula-injection guards.
4. **Services (`src/services/`)**:
   - Typed REST service wrappers (`api.ts`) and resilient SignalR `/hubs/fleet` connection manager (`signalr.ts`).

### Directory Tree

```text
IoT.Front/
├── Dockerfile                            # Multi-stage Node 20 build + hardened Nginx runtime
├── docker-compose.yml                    # Standalone HTTP container stack
├── docker-compose.tls.yml                # Production HTTPS/TLS overlay mounting ./certs
├── nginx.conf                            # SPA fallback + /api and /hubs WebSocket reverse proxy
├── package.json
├── vite.config.ts                        # Vite 6 + Tailwind v4 + local dev /api & /hubs proxy
├── .env.example
├── README.md
├── certs/
│   └── README.md                         # Production TLS certificate placement instructions
├── src/
│   ├── App.tsx                           # Application router & real-time lifecycle bootstrap
│   ├── index.css                         # IotAppPalette Light/Dark tokens & Liquid Crystal tiers
│   ├── components/                       # Modals, maps, tactile switches & UI primitives
│   ├── routes/                           # 23 feature modules (auth, dashboard, devices, fleet, etc.)
│   ├── services/                         # REST API & SignalR /hubs/fleet clients
│   ├── shared/
│   │   ├── api/                          # Axios interceptors & token refresh queue
│   │   ├── auth/                         # RBAC & tenant/customer guards
│   │   ├── mappers/                      # Telemetry & capability normalizers
│   │   ├── presentation/                 # Commercial ES/EN user-facing terminology
│   │   ├── provisioning/                 # 11-state onboarding state machine
│   │   ├── store/                        # Zustand stores (authStore, deviceStore)
│   │   ├── theme/                        # Theme controller (Light / Dark / System)
│   │   ├── ui/                           # Liquid Crystal surface & layout helpers
│   │   └── utils/                        # Safe URL & CSV sanitization helpers
│   └── types/                            # TypeScript DTO & domain contracts
└── tests/
    └── platformStandardization.test.mjs  # Automated standardization, palette & security tests
```

---

## Step-by-Step Workflows

### Step 1: Authentication, Token Rotation & Multi-Tenant Context
1. Open `IoT.Front` and sign in with your tenant credentials (on a fresh **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** deployment, the seeded administrator is prompted to rotate `SEED_ADMIN_PASSWORD` immediately on first login).
2. `authStore` initializes the active `Tenant` and optional hierarchical `Customer` space, opens the authenticated SignalR WebSocket to `/hubs/fleet`, and transparently refreshes expired access tokens via `POST /api/v1/auth/refresh`.

### Step 2: 11-State Multi-Transport Device Onboarding
Navigate to **Inventory → Add Device** (or `/onboarding`) and select the onboarding method matching your hardware:
1. **Proximity Bluetooth (`Web Bluetooth GATT`)**: Hold the physical button on an ESP32 device (`Relay-Wifi`, `GPS-ESP32`, `GLP_Presure`, `Toour`, `Fligo`, `GV50CG`) for `5.0 s` until the LED double-blinks, click **Scan Nearby Devices** in Chrome/Edge, verify hardware identity, enter 2.4 GHz Wi-Fi or cellular APN credentials (automatically skipped in `adopt_only` mode), and watch the wizard complete cloud claiming automatically.
2. **USB Serial Provisioning (`Web Serial`)**: Connect an ESP32/ESP8266 over USB (`115200` baud) to inject broker, Wi-Fi/APN, and `bind_token` parameters directly from the browser.
3. **Cellular Tracker / Security Code (`IMEI`)**: Select the manufacturer/model profile (e.g., `Queclink GV50CG`, `SEEWORLD R12L-F`, `Coban TK103`), enter the 15-digit `IMEI`, and copy the displayed **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** TCP gateway host and port (`:5001..:5027`).

### Step 3: Real-Time SignalR Synchronization & Tactile Actuation
1. Open any smart switch or actuator in **Device Detail** (`/devices/:id`).
2. Toggle individual channels (`1..4`) or `All ON / All OFF` using `TactileSwitchControl`.
3. **IoT.Front** dispatches a monotonic `sequence` + `commandId` request to `POST /api/v1/devices/{id}/commands`, displays pending feedback, and reconciles the UI as soon as the hardware's `CommandAckReceived` (`APPLIED`) arrives via SignalR.
4. Configure power-on `StartupMode` (`Off`, `On`, `Stay`), `Pulse` auto-shutoff width (`500 ms` steps), and up to `8` persistent UTC timers directly from the device settings tab.

### Step 4: Live Fleet Maps, Geofencing & Route Playback
1. Navigate to **Fleet** or **Maps** to view all GNSS and cellular-LBS assets in real time.
2. Inspect live speed, heading, ignition state, and positioning source (`GPS` vs `Cellular LBS`), draw circular or polygon geofences, and replay historical PostGIS route trajectories with stop/idling markers.

### Step 5: Industrial Telemetry Analytics & Signed OTA Rollouts
1. Inspect EKF-filtered LPG tank volume (`liters_15c`), sensor health scores, or `CSE7766` electrical power curves in **Telemetry** and export sanitized CSV reports in **Reports**.
2. Navigate to **Firmware** (`/firmware`), upload a compiled `.bin` binary, select target devices, and trigger a signed `HMAC-SHA256` chunked OTA campaign with live progress bars.

---

## Prerequisites

- **Node.js**: `>= 20.x`
- **Package Manager**: **pnpm** (`>= 9.x` / `10.x`)
- **Backend**: Running **[IoT.Api](https://github.com/JorgeGBeltre/IoT.Api)** instance (default `http://localhost:5000`)
- **Docker**: `>= 24.x` with Docker Compose v2 *(for containerized deployments)*

---

## Step-by-Step Configuration (`.env`)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Review the environment variables:

| Variable | Description | Default Value |
|---|---|---|
| `VITE_API_URL` | Base REST API path (**keep relative `/api/v1`** so Vite dev proxy and production Nginx route same-origin without CORS issues) | `/api/v1` |
| `VITE_SIGNALR_URL` | Real-time SignalR hub path (**keep relative `/hubs/fleet`**) | `/hubs/fleet` |
| `VITE_MAPBOX_TOKEN` | Optional public Mapbox GL token (`pk.*`); when empty, the UI falls back automatically to Leaflet / OpenStreetMap | `""` |
| `FRONTEND_PORT` | Host port exposed by Docker Compose | `3000` |

---

## Step-by-Step Local Development (`pnpm`)

1. **Install dependencies**:
   ```bash
   pnpm install
   ```

2. **Start the Vite development server with HMR** (proxies `/api` and `/hubs` to `http://localhost:5000`):
   ```bash
   pnpm run dev
   ```

3. **Type-check and build the production bundle**:
   ```bash
   pnpm run build
   ```

4. **Preview the production bundle locally**:
   ```bash
   pnpm run preview
   ```

---

## Automated Verification & Testing

Run the automated standardization, Liquid Crystal palette parity, and security test suite plus full TypeScript/Vite compilation:

```bash
pnpm test
pnpm run build
```

---

## Production Deployment with Docker & TLS

### Standard HTTP Reverse-Proxy Deployment

```bash
# Build image and launch container on http://localhost:3000
docker compose up -d --build

# Inspect container logs
docker compose logs -f

# Stop service
docker compose down
```

### Production HTTPS / TLS Deployment (`docker-compose.tls.yml`)

> [!TIP]
> **Web Bluetooth (`navigator.bluetooth`) and Web Serial (`navigator.serial`) require a Secure Context (`https://` or `http://localhost`)**. Use the TLS overlay when deploying `IoT.Front` over a LAN IP or public domain.

1. Place `fullchain.pem` and `privkey.pem` inside `./certs/` (see [certs/README.md](certs/README.md)).
2. Launch with the TLS Compose overlay:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d --build
   ```

---

## License

This project is licensed under the **MIT License**.

---

## Contact

Author: **Jorge Gaspar Beltre Rivera**  
Project: **IoT.Front — Multi-Tenant Web Administration & Real-Time Fleet Console**

<p align="center">
  <a href="https://www.linkedin.com/in/jorge-gaspar-beltre-rivera/" target="_blank"><img src="https://user-images.githubusercontent.com/74038190/235294012-0a55e343-37ad-4b0f-924f-c8431d9d2483.gif" alt="LinkedIn" width="100"></a>
  <a href="https://github.com/JorgeGBeltre" target="_blank"><img src="https://user-images.githubusercontent.com/74038190/212257468-1e9a91f1-b626-4baa-b15d-5c385dfa7ed2.gif" alt="GitHub" width="100"></a>
  <a href="mailto:Jorgegaspar3021@gmail.com"><img src="https://user-images.githubusercontent.com/74038190/216122065-2f028bae-25d6-4a3c-bc9f-175394ed5011.png" alt="E-Mail" width="100"></a>
</p>

## Support

This project is developed independently. Even a small contribution helps me dedicate more time to development, testing, and releasing new features.

<p align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=2VLA8BWT967LU">
    <img src="https://www.paypalobjects.com/webstatic/icon/pp258.png"
         alt="Donate with PayPal"
         height="60">
  </a>
</p>
