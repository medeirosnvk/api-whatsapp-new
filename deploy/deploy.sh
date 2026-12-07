#!/usr/bin/env bash
# Publica a main na VPS. Trava: git limpo e enviado, lint, node --check, build do front; na VPS, smoke no container.
#   VPS=usuario@host ./deploy/deploy.sh   (ou defina VPS em deploy/.env.local)
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -f deploy/.env.local ] || . deploy/.env.local
: "${VPS:?defina VPS=usuario@host (ambiente ou deploy/.env.local)}"
REPO="${REPO:-$(git remote get-url origin)}"
DIR="${DIR:-/opt/affectio/src/whatsapp-new}"

echo "== trava"
[ -z "$(git status --porcelain)" ] || { echo "há alterações sem commit"; exit 1; }
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "HEAD diferente de origin/main"; exit 1; }
npm run lint --silent
find src deploy -name '*.js' -not -path 'src/media/*' -print0 | xargs -0 -n1 node --check
npm --prefix web ci --no-audit --no-fund --silent
npm --prefix web run build --silent

echo "== VPS"
ssh -o BatchMode=yes "$VPS" "bash -s -- '$DIR' '$REPO' '$(git rev-parse HEAD)'" <<'REMOTO'
set -euo pipefail
DIR="$1"; REPO="$2"; SHA="$3"
ENV_FILE=/srv/affectio/whatsapp-new.env
DATA=/srv/affectio/whatsapp-new
[ -f "$ENV_FILE" ] || { echo "falta $ENV_FILE (veja deploy/README.md)"; exit 1; }
[ -d "$DIR/.git" ] || git clone -q "$REPO" "$DIR"
git -C "$DIR" fetch -q origin main
git -C "$DIR" checkout -q main
git -C "$DIR" merge -q --ff-only "$SHA"
mkdir -p "$DATA"/{auth,data,qrcodes,media}
chmod 700 "$DATA/auth" "$DATA/data"
compose() { docker compose -f "$DIR/deploy/docker-compose.yml" "$@"; }
compose build -q
docker image inspect whatsapp-new:latest >/dev/null
compose up -d
for i in $(seq 1 40); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' whatsapp-new)" = healthy ] && break
  [ "$i" -lt 40 ] || { echo "container não ficou saudável"; docker logs --tail 30 whatsapp-new; exit 1; }
  sleep 3
done
docker exec -i -w /app -e NODE_PATH=/app/node_modules whatsapp-new node - < "$DIR/deploy/smoke.js"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' whatsapp-new
REMOTO
echo "== publicado $(git rev-parse --short HEAD)"
