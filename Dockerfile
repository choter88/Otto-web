# Node 22: @google-cloud/cloud-sql-connector requires engines.node >=22, and the app is built/tested on Node 22.
# ponytail: pin to a sha256 digest in CI (docker inspect --format='{{index .RepoDigests 0}}' node:22-slim) for CVE-patchability
FROM node:22-slim
WORKDIR /app

# Install all deps (build needs devDeps: vite, esbuild, tsx).
COPY package*.json ./
RUN npm ci

# Build the client (vite) + server bundle (esbuild) into dist/, then drop devDeps
# so the runtime image ships only production dependencies (smaller attack surface).
COPY . .
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
# Cloud Run sets PORT (default 8080); server/index.ts reads process.env.PORT.
CMD ["node", "dist/index.js"]
