# TLS / HTTPS en producción (B1)

El frontend nginx es el **borde**: termina TLS y hace proxy same-origin a `/api` y `/hubs`
del backend. El backend ya confía en `X-Forwarded-Proto` (ForwardedHeaders en `Program.cs`),
así que al entrar por HTTPS, `Request.IsHttps = true` en la API.

Esto es **opt-in y no disruptivo**: la config base (`nginx.conf`, HTTP:80) y el despliegue de
desarrollo quedan intactos. TLS se activa con el overlay de compose + certificados.

## Archivos

| Archivo | Rol |
|---|---|
| `nginx.tls.conf` | Config nginx de producción: `:80` redirige a HTTPS (y sirve el reto ACME + healthcheck), `:443` sirve la app con HSTS y TLS 1.2/1.3. |
| `docker-compose.tls.yml` | Overlay: publica `:443`, monta los certificados y reemplaza la config por `nginx.tls.conf`. |
| `certs/` | Aquí van `fullchain.pem` y `privkey.pem`. **No se commitean** (ver `.gitignore`). |
| `certbot/` | Webroot del reto HTTP-01 de ACME (`./certbot/.well-known/acme-challenge/`). |

## Arrancar con TLS

> **Antes de arrancar**: pon los certificados en `./certs` (`fullchain.pem`, `privkey.pem`).
> Sin ellos nginx **no arranca** (entra en crash/restart loop) — pero sólo con el overlay; el
> despliegue base (HTTP) no se ve afectado. Para pruebas, usa la Opción C (autofirmado) más abajo.

```bash
# Desde IoT.Front/, con los certificados ya en ./certs:
docker compose -f docker-compose.yml -f docker-compose.tls.yml up -d
```

- El overlay publica **80** (redirección a HTTPS + reto ACME) y **443** (app) directamente
  (vía `ports: !override`; no depende de `FRONTEND_PORT`).
- Abre **80 y 443** en el firewall del host.
- La API y el broker/gateways del backend no cambian.

## Aprovisionar certificados

### Opción A — Let's Encrypt con certbot (webroot, recomendada)

El reto HTTP-01 se sirve por el puerto 80 desde `./certbot` (ver `location /.well-known/acme-challenge/`
en `nginx.tls.conf`). Con el frontend ya levantado y el puerto 80 alcanzable desde Internet:

```bash
# Emisión inicial (sustituye dominio y email). Monta ./certbot (webroot) y ./letsencrypt,
# donde certbot PERSISTE los certificados (./letsencrypt está en .gitignore):
docker run --rm \
  -v "$PWD/certbot:/var/www/certbot" \
  -v "$PWD/letsencrypt:/etc/letsencrypt" \
  certbot/certbot certonly --webroot -w /var/www/certbot \
  -d app.tu-dominio.com --email ops@tu-dominio.com --agree-tos --no-eff-email

# certbot deja los certs en ./letsencrypt/live/app.tu-dominio.com/. Copia (o enlaza)
# fullchain.pem y privkey.pem a ./certs, que es lo que monta el overlay:
cp "letsencrypt/live/app.tu-dominio.com/fullchain.pem" certs/fullchain.pem
cp "letsencrypt/live/app.tu-dominio.com/privkey.pem"   certs/privkey.pem

# Recarga nginx para tomar el certificado nuevo:
docker exec iot-frontend-app nginx -s reload
```

> Nota: un flujo robusto usa un servicio certbot dedicado en el compose (volúmenes compartidos
> y `certbot renew` periódico). Lo anterior es el mínimo manual; adáptalo a tu orquestador.

### Opción B — Certificado de una CA comercial / ya existente

Coloca los PEM en `./certs/`:

- `fullchain.pem` = certificado del servidor **+ la cadena intermedia** (en ese orden).
- `privkey.pem` = clave privada (sin passphrase).

### Opción C — Autofirmado (sólo staging/pruebas; el navegador avisará)

```bash
mkdir -p certs
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout certs/privkey.pem -out certs/fullchain.pem \
  -subj "/CN=localhost"
```

## Renovación

Let's Encrypt caduca a los 90 días. Programa la renovación (cron/systemd timer) montando los
MISMOS volúmenes que la emisión, re-copia los PEM a `./certs` y recarga nginx:

```bash
docker run --rm \
  -v "$PWD/certbot:/var/www/certbot" \
  -v "$PWD/letsencrypt:/etc/letsencrypt" \
  certbot/certbot renew
cp "letsencrypt/live/app.tu-dominio.com/fullchain.pem" certs/fullchain.pem
cp "letsencrypt/live/app.tu-dominio.com/privkey.pem"   certs/privkey.pem
docker exec iot-frontend-app nginx -s reload
```

- Prueba la renovación sin emitir de verdad: añade `--dry-run` al comando `renew`.

## HSTS — advertencias

- `nginx.tls.conf` envía `Strict-Transport-Security: max-age=63072000; includeSubDomains`.
  El navegador **recuerda** forzar HTTPS durante ese tiempo (2 años): **no habilites HSTS hasta
  confirmar que HTTPS funciona** en todo el dominio, o dejarás a los clientes sin poder entrar por HTTP.
- `includeSubDomains` exige que **todos** los subdominios del dominio sirvan HTTPS. Si tienes
  subdominios sólo-HTTP, quítalo.
- `preload` (enviar el dominio a la lista precargada de los navegadores) es un compromiso difícil
  de revertir: **no está activado**. Añádelo sólo si entiendes las implicaciones.

## Verificación

- `https://tu-dominio` carga la app; `http://tu-dominio` redirige a HTTPS (301).
- `http://tu-dominio/healthz` responde 200 (lo usa el healthcheck del contenedor y no se redirige).
- Comprueba la nota TLS con SSL Labs o `nmap --script ssl-enum-ciphers -p 443 tu-dominio`.
