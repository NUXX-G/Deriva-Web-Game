#!/usr/bin/env bash
# =====================================================================
#  Despliegue en el servidor (lo ejecuta GitHub Actions por SSH)
#  1. Trae la última versión de main
#  2. Instala dependencias exactas y compila el cliente
#  3. Pide al servidor que se reinicie cuando no haya partidas en curso
# =====================================================================
set -euo pipefail
APP_DIR="${APP_DIR:-$HOME/deriva}"
BRANCH="${BRANCH:-main}"
cd "$APP_DIR"

echo "==> Actualizando código ($BRANCH)"
git fetch --depth=1 origin "$BRANCH"
git reset --hard "origin/$BRANCH"

echo "==> Instalando dependencias"
npm ci --include=dev --no-audit --no-fund

echo "==> Compilando cliente"
npm run build

echo "==> Solicitando reinicio"
touch .restart
echo "==> Desplegado: $(git rev-parse --short HEAD)"
