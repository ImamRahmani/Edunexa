# Multi-stage Dockerfile untuk Backend API Edunexa Home (Node.js 20 LTS)
# Saat TASK-002/TASK-003, stage ini akan diperbarui untuk NestJS + Prisma build.
FROM node:20-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY apps/api/package.json ./
COPY apps/api/src ./src

# Siapkan struktur volume privat dengan kepemilikan non-root
RUN mkdir -p /data/edunexa_storage/pdfs /data/edunexa_storage/images \
    && chown -R node:node /app /data/edunexa_storage

USER node

EXPOSE 3000

CMD ["node", "src/main.js"]
