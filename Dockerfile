# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY hub ./hub
COPY src/domain ./src/domain
COPY src/matchLogic.ts src/rulesConfig.ts ./src/
RUN npx esbuild hub/server.ts --bundle --platform=node --format=esm --outfile=/out/server.js --external:node:sqlite

FROM node:22-bookworm-slim
WORKDIR /app
ENV OVR_DATA_DIR=/data
ENV OVR_HUB_PORT=8787
ENV OVR_HUB_HOST=0.0.0.0
ENV SQLITE_TMPDIR=/data/tmp
ENV TMPDIR=/data/tmp
COPY --from=build /out/server.js /app/server.js
RUN mkdir -p /data/tmp && chown -R node:node /data /app
USER node
EXPOSE 8787
VOLUME ["/data"]
CMD ["node", "server.js"]
