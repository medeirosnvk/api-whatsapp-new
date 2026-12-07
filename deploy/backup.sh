#!/usr/bin/env bash
# Backup diário na VPS (cron): sessões (sem os caches do Chromium), clientData.json e mídias. Guarda 7 dias.
set -euo pipefail
B="${DATA_ROOT:-/srv/affectio/whatsapp-new}"
D="$B/backups"
mkdir -p "$D"
chmod 700 "$D"
umask 077
rc=0
tar -czf "$D/whatsapp-$(date +%Y%m%d-%H%M).tar.gz" -C "$B" --exclude='*Cache*' --exclude='Singleton*' auth data media || rc=$?
# 1 = arquivo mudou durante a leitura (sessão em uso): o pacote é gerado mesmo assim
[ "$rc" -le 1 ] || exit "$rc"
find "$D" -maxdepth 1 -name 'whatsapp-*.tar.gz' -mtime +7 -delete
