---
name: preview-in-browser
description: Ejecuta la app en un navegador de escritorio a 360x360 simulando el bisel y el botón atrás, y saca capturas. Úsala para comprobar cambios visuales o de interacción sin el reloj.
---

# Vista previa sin reloj

La app es HTML estático: se puede servir y abrir en cualquier navegador.

## Arrancar

```bash
npm run preview        # python3 -m http.server 8080 --directory app
```
Lánzalo en segundo plano y para el proceso al terminar. Abre `http://localhost:8080` con un
viewport de **360×360** (en Chrome DevTools: modo dispositivo, 360×360).

## Simular controles del reloj (en la consola del navegador)

```js
// Bisel: "CW" (horario) o "CCW"
var e = new CustomEvent('rotarydetent', { detail: { direction: 'CW' } }); document.dispatchEvent(e);
// Botón atrás
var b = new Event('tizenhwkey'); b.keyName = 'back'; window.dispatchEvent(b);
// Empezar de cero
localStorage.removeItem('bebelog.v1'); location.reload();
```

## Captura automática (si hay Playwright disponible)

```bash
npx -y playwright@latest install chromium   # una vez
node -e "
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 360, height: 360 } });
  await p.goto('http://localhost:8080');
  await p.screenshot({ path: '/tmp/home.png' });
  await p.click('.ev-btn[data-type=poop]');
  await p.screenshot({ path: '/tmp/after-tap.png' });
  await b.close();
})();"
```
Mira las capturas y comprueba que nada quede fuera del círculo inscrito.

## Límites

- El navegador de escritorio es mucho más moderno que el del reloj: que funcione aquí **no**
  garantiza que funcione allí. `npm run lint` (ES5) es la red de seguridad; la prueba final es
  `deploy-to-watch`.
- `tizen.*` no existe en el navegador: el código debe tolerarlo (`try/catch`).
