# syntax=docker/dockerfile:1
FROM node:22.22.3-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS development
ENV NODE_ENV=development
COPY --chown=node:node . .
RUN mkdir -p .next && chown node:node .next
USER node
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM dependencies AS build
COPY . .
RUN npm run build

FROM dependencies AS worker-build
COPY . .
RUN npm run worker:build

FROM dependencies AS homolog-tools-build
COPY . .
RUN npm run homolog-tools:build

FROM node:22.22.3-bookworm-slim AS homolog-tools
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY tools/homolog-runtime/package.json tools/homolog-runtime/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=homolog-tools-build --chown=node:node /app/dist/homolog-tools ./dist/homolog-tools
COPY --chown=node:node migrations ./migrations
ENV NODE_ENV=development
USER node

FROM node:22.22.3-bookworm-slim AS worker-base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
RUN npx --no-install playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/*

FROM worker-base AS worker-development
ENV NODE_ENV=development WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
COPY --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node . .
USER node
CMD ["npm", "run", "worker:dev"]

FROM worker-base AS worker
ENV NODE_ENV=production WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
COPY --from=worker-build --chown=node:node /app/dist ./dist
USER node
HEALTHCHECK --interval=15s --timeout=10s --start-period=20s CMD node dist/check-worker.mjs
CMD ["npm", "run", "worker:start"]

# Same PostgreSQL version as compose.production.yaml: pg_dump must not be older than the server.
# supercronic schedules without root and sends the job's output to the container log.
FROM postgres:18.6-alpine@sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b AS backup
RUN apk add --no-cache age bash curl rclone supercronic tzdata
COPY docker/backup/crontab /etc/vintilha-backup.crontab
COPY --chmod=0755 docker/backup/backup.sh /usr/local/bin/backup.sh
ENV TZ=America/Sao_Paulo
USER postgres
ENTRYPOINT ["backup.sh"]
CMD ["cron"]

FROM node:22.22.3-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
