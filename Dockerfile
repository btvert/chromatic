FROM node:22-bookworm-slim
WORKDIR /app
COPY . .
RUN npm install --ignore-scripts
USER node
CMD ["npm","run","start","-w","@chromatic/bot"]
