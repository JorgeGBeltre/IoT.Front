# Certificados TLS (producción)

Coloca aquí los certificados que monta `docker-compose.tls.yml` en `/etc/nginx/certs`:

- `fullchain.pem` — certificado del servidor **+ la cadena intermedia**.
- `privkey.pem` — clave privada (sin passphrase).

**NO** se commitean (ver `../.gitignore`). Ver `../TLS.md` para el aprovisionamiento
(Let's Encrypt/ACME, CA comercial o autofirmado para staging).
