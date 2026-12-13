#!/usr/bin/env bash
# Instala y lanza dist/BebeLog.wgt en el reloj por Wi-Fi.
# Uso: scripts/deploy.sh <ip_del_reloj>   (o exporta WATCH_IP)
# Requisitos en el reloj: Ajustes > Acerca del reloj > Depuración ON, y Wi-Fi en la misma red que el PC.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IP="${1:-${WATCH_IP:-}}"
APP_ID="BbyLog0001.BebeLog"
SDB="${SDB_CLI:-sdb}"
TIZEN="${TIZEN_CLI:-tizen}"
command -v "$SDB" >/dev/null 2>&1 || SDB="$HOME/tizen-studio/tools/sdb"
command -v "$TIZEN" >/dev/null 2>&1 || TIZEN="$HOME/tizen-studio/tools/ide/bin/tizen"

[ -n "$IP" ] || { echo "Falta la IP del reloj: scripts/deploy.sh 192.168.1.50" >&2; exit 1; }
[ -f "$ROOT/dist/BebeLog.wgt" ] || { echo "No existe dist/BebeLog.wgt; ejecuta scripts/build.sh" >&2; exit 1; }

"$SDB" connect "$IP:26101"
SERIAL="$("$SDB" devices | awk -v ip="$IP" 'index($1, ip) == 1 {print $1; exit}')"
[ -n "$SERIAL" ] || { echo "El reloj no aparece en 'sdb devices'. ¿Aceptaste la conexión en el reloj?" >&2; exit 1; }

"$TIZEN" install -n BebeLog.wgt -s "$SERIAL" -- "$ROOT/dist"
"$TIZEN" run -p "$APP_ID" -s "$SERIAL"
echo "Instalada y lanzada en $SERIAL"
