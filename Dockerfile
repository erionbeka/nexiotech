FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# better-sqlite3 uses a native Node addon; keep build tools in the image for reliable installs.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++     && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build && npm prune --omit=dev     && mkdir -p /app/data /app/public/uploads     && chown -R node:node /app

USER node
EXPOSE 4174
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4174/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm","start"]
