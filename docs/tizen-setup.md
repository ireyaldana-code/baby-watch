# Stack y puesta a punto de Tizen

## Por qué este stack

El Samsung Gear S3 Frontier (SM-R760, 2016) **no usa Wear OS**: corre **Tizen**
(salió con Tizen 2.3.2 y las últimas actualizaciones lo dejaron en Tizen 4.0).
Opciones para hacer una app propia:

| Opción | Veredicto |
|---|---|
| **Tizen Web App (HTML/CSS/JS, `.wgt`)** | ✅ Elegida. Es la vía más sencilla, se prueba en un navegador del PC y la lógica se testea con Node. |
| Tizen Native (C/EFL) | ❌ Más complejo, sin ventaja real para registrar eventos. |
| .NET/Tizen (C#/Xamarin) | ❌ Requiere Tizen 4.0+ y un toolchain más pesado. |
| Wear OS / Kotlin | ❌ Imposible en este reloj. |

Restricciones que se derivan:

- **JavaScript ES5 únicamente** en `app/`. El motor web del reloj es un Chromium antiguo;
  `npm run lint` lo impone (ESLint con `ecmaVersion: 5`).
- **Pantalla circular 360×360** y **bisel giratorio** (evento `rotarydetent`).
- **Sin Galaxy Store**: Samsung dejó de distribuir apps Tizen para relojes, así que la app
  se instala en modo desarrollador (sideload) con un certificado Samsung propio.
- **Almacenamiento**: `localStorage` del webview (persistente entre reinicios). Suficiente
  para miles de eventos; si algún día hace falta exportar, se puede usar `tizen.filesystem`.

## 1. Instalar Tizen Studio (en un PC x86-64)

> Tizen Studio no funciona en ARM (Raspberry Pi). Usa un PC/Mac con Windows, Ubuntu o macOS.

1. Descarga Tizen Studio (versión con IDE o "CLI") desde la web oficial de Tizen.
2. Abre el **Package Manager** e instala:
   - *Main SDK* → **Tizen SDK tools** y **Wearable 4.0** (o la versión del reloj).
   - *Extension SDK* → **Samsung Certificate Extension** (imprescindible para instalar en un Galaxy/Gear).
3. Añade al `PATH`: `~/tizen-studio/tools/ide/bin` (comando `tizen`) y `~/tizen-studio/tools` (comando `sdb`).
4. Comprueba: `tizen version` y `sdb version`.

## 2. Certificado Samsung (una sola vez)

1. Activa la depuración en el reloj: *Ajustes → Acerca del reloj (o "Info del Gear") → Depuración* = ON.
   Si no aparece, entra en *Software* y pulsa varias veces *Versión de software* para desbloquear
   el modo desarrollador (el nombre exacto del menú varía según la versión de firmware).
   Conecta el reloj a la **misma Wi-Fi** que el PC (*Ajustes → Conexiones → Wi-Fi*; la IP sale en los detalles de la red).
2. Conecta: `sdb connect <IP_DEL_RELOJ>:26101` y acepta en el reloj. `sdb devices` debe listarlo.
3. En Tizen Studio: *Tools → Certificate Manager → +* → **Samsung** → *Mobile/Wearable* →
   crea el *author certificate* (inicia sesión con tu cuenta Samsung) y el *distributor certificate*
   (el DUID del reloj conectado se añade solo).
4. Llama al perfil **`bebelog`** (es el que usa `scripts/build.sh` por defecto).

Si actualizas el firmware del reloj puede cambiar el DUID: vuelve a crear el distributor certificate.

## 3. Ciclo de trabajo

```bash
npm ci                         # una vez
npm run check                  # lint ES5 + tests
npm run preview                # abre http://localhost:8080 con el navegador a 360x360
scripts/build.sh               # -> dist/BebeLog.wgt firmado
scripts/deploy.sh 192.168.1.50 # instala y lanza en el reloj
sdb dlog ConsoleMessage:*      # ver console.log del reloj
```

## Errores típicos

| Error | Causa / solución |
|---|---|
| `install failed[118, -12]` / *signature error -12* | Firmaste con el certificado Tizen genérico. Usa un perfil **Samsung**. |
| *device not found in certificate* / DUID | El reloj no está en el distributor certificate. Regenera el certificado con el reloj conectado. |
| `sdb connect` no conecta | Depuración desactivada, distinta red Wi-Fi, o el reloj se durmió. Solo admite **una** conexión sdb a la vez. |
| `install failed[118, -11]` / versión | `required_version` en `config.xml` mayor que la del reloj. |
