# Multi-stage Dockerfile untuk Caddy + Static Bundle Panel Web Edunexa Home (React + Vite)
FROM node:20-alpine AS web-builder

WORKDIR /web
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm install --no-audit --no-fund --maxsockets=4 --fetch-timeout=120000 --fetch-retries=5

COPY apps/web/ ./
RUN npm run build

FROM caddy:2-alpine AS runtime
COPY --from=web-builder /web/dist /srv/web
COPY infra/Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
