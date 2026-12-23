FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1
COPY LICENSE ./

FROM base AS database
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# Migration scripts run directly on Node 24 and don't need Nuxt's postinstall.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server/db/ ./server/db/
COPY drizzle/ ./drizzle/
USER node
CMD ["npm", "run", "db:migrate"]

FROM base AS build
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY nuxt.config.ts tsconfig.json ./
COPY app/ ./app/
COPY public/ ./public/
COPY server/ ./server/
RUN npm run build

FROM base AS web
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=3000
COPY --from=build /app/.output/ ./.output/
RUN mkdir uploads && chown node:node uploads
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.NITRO_PORT + '/api/health').then(r => r.json()).then(s => process.exit(s.database === 'ready' ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]
