# ---- build --------------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci
RUN npx prisma generate
COPY . .
RUN npm run build && npm run build:seed

# ---- runtime ------------------------------------------------------------
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate && npm cache clean --force
COPY --from=builder /app/dist ./dist
# Demo data: docker compose exec backend npm run prisma:seed:prod
COPY --from=builder /app/dist-seed ./dist-seed
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/v1/health > /dev/null || exit 1
# Apply committed migrations (never `db push`) before starting the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
