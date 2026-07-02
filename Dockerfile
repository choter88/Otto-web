# Node 22: @google-cloud/cloud-sql-connector requires engines.node >=22, and the app is built/tested on Node 22.
# ponytail: pin to a sha256 digest in CI (docker inspect --format='{{index .RepoDigests 0}}' node:22-slim) for CVE-patchability
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build --chown=node:node /app/dist ./dist
USER node
# Cloud Run sets PORT (default 8080); server/index.ts reads process.env.PORT.
CMD ["node", "dist/index.js"]
