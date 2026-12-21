# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Install dependencies (supports both package-lock.json and clean package.json installs)
FROM base AS deps
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# Development / local stage (runs Next.js dev server with Fast Refresh)
FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

# Production build stage
FROM deps AS build
COPY . .
RUN npm run build

# Hardened Next.js standalone production runtime stage
FROM base AS prod
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=build /app/public ./public
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

RUN chown -R node:node /app
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]

# Standalone market collector worker stage (separate container from Next.js web app)
FROM deps AS collector
ENV NODE_ENV=production
COPY drizzle ./drizzle
COPY tsconfig.json ./tsconfig.json
COPY src/db ./src/db
COPY src/types.ts ./src/types.ts
COPY src/lib/collector ./src/lib/collector
COPY src/lib/server/events.ts ./src/lib/server/events.ts
COPY src/lib/server/marketRecommendations.ts ./src/lib/server/marketRecommendations.ts
COPY src/lib/server/marketRecommendationSignalCache.ts ./src/lib/server/marketRecommendationSignalCache.ts
COPY src/worker ./src/worker
RUN chown -R node:node /app
USER node
CMD ["npx", "tsx", "src/worker/collector.ts"]
