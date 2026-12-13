---
name: deploy-to-watch
description: Instala, lanza y depura BebeLog en el Gear S3 por Wi-Fi con sdb y tizen install/run, y lee sus logs. Úsala cuando haya que probar en el reloj real o diagnosticar fallos de instalación.
---

# Desplegar en el reloj

Esto toca un dispositivo físico del usuario: **pide confirmación antes de instalar o desinstalar**.
Desinstalar (`tizen uninstall`) **borra todos los registros del bebé** guardados en el reloj; no lo
hagas nunca sin que el usuario lo pida expresamente (y sugiere exportar antes).

## Pasos

1. Debe existir `dist/BebeLog.wgt` reciente; si no, usa la skill `tizen-build-package`.
2. Pide la IP del reloj al usuario si no está en `WATCH_IP` (*Ajustes → Conexiones → Wi-Fi → red → IP*).
   El reloj necesita *Depuración* activada y estar en la misma red.
3. `scripts/deploy.sh <ip>`. Por dentro:
   ```bash
   sdb connect <ip>:26101          # el usuario debe aceptar en el reloj la primera vez
   sdb devices                     # obtener el serial (<ip>:26101)
   tizen install -n BebeLog.wgt -s <serial> -- dist
   tizen run -p BbyLog0001.BebeLog -s <serial>
   ```
4. Logs: `sdb -s <serial> dlog ConsoleMessage:*` (salida de `console.log` del webview).
   Usa `timeout 20 sdb dlog ...` para no bloquear la sesión.
5. Pide al usuario que confirme en el reloj lo que se quería probar (bisel, botón atrás, toasts);
   no des por buena una prueba que no ha visto nadie.

## Diagnóstico

| Síntoma | Causa probable |
|---|---|
| `sdb connect` cuelga / `failed to connect` | Depuración OFF, otra Wi-Fi, reloj dormido, u otra conexión sdb abierta (solo admite una). |
| `install failed[118, -12]` | Firma sin certificado Samsung. |
| `device not found in certificate` / DUID | Regenerar distributor certificate con el reloj conectado (pasa tras actualizar firmware). |
| `install failed[118, -11]` o versión | `required_version` demasiado alto o `version` menor que la instalada. |
| La app abre en blanco | Error JS: mira `dlog`; casi siempre sintaxis no-ES5 → `npm run lint`. |
