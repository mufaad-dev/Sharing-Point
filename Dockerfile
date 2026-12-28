# ---- Build ----
FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Dependencies first, so changing the code doesn't download them again.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

COPY . .
# Compilers, the Prisma command line and other build tools stay behind.
RUN npm run build \
 && npm prune --omit=dev --omit=optional --omit=peer --ignore-scripts --no-audit --no-fund

# ---- Run ----
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL=file:/app/data/sharing-point.db \
    STORAGE_DIR=/app/attachments

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/prisma/migrations ./prisma/migrations
COPY --from=build /app/bin ./bin
COPY --from=build /app/package.json /app/next.config.mjs /app/server.mjs ./
COPY docker-entrypoint.sh /usr/local/bin/

EXPOSE 4442
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s CMD ["node", "bin/healthcheck.mjs"]
ENTRYPOINT ["sh", "/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.mjs"]
