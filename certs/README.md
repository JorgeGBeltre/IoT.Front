# Production TLS Certificates

Place the TLS certificate files mounted by `docker-compose.tls.yml` into `/etc/nginx/certs` here:

- `fullchain.pem` — Server certificate **plus intermediate CA chain**.
- `privkey.pem` — Unencrypted private key (no passphrase).

These files are intentionally excluded from version control (see `../.gitignore`). Refer to `../TLS.md` for certificate provisioning instructions (Let's Encrypt / ACME, commercial CA, or staging self-signed certificates).
