# ---- build --------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
RUN npx prisma generate
COPY . .
RUN npm run build && npm run build:seed

# ---- runtime ------------------------------------------------------------
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate && npm cache clean --force
COPY --from=builder /app/dist ./dist
# Demo data: docker compose exec backend npm run prisma:seed:prod
COPY --from=builder /app/dist-seed ./dist-seed
RUN mkdir -p /app/node_modules/.local-mail && chown node:node /app/node_modules/.local-mail
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health > /dev/null || exit 1
# Apply committed migrations (never `db push`) before starting the API. `exec` makes node
# the process Docker stops, so it can finish the requests under way.
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/main"]
