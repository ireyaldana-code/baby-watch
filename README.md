# BebeLog · app de registro del bebé para Gear S3 Frontier

App para el reloj **Samsung Gear S3 Frontier** (Tizen) que permite registrar con uno o dos toques:

- 🤱 Tomas de **pecho izquierdo / derecho**: duración y «¿cuándo empezó?» con el bisel, o cronómetro
- 🍼 Biberón (ml) · 💩 Caca · 💧 Pis · 🛁 Baño · 💊 Medicina (por nombre)

El inicio es un anillo de 8 acciones: el bisel marca una y el centro la abre. El centro muestra
el **último pecho**, cuánto duró, **hace cuánto** y **qué pecho toca**. La acción «Registro» lista
lo apuntado por días (con borrado confirmado). Todo se puede **deshacer** durante 4 s.
**Aviso «¡Toca toma!»**: al registrar una toma (pecho o biberón) o empezar el cronómetro, la app
pregunta «¿Aviso en?» (3 h por defecto, recuerda lo último elegido). A esa hora el reloj vibra y
muestra qué pecho toca, aunque la app esté cerrada (alarma de Tizen). El aviso de la última toma
se cambia o se quita desde la primera fila del Registro.
Estilo visual «Nube»: [docs/diseno.md](docs/diseno.md). Plan: [docs/plan.md](docs/plan.md).

## Stack

Tizen Web App (`.wgt`) en HTML/CSS/JS **ES5**, sin dependencias de runtime. Datos en `localStorage`
del reloj. Por qué y cómo instalar las herramientas: [docs/tizen-setup.md](docs/tizen-setup.md).

## Empezar

```bash
npm ci
npm run check      # lint (ES5) + tests
npm run preview    # http://localhost:8080 en una ventana de 360x360
```

Para instalar en el reloj (necesita Tizen Studio en un PC x86-64 y un certificado Samsung):

```bash
scripts/build.sh                 # -> dist/BebeLog.wgt
scripts/deploy.sh <ip_del_reloj> # instala y lanza por Wi-Fi
```

## Desarrollo con Claude Code

El repo está preparado para trabajo agéntico:

- [`CLAUDE.md`](CLAUDE.md): contexto, comandos, convenciones y definición de hecho.
- [`.claude/settings.json`](.claude/settings.json): permisos (lint/tests libres; instalar en el reloj
  y `git push` piden confirmación; certificados bloqueados).
- [`.claude/skills/`](.claude/skills): skills del proyecto — `tizen-build-package`, `deploy-to-watch`,
  `circular-ui`, `add-event-type`, `preview-in-browser`.
- CI en GitHub Actions: lint ES5, tests y validación de `config.xml` en cada push/PR.

## Estructura

```
app/        proyecto Tizen (config.xml, index.html, css/, js/)
tests/      tests con node:test (+ jsdom para la UI)
scripts/    build.sh y deploy.sh
docs/       stack y setup de Tizen
```
