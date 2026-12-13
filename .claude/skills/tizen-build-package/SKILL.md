---
name: tizen-build-package
description: Compila y firma la app como .wgt con Tizen Studio CLI (tizen build-web / tizen package). Úsala para generar dist/BebeLog.wgt, cambiar el perfil de firma o diagnosticar errores de build y firma.
---

# Compilar y firmar el .wgt

## Requisitos (compruébalos primero)

1. `tizen version` responde (o existe `~/tizen-studio/tools/ide/bin/tizen`). Si no: el entorno no
   tiene Tizen Studio. En la nube, CI o una Raspberry Pi **no se puede compilar**; dilo y limítate a
   `npm run check`. Guía de instalación: `docs/tizen-setup.md`.
2. Existe un perfil de firma **Samsung** (por defecto `bebelog`). Lista perfiles con
   `tizen security-profiles list`. No leas ni muestres los `.p12` ni contraseñas.

## Pasos

1. `npm run check` — no empaquetes código que no pasa lint/tests.
2. Si cambió la funcionalidad, sube `version` en `app/config.xml` (semver `X.Y.Z`; Tizen exige que
   una reinstalación tenga versión ≥ la instalada para actualizar sin desinstalar).
3. `scripts/build.sh [perfil]` → `dist/BebeLog.wgt`.
   Equivale a:
   ```bash
   tizen build-web -e ".*" -e "*.md" -- app
   tizen package -t wgt -s bebelog -- app/.buildResult
   ```
4. Comprueba que el `.wgt` contiene lo esperado: `unzip -l dist/BebeLog.wgt` (debe incluir
   `config.xml`, `index.html`, `js/`, `css/`, `icon.png`, `author-signature.xml`, `signature1.xml`).
   Si aparecen `node_modules`, tests o ficheros ocultos, ajusta los `-e` de `build-web`.

## Reglas de config.xml

- `package` = 10 caracteres alfanuméricos (`BbyLog0001`); `tizen:application id` = `<package>.<Nombre>`.
  **No los cambies**: el reloj lo trataría como otra app y se perderían los datos guardados.
- `<tizen:profile name="wearable"/>` y `required_version` ≤ versión de Tizen del reloj (2.3.2 es seguro).
- Añade un privilegio (`<tizen:privilege name="http://tizen.org/privilege/..."/>`) solo si se usa
  una API que lo requiere, y explica por qué en el commit.

## Errores frecuentes

| Síntoma | Solución |
|---|---|
| `Invalid profile` / perfil no encontrado | Crear el perfil en Certificate Manager o pasar el nombre correcto. |
| Firma correcta pero el reloj rechaza con `-12` | Perfil con certificado Tizen genérico; hace falta el **Samsung** (Samsung Certificate Extension). |
| `build-web` incluye basura | Excluir con `-e "<patrón>"`. |
