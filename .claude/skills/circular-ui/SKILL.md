---
name: circular-ui
description: Convenciones de interfaz para la pantalla redonda 360x360 del Gear S3, el bisel giratorio y el botón atrás. Úsala al crear o modificar cualquier pantalla, botón, lista o interacción de la app.
---

# UI para reloj circular

El usuario es un padre/madre con el bebé en brazos, a menudo de noche y con una sola mano.
Prioridad: **un toque, legible de un vistazo, deshacible**.

## Geometría

- Viewport fijo 360×360, `border-radius: 50%`. Solo es seguro el círculo inscrito: para colocar
  algo en (x, y) comprueba `hypot(x-180, y-180) + radio_elemento <= 176`.
- Botones en anillo: posición `180 + R·cos(θ)`, `180 + R·sin(θ)`, con θ empezando en -90º (arriba).
  Con botones de 64 px, `R = 132` es el máximo cómodo; 8 botones es el límite práctico.
- Listas: padding lateral ≥ 50 px y ~80 px extra al final para que el último ítem llegue al centro.
- Objetivo táctil mínimo 56 px; separación ≥ 8 px. Texto ≥ 16 px; dato principal ≥ 28 px.

## Estilo

- Fondo **negro puro** (AMOLED: ahorra batería y no deslumbra de noche). Evita grandes áreas claras.
- Cada tipo de evento tiene un color fijo (`EVENT_TYPES[type].color` en `events.js`); reutilízalo
  en botones, puntos del historial y gráficas. No dupliques colores en el CSS.
- Estado "en curso" (cronómetro): anillo blanco + pulso suave; el centro muestra el tiempo transcurrido.
- Animaciones: solo CSS sencillo con prefijo `-webkit-`; nada de librerías.

## Interacción

- **Bisel** (`document.addEventListener('rotarydetent', e => e.detail.direction)`; `"CW"`/`"CCW"`):
  navega entre pantallas o hace scroll. Toda pantalla debe poder usarse solo con bisel + toque.
- **Botón atrás** (`window` `tizenhwkey`, `e.keyName === 'back'`): vuelve a home; en home sale con
  `tizen.application.getCurrentApplication().exit()`. Requiere `hwkey-event="enable"` en `config.xml`.
  Envuelve las llamadas a `tizen.*` en `try/catch` para que la vista previa en navegador funcione.
- Tras registrar algo: vibración corta (`navigator.vibrate(60)`) + toast 4 s con **Deshacer**.
- Nada de diálogos de confirmación para registrar: frenan. Confirmación solo para borrar en bloque.
- Pausa los `setInterval` cuando `document.hidden` (batería).

## Comprobación

Revisa todo cambio con la skill `preview-in-browser` y mira que nada quede cortado por el círculo.
Recuerda que el código sigue siendo **ES5** (los ejemplos con `=>` de arriba son pseudocódigo).
