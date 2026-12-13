# CLAUDE.md

Guía para agentes (Claude Code) que trabajan en este repositorio. **Responde y documenta en español.**

## Qué es

**BebeLog**: app para el reloj **Samsung Gear S3 Frontier** que permite a los padres registrar con
uno o dos toques las tomas de pecho (lado y duración con el bisel, o cronómetro), biberones (ml),
cacas, pis, baños y medicinas del bebé, y ver de un vistazo cuánto hace de la última toma y qué
pecho toca, con aviso «¡Toca toma!» configurable (3 h por defecto) tras el inicio de la última toma. Estilo visual «Nube» (`docs/diseno.md`); plan por fases en `docs/plan.md`.

## Stack (no negociable sin hablarlo antes)

- **Tizen Web App** empaquetada como `.wgt` (el Gear S3 corre Tizen 2.3.2–4.0, **no** Wear OS).
- HTML + CSS + **JavaScript ES5 puro**, sin frameworks ni bundler. Nada de `let/const`, arrow
  functions, template literals, clases, `Promise`/`async`, spread, `fetch`. El lint lo bloquea.
- Persistencia en `localStorage` (clave `bebelog.v1`), modelo en `app/js/events.js`. La alarma
  programada (`bebelog.alarm`) y los ajustes (`bebelog.settings`) van aparte, fuera del esquema.
- Node ≥ 20 solo para herramientas: ESLint y tests con `node --test`. No añadir dependencias de
  runtime a la app.
- Detalles, motivos y setup de Tizen Studio: `docs/tizen-setup.md`.

## Estructura

```
app/                 # Proyecto Tizen (lo que va dentro del .wgt)
  config.xml         # Manifiesto: package BbyLog0001, app id BbyLog0001.BebeLog, perfil wearable
  index.html
  css/style.css      # Estilo Nube para pantalla redonda 360x360 (sin flexbox)
  fonts/             # Nunito 700/800 en .woff + OFL.txt (empaquetada: el reloj no tiene red)
  js/events.js       # Lógica pura: tipos de evento, store, formatos. Testeable en Node (UMD)
  js/app.js          # UI: inicio (anillo), dial, cronómetro, registro, bisel, atrás, deshacer
tests/               # node:test: events*.test.js (lógica) y ui.smoke.test.js (UI con jsdom)
scripts/build.sh     # tizen build-web + tizen package -> dist/BebeLog.wgt
scripts/deploy.sh    # sdb connect + tizen install + tizen run
docs/                # Stack y setup, plan por fases (plan.md) y estilo Nube (diseno.md)
.claude/skills/      # Skills del proyecto (ver abajo)
```

## Comandos

| Tarea | Comando |
|---|---|
| Instalar herramientas | `npm ci` |
| Lint (ES5 en `app/`) | `npm run lint` |
| Tests | `npm test` |
| Todo lo anterior | `npm run check` ← ejecútalo antes de cada commit |
| Vista previa en navegador | `npm run preview` → http://localhost:8080 (ventana 360×360) |
| Compilar y firmar `.wgt` | `scripts/build.sh [perfil]` (requiere Tizen Studio + certificado Samsung) |
| Instalar en el reloj | `scripts/deploy.sh <ip>` (pide confirmación: toca un dispositivo físico) |
| Logs del reloj | `sdb dlog ConsoleMessage:*` |

En la nube/CI no hay Tizen Studio ni reloj: ahí solo funcionan `lint`, `test` y la vista previa.
No intentes instalar Tizen Studio en un entorno ARM (Raspberry Pi): no está soportado.

## Convenciones

- **Lógica en `events.js`, DOM en `app.js`.** Todo lo que se pueda testear sin DOM va en `events.js`
  con su test en `tests/`. Escribe el test primero cuando arregles un bug.
- Módulos con patrón IIFE/UMD (`module.exports` en Node, `window.X` en el reloj). No uses ES modules.
- **No rompas datos guardados.** Si cambias el formato persistido, sube `SCHEMA_VERSION` y migra en
  `normalize()`; `normalize()` nunca debe lanzar. Los padres pierden datos reales si esto falla.
- Timestamps en milisegundos epoch (`Date.now()`); nunca compruebes un timestamp con "truthy" (0 es válido).
- UI: pantalla redonda, nada importante en las esquinas, objetivos táctiles ≥ 56 px, fondo negro,
  textos ≥ 16 px, una acción = un toque, siempre con opción de deshacer. Ver skill `circular-ui`.
- Textos de la interfaz en español y cortos (caben ~12 caracteres por botón).
- Commits pequeños en español, en imperativo: `Añade tipo de evento "vómito"`.
- Nunca subas certificados (`*.p12`, `certs/`, `profiles.xml`); están en `.gitignore` y su lectura
  está denegada en `.claude/settings.json`.

## Skills del proyecto (`.claude/skills/`)

| Skill | Úsala cuando… |
|---|---|
| `tizen-build-package` | haya que generar o firmar el `.wgt`, o falle `tizen build-web/package`. |
| `deploy-to-watch` | haya que instalar/lanzar/depurar en el reloj o ver sus logs. |
| `circular-ui` | se cree o cambie cualquier pantalla, botón o interacción (bisel, atrás). |
| `add-event-type` | se añada o cambie un tipo de registro (p. ej. "vómito", "temperatura"). |
| `preview-in-browser` | haya que ver la UI sin reloj (comprobar cambios visuales, capturas). |

## Definición de hecho

1. `npm run check` pasa.
2. Si hay cambios visuales, se revisaron en la vista previa a 360×360.
3. Si cambia el formato de datos, hay migración y test de migración.
4. README/CLAUDE.md actualizados si cambian comandos o estructura.
