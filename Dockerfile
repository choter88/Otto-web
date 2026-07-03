# Node 22: @google-cloud/cloud-sql-connector requires engines.node >=22, and the app is built/tested on Node 22.
# ponytail: pin to a sha256 digest in CI (docker inspect --format='{{index .RepoDigests 0}}' node:22-slim) for CVE-patchability
FROM node:22-slim AS build
WORKDIR /app

# Install all deps (build needs devDeps: vite, esbuild, tsx).
COPY package*.json ./
RUN npm ci

# Build the client (vite) + server bundle (esbuild) into dist/.
COPY . .
RUN npm run build

# --- migrate: keeps devDeps so drizzle-kit is available for the one-off in-VPC
# schema-push Cloud Run Job. Built explicitly with `--target migrate`; it sits
# before the runtime stage so it can never become the default image.
FROM build AS migrate
ENV NODE_ENV=production
CMD ["npx", "drizzle-kit", "push", "--force"]

# --- runtime (last stage = default target): fresh stage so devDep layers don't
# ship as image bytes (a prune in a derived stage only whiteouts the files).
# package.json must ride along: "type": "module" is what makes dist/index.js ESM.
FROM node:22-slim AS runtime
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production
# Cloud Run sets PORT (default 8080); server/index.ts reads process.env.PORT.
CMD ["node", "dist/index.js"]
