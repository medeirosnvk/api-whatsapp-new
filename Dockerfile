FROM node:20-bookworm-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM node:20-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-color-emoji ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY src ./src
COPY --from=web /app/web/dist ./web/dist
# Pastas que a API grava em execução (as persistentes são montadas pelo compose)
RUN mkdir -p .wwebjs_auth .wwebjs_cache qrcodes src/media data \
  && touch error.log \
  && chown node:node .wwebjs_auth .wwebjs_cache qrcodes src/media data error.log
COPY --chmod=755 deploy/entrypoint.sh /usr/local/bin/entrypoint.sh
USER node
ENTRYPOINT ["entrypoint.sh"]
CMD ["node", "src/server.js"]
