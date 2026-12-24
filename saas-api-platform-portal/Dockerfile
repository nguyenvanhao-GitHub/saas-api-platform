# syntax=docker/dockerfile:1
# Next.js portal, built as a standalone server (output: 'standalone').

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are inlined into the client bundle at build time.
ARG NEXT_PUBLIC_CONSOLE_URL=http://localhost
ARG NEXT_PUBLIC_GATEWAY_ORIGIN=http://localhost
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3001
# Both optional: empty shows no coupon and no support address.
ARG NEXT_PUBLIC_PROMO_CODE=
ARG NEXT_PUBLIC_SUPPORT_EMAIL=
ENV NEXT_PUBLIC_CONSOLE_URL=$NEXT_PUBLIC_CONSOLE_URL \
    NEXT_PUBLIC_GATEWAY_ORIGIN=$NEXT_PUBLIC_GATEWAY_ORIGIN \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_PROMO_CODE=$NEXT_PUBLIC_PROMO_CODE \
    NEXT_PUBLIC_SUPPORT_EMAIL=$NEXT_PUBLIC_SUPPORT_EMAIL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The API is usually not reachable during the image build. Failed fetches are
# cached for seconds only, so they stay out of the prerender and the pages
# fetch real data on the first requests after start.
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/ > /dev/null || exit 1
CMD ["node", "server.js"]
