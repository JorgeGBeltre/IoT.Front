# IoT SaaS Platform — Frontend (IoT.Front)

Interfaz de administración web moderna para la plataforma IoT SaaS, construida con **React 18**, **Vite**, **TypeScript**, **Zustand**, **Tailwind/Vanilla CSS tokens**, y **SignalR**.

---

## 🚀 Requisitos

- **Node.js**: >= 20.x
- **Gestor de paquetes**: **pnpm** (v12.3.4 recomendado)
- **Docker**: >= 24.x y Docker Compose v2 (para despliegue en contenedores)

---

## ⚙️ Configuración (.env)

Copia `.env.example` a `.env`:

```bash
cp .env.example .env
```

Variables disponibles:

| Variable | Descripción | Valor por defecto |
|---|---|---|
| `VITE_API_URL` | URL base de los endpoints REST | `http://localhost:5000/api/v1` |
| `VITE_SIGNALR_URL` | URL del hub SignalR en tiempo real | `http://localhost:5000/hubs/fleet` |
| `VITE_MAPBOX_TOKEN` | Token público para Mapbox GL (opcional) | `""` |
| `FRONTEND_PORT` | Puerto expuesto en el host vía Docker | `3000` |

---

## 💻 Desarrollo local (pnpm)

```bash
# Instalar dependencias con pnpm
pnpm install

# Iniciar servidor de desarrollo con HMR
pnpm run dev

# Compilar para producción con Typecheck
pnpm run build
```

---

## 🐳 Despliegue con Docker (Independiente)

Construye y levanta el contenedor con Docker Compose:

```bash
# Construir imagen y levantar servicio
docker compose up -d --build

# Ver logs del contenedor
docker compose logs -f

# Detener servicio
docker compose down
```

El frontend estará disponible en `http://localhost:3000`.
