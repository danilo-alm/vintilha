# syntax=docker/dockerfile:1
# Node.js 26 has no Corepack: npm, which comes with the image, installs the pnpm of package.json.
FROM node:26.15.1-trixie-slim AS package-manager
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json /tmp/package.json
RUN npm install --global --no-audit --no-fund "$(node -p 'require("/tmp/package.json").packageManager')" \
  && rm /tmp/package.json

FROM package-manager AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm install --store-dir /var/cache/pnpm --frozen-lockfile

FROM dependencies AS development
ENV NODE_ENV=development
COPY --chown=node:node . .
RUN mkdir -p .next && chown node:node .next
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "dev", "--webpack", "--hostname", "0.0.0.0"]

FROM dependencies AS build
COPY . .
RUN pnpm build

FROM dependencies AS worker-build
COPY . .
RUN pnpm worker:build

FROM dependencies AS homolog-tools-build
COPY . .
RUN pnpm homolog-tools:build

FROM package-manager AS homolog-tools-dependencies
COPY tools/homolog-runtime/package.json tools/homolog-runtime/pnpm-lock.yaml tools/homolog-runtime/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --prod

FROM node:26.15.1-trixie-slim AS homolog-tools
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=homolog-tools-dependencies /app ./
COPY --from=homolog-tools-build --chown=node:node /app/dist/homolog-tools ./dist/homolog-tools
COPY --chown=node:node migrations ./migrations
ENV NODE_ENV=development
USER node

FROM package-manager AS worker-dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --prod

FROM node:26.15.1-trixie-slim AS worker-base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=worker-dependencies /app ./
RUN node node_modules/playwright/cli.js install --with-deps chromium && rm -rf /var/lib/apt/lists/*

FROM worker-base AS worker-development
ENV NODE_ENV=development WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
# Replaced, not merged: the links of the two installs differ.
RUN rm -rf node_modules
COPY --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node . .
USER node
CMD ["node", "--import", "tsx", "scripts/worker.mts"]

FROM worker-base AS worker
ENV NODE_ENV=production WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
COPY --from=worker-build --chown=node:node /app/dist ./dist
USER node
HEALTHCHECK --interval=15s --timeout=10s --start-period=20s CMD node dist/check-worker.mjs
CMD ["node", "dist/worker.mjs"]

# Same PostgreSQL version as compose.production.yaml: pg_dump must not be older than the server.
# supercronic schedules without root and sends the job's output to the container log.
FROM postgres:18.7-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5 AS backup
RUN apk add --no-cache age bash curl rclone supercronic tzdata
COPY docker/backup/crontab /etc/vintilha-backup.crontab
COPY --chmod=0755 docker/backup/backup.sh /usr/local/bin/backup.sh
ENV TZ=America/Sao_Paulo
USER postgres
ENTRYPOINT ["backup.sh"]
CMD ["cron"]

FROM node:26.15.1-trixie-slim AS production
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
