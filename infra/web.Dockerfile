# Multi-stage Dockerfile untuk Caddy + Static Bundle Panel Web Edunexa Home
# Saat TASK-004, stage node:20-alpine akan membangun bundle React/Vite ke /srv/web.
FROM node:20-alpine AS web-static
WORKDIR /web
COPY apps/web/ ./

FROM caddy:2-alpine AS runtime
COPY --from=web-static /web/index.html /srv/web/index.html
COPY infra/Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
