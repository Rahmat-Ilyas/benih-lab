FROM oven/bun:1.4.5 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN VITE_AI_TRANSPORT=server bun run build

FROM oven/bun:1.4.5 AS dependencies
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json server.ts firebase-applet-config.json ./
COPY server ./server
COPY src/lib/aiConfig.ts ./src/lib/aiConfig.ts
COPY src/lib/aiTasks.ts ./src/lib/aiTasks.ts
USER node
CMD ["node", "server.ts"]
