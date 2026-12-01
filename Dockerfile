# =====================================================================
#  DERIVA - imagen del servidor (web + juego)
#  docker build -t deriva .
#  docker run -p 3000:3000 -v deriva-datos:/datos deriva
# =====================================================================

# ---- 1. compilar el cliente ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG DERIVA_COMMIT=docker
ENV DERIVA_COMMIT=${DERIVA_COMMIT}
RUN npm run build

# ---- 2. imagen final: solo lo necesario para ejecutar ----
FROM node:22-alpine
ARG DERIVA_COMMIT=docker
ENV NODE_ENV=production \
    PORT=3000 \
    IP=0.0.0.0 \
    BASE_PATH= \
    DATA_DIR=/datos \
    DERIVA_COMMIT=${DERIVA_COMMIT}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY shared ./shared
RUN mkdir -p /datos && chown -R node:node /datos /app
USER node
VOLUME /datos
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1
CMD ["node", "server/index.js"]
