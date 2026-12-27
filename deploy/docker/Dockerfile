# syntax=docker/dockerfile:1
# Self-hosted Folioma, built from the repository root by deploy/docker/docker-compose.yml:
#   db  — PostgreSQL that creates the schema on the first start of an empty volume
#   api — Express backend with its node-cron jobs
#   web — Caddy serving the web app and proxying the API on the same origin

FROM node:22-bookworm-slim AS node
WORKDIR /app

# Package manifests only, so that npm ci stays cached until a dependency changes.
FROM node AS manifests
COPY . .
RUN find . -type f ! -name package.json ! -name package-lock.json -delete \
 && find . -type d -empty -delete

# apps/shared resolves its dependencies through the root node_modules that the site-vitrine
# install provides, so the web build needs that workspace installed too.
FROM node AS build
COPY --from=manifests /app ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund \
      --workspace=@folioma/backend --workspace=@folioma/web --workspace=@folioma/site-vitrine
COPY . .
RUN npm run build:libs && npm run build:backend \
 && mkdir -p /runtime/apps/backend \
 && cp -R apps/backend/dist /runtime/apps/backend/ \
 && for lib in libs/*; do mkdir -p "/runtime/$lib" && cp -R "$lib/dist" "/runtime/$lib/"; done

FROM build AS build-web
# Inlined in the static export: the public URL of the instance followed by /api.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID
RUN test -n "$NEXT_PUBLIC_API_URL" && npm run build:web

FROM node AS api-deps
COPY --from=manifests /app ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --no-audit --no-fund --workspace=@folioma/backend

FROM node AS api
COPY --from=api-deps /app ./
COPY --from=build /runtime ./
USER node
EXPOSE 3000
CMD ["node", "apps/backend/dist/index.js"]

FROM postgres:17 AS db
COPY apps/backend/migrations.txt /folioma/migrations.txt
COPY apps/backend/drizzle /folioma/drizzle
COPY apps/backend/src/migrations /folioma/src/migrations
COPY deploy/docker/initdb.sh /docker-entrypoint-initdb.d/10-folioma.sh

FROM caddy:2 AS web
COPY deploy/docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build-web /app/apps/web/out /srv/app
