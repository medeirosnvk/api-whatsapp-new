#!/bin/sh
# Trava de perfil que sobra quando o container é recriado impede o Chromium de abrir a sessão
find /app/.wwebjs_auth -maxdepth 3 -name 'Singleton*' -delete 2>/dev/null || true
exec "$@"
