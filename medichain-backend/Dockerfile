# MediChain Backend — Dockerfile
# ─────────────────────────────────────────────────────────────
# WORKDIR = /app
# Source lives at /app/src/
# So src/agents/aiRoutes.js → /app/src/agents/aiRoutes.js
# Imports ../../middleware/ → /app/src/middleware/ ✅
# ─────────────────────────────────────────────────────────────

FROM node:20-alpine AS production

# Build tools for native modules (bcrypt)
RUN apk add --no-cache dumb-init python3 make g++

# Set working directory
WORKDIR /app

# Install dependencies first (better Docker layer caching)
# package.json changes → rebuild node_modules
# source changes       → reuse node_modules layer
COPY package*.json ./
RUN npm ci

# ── CRITICAL: Copy src/ into /app/src/ ───────────────────────
# This creates:
#   /app/src/agents/aiRoutes.js
#   /app/src/middleware/authenticate.js
#   /app/src/utils/apiResponse.js
#   etc.
#
# DO NOT use: COPY . .
# That copies src/ contents directly into /app/ root,
# breaking all relative imports.
COPY src ./src

# Non-root user for security
RUN addgroup -S medichain && \
    adduser  -S medichain -G medichain && \
    chown -R medichain:medichain /app

USER medichain

EXPOSE 3000

# Verify critical paths exist at build time
# This fails the build immediately if structure is wrong
RUN node -e " \
  const fs = require('fs'); \
  const paths = [ \
    '/app/src/server.js', \
    '/app/src/agents/aiRoutes.js', \
    '/app/src/middleware/authenticate.js', \
  ]; \
  paths.forEach(p => { \
    if (!fs.existsSync(p)) throw new Error('Missing: ' + p); \
    console.log('✓', p); \
  }); \
"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/server.js"]