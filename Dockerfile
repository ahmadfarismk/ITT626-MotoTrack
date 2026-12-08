# node:sqlite needs Node 22.5+; alpine keeps the image small.
FROM node:24-alpine
# Links the GHCR package to this repo so the workflow's token may push to it.
LABEL org.opencontainers.image.source=https://github.com/ahmadfarismk/ITT626-MotoTrack

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/data/mototrack.db

WORKDIR /app

# Install deps first so this layer is cached when only source changes.
COPY package.json package-lock.json ./
# Then remove the package managers: the app runs with plain `node`, and npm's
# own bundled deps (e.g. tar) were the only HIGH CVEs Trivy found in the image.
RUN npm ci --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg

COPY . .

# Run as the image's built-in non-root user; only /app/data is writable.
RUN mkdir -p /app/data && chown node:node /app/data
USER node

EXPOSE 3000
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "server.js"]
