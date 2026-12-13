#!/usr/bin/env bash
# Compila y firma el .wgt con Tizen Studio CLI.
# Uso: scripts/build.sh [perfil_de_firma]
#   Perfil por defecto: $TIZEN_PROFILE o "bebelog" (créalo con Certificate Manager, ver docs/tizen-setup.md).
# Resultado: dist/BebeLog.wgt
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROFILE="${1:-${TIZEN_PROFILE:-bebelog}}"
TIZEN="${TIZEN_CLI:-tizen}"

if ! command -v "$TIZEN" >/dev/null 2>&1; then
  for c in "$HOME/tizen-studio/tools/ide/bin/tizen" "/opt/tizen-studio/tools/ide/bin/tizen"; do
    [ -x "$c" ] && TIZEN="$c" && break
  done
fi
command -v "$TIZEN" >/dev/null 2>&1 || [ -x "$TIZEN" ] || {
  echo "No encuentro la CLI 'tizen'. Instala Tizen Studio (ver docs/tizen-setup.md) o exporta TIZEN_CLI." >&2
  exit 1
}

BUILD_DIR="$ROOT/app/.buildResult"
rm -rf "$BUILD_DIR" "$ROOT/dist"
mkdir -p "$ROOT/dist"

"$TIZEN" build-web -e ".*" -e "*.md" -e ".buildResult/*" -- "$ROOT/app"
"$TIZEN" package -t wgt -s "$PROFILE" -- "$BUILD_DIR"

WGT="$(ls "$BUILD_DIR"/*.wgt | head -n1)"
cp "$WGT" "$ROOT/dist/BebeLog.wgt"
echo "OK -> dist/BebeLog.wgt (firmado con el perfil '$PROFILE')"
