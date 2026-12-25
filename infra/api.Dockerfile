# Multi-stage Dockerfile untuk Backend API Edunexa Home (NestJS + Prisma, Node.js 20 LTS)
FROM node:20-alpine AS builder

RUN apk add --no-cache openssl
WORKDIR /app

COPY apps/api/package.json apps/api/package-lock.json ./
RUN npm install --no-audit --no-fund --maxsockets=4 --fetch-timeout=120000 --fetch-retries=5

COPY apps/api/prisma ./prisma
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json ./
COPY apps/api/src ./src

RUN npx prisma generate && npm run build
RUN npm prune --omit=dev

FROM node:20-alpine AS runtime

RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist

# Siapkan struktur volume privat dengan kepemilikan non-root
RUN mkdir -p /data/edunexa_storage/pdfs /data/edunexa_storage/images \
    && chown -R node:node /app /data/edunexa_storage

USER node

EXPOSE 3000

CMD ["node", "dist/main.js"]
