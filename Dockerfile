# ponytail: pin to a sha256 digest in CI (docker inspect --format='{{index .RepoDigests 0}}' node:20-slim) for CVE-patchability
FROM node:20-slim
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
