# ==============================================================================
# Multi-stage Dockerfile for IoT SaaS Frontend (React + Vite + TypeScript)
# Standalone container build (context: .)
# Reference pattern: C:\Users\Jorge\Desktop\Ecf\Ecf.Front\Dockerfile (pnpm)
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Install Dependencies
# ------------------------------------------------------------------------------
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Instalar pnpm (versión estándar unificada del entorno)
RUN npm install -g pnpm@12.3.4

# Copiar manifiestos de paquetes
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml* .npmrc* ./
RUN pnpm install

# ------------------------------------------------------------------------------
# Stage 2: Build Application
# ------------------------------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app

# Instalar pnpm
RUN npm install -g pnpm@12.3.4

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Argumentos de compilación para Vite
# Defaults RELATIVOS: la SPA llama same-origin y nginx hace proxy a /api y /hubs.
# Las URLs absolutas localhost sólo valen en 'vite dev', no en el contenedor de prod
# (provocan CORS y fallo de SignalR). Sobre-escribibles por build arg si hiciera falta.
ARG VITE_API_URL=/api/v1
ARG VITE_SIGNALR_URL=/hubs/fleet
ARG VITE_MAPBOX_TOKEN="pk.eyJ1Ijoiam9yZ2VnYXNwYXIzMDIxIiwiYSI6ImNtdml5M204NTBhenMyeHB4NzFyMm1nc2kifQ.SzUTRfu0yhXFv5EiJAUBKQ"

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_SIGNALR_URL=$VITE_SIGNALR_URL
ENV VITE_MAPBOX_TOKEN=$VITE_MAPBOX_TOKEN
ENV NODE_ENV=production

# Compilar SPA estático a /app/dist usando pnpm
RUN pnpm run build

# ------------------------------------------------------------------------------
# Stage 3: Production Web Server (High-Performance Nginx Alpine)
# ------------------------------------------------------------------------------
FROM nginx:1.27-alpine AS runner

# Remover configuración por defecto
RUN rm -rf /etc/nginx/conf.d/default.conf /usr/share/nginx/html/*

# Copiar configuración optimizada con SPA fallback y security headers
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar artefactos estáticos compilados
COPY --from=builder /app/dist /usr/share/nginx/html

# Exponer puerto HTTP del contenedor
EXPOSE 80

# Healthcheck nativo
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:80/healthz || exit 1

# Iniciar servidor web Nginx en foreground
CMD ["nginx", "-g", "daemon off;"]
