FROM node:22-bookworm-slim AS build

WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=postgresql://child_progress:local_dev_password@db:5432/child_progress
ENV APP_TIMEZONE=Asia/Kolkata
RUN npx prisma generate && npm run build && rm -rf .next/cache

FROM node:22-bookworm-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY prisma ./prisma
COPY src/server/auth/password.ts ./src/server/auth/password.ts
COPY src/server/goals/rules.ts ./src/server/goals/rules.ts
COPY docker/entrypoint.sh ./docker/entrypoint.sh
COPY worker.mjs ./worker.mjs
COPY assets ./assets
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.ts ./next.config.ts

RUN npx prisma generate

EXPOSE 3000
CMD ["sh", "docker/entrypoint.sh"]
