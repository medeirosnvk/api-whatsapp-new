# Deploy (Docker na VPS)

Exemplo avançado, para um servidor com proxy Caddy em rede Docker própria. Para instalar do zero, siga o [README da raiz](../README.md), que usa `docker-compose.local.yml`. Ajuste caminhos e rede ao seu ambiente.

Um container (Node 20 + Chromium + ffmpeg-static) na rede do proxy Caddy, sem porta publicada no host. O HTTPS fica no Caddy (`TLS=proxy`).

| O quê | Onde |
| --- | --- |
| Código | `/opt/affectio/src/whatsapp-new` |
| Variáveis | `/srv/affectio/whatsapp-new.env` (modo 600) |
| Sessões, estado, QR Codes e mídias | `/srv/affectio/whatsapp-new/{auth,data,qrcodes,media}` |
| Backup diário (cron, 7 dias) | `deploy/backup.sh`, em `/srv/affectio/whatsapp-new/backups` |
| Site no proxy | modelo em `deploy/whatsapp.caddy.exemplo` |

## Primeira vez

1. DNS: registro A do subdomínio para o IP da VPS.
2. Na VPS, criar o arquivo de variáveis (`umask 077`) com `API_KEY` (`openssl rand -hex 32`), `PUBLIC_URL=https://whatsapp.seu-dominio.com` e `QR_TIMEOUT_MINUTES=5`.
3. Copiar o modelo do Caddy para `tenants.d`, ajustar o domínio e rodar `caddy-reload.sh`.
4. Agendar `deploy/backup.sh` no cron.

## Publicar

```bash
VPS=usuario@host ./deploy/deploy.sh   # ou VPS=... em deploy/.env.local (fora do git)
```

O deploy exige git limpo e igual a `origin/main`, passa por lint, `node --check` e build do front, e termina com o smoke de `deploy/smoke.js` dentro do container. O restart reconecta as sessões.
