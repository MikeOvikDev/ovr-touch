# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV OVR_DATA_DIR=/data
ENV OVR_HUB_PORT=8787
COPY package.json package-lock.json ./
RUN npm ci
COPY hub ./hub
COPY src/domain ./src/domain
COPY src/matchLogic.ts src/rulesConfig.ts ./src/
RUN mkdir -p /data && chown -R node:node /data /app
USER node
EXPOSE 8787
VOLUME ["/data"]
CMD ["npx", "tsx", "hub/server.ts"]
