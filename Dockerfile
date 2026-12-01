FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN npm ci --ignore-scripts && npm cache clean --force
USER node
CMD ["node","--experimental-strip-types","apps/bot/src/index.ts"]
