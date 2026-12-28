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

# Only what the bundled worker leaves out of its files; scripts/build-worker.mjs reads the same list.
FROM package-manager AS worker-dependencies
COPY tools/worker-runtime/package.json tools/worker-runtime/pnpm-lock.yaml tools/worker-runtime/pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
  pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --prod

# The PDF only needs the headless shell. Playwright's --with-deps would add the full browser's X server
# and, with it, Mesa and LLVM. The fonts are the ones it installs, so reports keep their glyphs.
# amd64 and arm64 need slightly different libraries, so the list covers both; ldd fails the build if a
# new browser version needs another one. Debian installs a video driver and LLVM (177 MB) with libgbm1,
# which only loads them to draw on a graphics card.
FROM node:26.15.1-trixie-slim AS worker-base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libdbus-1-3 libexpat1 \
    libfontconfig1 libgbm1 libglib2.0-0t64 libnspr4 libnss3 libx11-6 libxcb1 libxcomposite1 \
    libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 \
    fonts-freefont-ttf fonts-ipafont-gothic fonts-liberation fonts-noto-color-emoji \
    fonts-tlwg-loma-otf fonts-unifont fonts-wqy-zenhei \
  && dpkg --purge --force-depends mesa-libgallium libllvm19 libz3-4 \
  && rm -rf /var/lib/apt/lists/*
RUN --mount=type=bind,from=worker-dependencies,source=/app/node_modules,target=/app/node_modules \
  node node_modules/playwright/cli.js install chromium-headless-shell \
  && shell="$(find /ms-playwright -type f -name chrome-headless-shell -o -type f -name headless_shell)" \
  && test -x "$shell" \
  && ldd "$shell" >/tmp/libraries \
  && ! grep 'not found' /tmp/libraries \
  && rm /tmp/libraries

FROM worker-base AS worker-development
ENV NODE_ENV=development WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
COPY --from=dependencies /app/node_modules ./node_modules
COPY --chown=node:node . .
USER node
CMD ["node", "--import", "tsx", "scripts/worker.mts"]

FROM worker-base AS worker
ENV NODE_ENV=production WORKER_HEALTH_FILE=/tmp/vintilha-worker-health
COPY --from=worker-dependencies /app ./
COPY --from=worker-build --chown=node:node /app/dist ./dist
USER node
HEALTHCHECK --interval=15s --timeout=10s --start-period=20s CMD node dist/check-worker.mjs
CMD ["node", "dist/worker.mjs"]

# Same PostgreSQL version as compose.production.yaml: pg_dump must not be older than the server.
FROM postgres:18.7-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5 AS backup-client

# Only pg_dump leaves the PostgreSQL image, which carries the whole server and LLVM. Both images use
# the same Alpine release, and running pg_dump here fails the build if a library is missing.
# supercronic schedules without root and sends the job's output to the container log.
FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS backup
RUN apk add --no-cache age bash curl rclone supercronic tzdata \
    keyutils-libs krb5-libs libcom_err libcrypto3 libldap libsasl libssl3 lz4-libs zlib zstd-libs \
  && addgroup -S -g 70 postgres && adduser -S -D -H -u 70 -G postgres postgres
COPY --from=backup-client /usr/local/bin/pg_dump /usr/local/bin/
COPY --from=backup-client /usr/local/lib/libpq.so.5 /usr/local/lib/
RUN pg_dump --version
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
