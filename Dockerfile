# syntax=docker/dockerfile:1
ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# `prepare` sets a git hook path and needs no git here.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
# The fixtures directory may not exist yet. The runtime stage copies it from here.
RUN mkdir -p fixtures && pnpm build

FROM node:${NODE_VERSION}-slim AS runtime
ARG APP_COMMIT=
ENV APP_COMMIT=${APP_COMMIT}
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
WORKDIR /app
RUN groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/fixtures ./fixtures
# Defaults for every key. A variable set on the container wins over this file.
COPY --from=build --chown=app:app /app/.env.example ./.env.example
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# HOSTNAME is set here, not with ENV: some platforms set it to the container name and Next then binds to that name only.
CMD ["sh", "-c", "HOSTNAME=0.0.0.0 exec node --env-file=.env.example server.js"]
