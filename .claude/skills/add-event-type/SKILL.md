---
name: add-event-type
description: Añade o modifica un tipo de registro del bebé (p. ej. vómito, temperatura, extracción de leche) de forma segura para los datos ya guardados. Úsala cuando se pida registrar algo nuevo o cambiar cómo se guarda un evento.
---

# Añadir o cambiar un tipo de evento

Los datos viven en `localStorage` del reloj (`bebelog.v1`) y son el historial real del bebé.
**Nunca** se puede perder ni corromper lo ya guardado.

## Añadir un tipo nuevo (sin cambiar el formato)

1. **Test primero** en `tests/events.test.js`: registrar el tipo, persistir y recargar.
2. En `app/js/events.js`, añade la entrada a `EVENT_TYPES`:
   ```js
   vomit: { label: 'Vómito', short: 'Vo', color: '#c9f27b', timed: false },
   ```
   - clave: `snake_case` en inglés, **inmutable** una vez publicada (está en los datos guardados).
   - `label` ≤ 12 caracteres (historial), `short` 2 letras (botón del anillo).
   - `color` distinguible de los existentes sobre negro.
   - `timed: true` si tiene inicio y fin (toque para empezar, toque para parar).
3. En `app/js/app.js`, decide si va al anillo (`ORDER`, máximo 8) o a una pantalla secundaria.
   Si el anillo está lleno, propón al usuario qué sustituir o una segunda página con el bisel
   (ver skill `circular-ui`); no lo decidas en silencio.
4. Si es una toma (cuenta para "Última toma"), añádelo a `FEED_TYPES` en `app.js`.
5. `npm run check` y revisa en `preview-in-browser`.

## Cambiar el formato guardado (campos nuevos, renombrar, valores)

1. Sube `SCHEMA_VERSION` en `events.js`.
2. Haz la migración en `normalize()`: lee el formato antiguo y produce el nuevo. Debe:
   - no lanzar nunca (datos parciales/corruptos → se descartan solo los eventos inválidos);
   - ser idempotente (normalizar dos veces da lo mismo).
3. Añade un test con un JSON del formato **anterior** literal y comprueba el resultado.
4. Renombrar una clave de tipo = migración explícita (`old → new`) en `normalize()`; nunca borrar.
5. Ten en cuenta `MAX_EVENTS` (2000): si el evento ocupa más, recalcula el límite (localStorage ≈ 5 MB).

## Cantidades (ml, ºC…)

Si el tipo necesita un valor, guárdalo en un campo nuevo opcional (`value`, `unit`) con migración
como arriba, y pídelo con el bisel (girar = ±1 paso) en lugar de un teclado.
