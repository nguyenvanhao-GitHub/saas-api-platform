# ==========================================
# Stage 1: Build Angular 21 Static Artifact
# ==========================================
FROM node:24-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
# The console links to the public site; its address is known only at deploy time.
ARG PORTAL_URL=http://localhost:3001
RUN sed -i "s#portalUrl: '[^']*'#portalUrl: '${PORTAL_URL}'#" src/environments/environment.production.ts \
  && grep -q "portalUrl: '${PORTAL_URL}'" src/environments/environment.production.ts
RUN npm run build -- --configuration production

# ==========================================
# Stage 2: Serve with Nginx Alpine
# ==========================================
FROM nginx:1.27-alpine
WORKDIR /usr/share/nginx/html

RUN rm -rf ./*

# The application builder puts the site in browser/, not at the output root.
COPY --from=builder /app/dist/saas-api-platform-frontend/browser ./
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]