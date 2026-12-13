# Plan de proyecto BebeLog

Actualizado: 2026-12-13. Versión editable y comentable: [Plan de proyecto BebeLog](https://claude.ai/artifact/DAEx1NCTpYVHzTNRHm7igm).

## Resumen

BebeLog llega a una versión usable en el reloj en 6 fases: primero se fija el modelo de datos, luego se
lleva el prototipo al código, y la primera instalación en el Gear S3 llega al final de la fase 3. Las fases
0 a 3 se pueden hacer desde la nube; las pruebas en el reloj necesitan un PC x86-64 con Tizen Studio y el
certificado Samsung.

- **Objetivo:** registrar con uno o dos toques tomas de pecho (lado y duración), biberón, caca, pis, baño y
  medicina, y ver de un vistazo cuánto hace de la última toma y qué pecho toca.
- **Repo hoy:** primera versión con anillo de botones, cronómetro de pecho, historial, deshacer 4 s,
  `localStorage` (`bebelog.v1`, esquema 1), lint ES5, tests en Node y CI.
- **Prototipo:** [diseño interactivo](https://claude.ai/artifact/WyE2875tTY34uANSBivF4w) con 3 estilos
  (Nube, Noche, Sonajero), anillo de 8 acciones, dial con el bisel para duración y "¿cuándo?", y centro con
  última toma y lado sugerido.
- **Brecha principal:** el código usa cronómetro de inicio y fin; el prototipo registra a posteriori con el
  dial. Eso cambia la UI y añade campos al modelo de datos.

## Decisiones

Decididas el 2026-12-13: estilo Nube (elegido por Nacho) y el resto según la recomendación.

| Decisión | Recomendación | Por qué | Se necesita en |
| --- | --- | --- | --- |
| Estilo visual | **Decidido: Nube** (pastel, Nunito, discos rellenos) | Elegido por Nacho el 2026-12-13. Noche puede llegar en la fase 5 como modo nocturno si Nube deslumbra de noche. | Fase 2 |
| Sueño | **Decidido:** fuera de la v1; revisarlo tras una semana de uso | El anillo admite 8 botones y los 8 actuales son más frecuentes. Los datos antiguos de sueño se conservan. | Fase 5 |
| Datos del biberón y la medicina | **Decidido:** biberón con ml (pasos de 10 ml); medicina por nombre de una lista, sin dosis | La cantidad es lo que suele preguntar el pediatra; la dosis cabe mejor en el móvil. | Fase 1 |
| Cronómetro en vivo | **Decidido:** mantenerlo como alternativa al dial | Permite registrar en el momento sin calcular la duración después. | Fase 2 |

## Fases e hitos

Cada fase termina con `npm run check` en verde y un PR revisado; las fases 0 a 3 no necesitan el reloj.

### Fase 0 · Preparación (medio día)

Hito: estilo elegido y el plan en `docs/`.

- [x] Cerrar las decisiones abiertas: estilo Nube; resto según la recomendación (2026-12-13).
- [x] Pasar los tokens del estilo (colores, tipografía, tamaños) a [`docs/diseno.md`](diseno.md).
- [x] Comprobar si la fuente del estilo (Nunito) se puede empaquetar en el `.wgt` por
      licencia y peso: OFL 1.1, se empaqueta local en `.woff`/`.ttf` (ver `docs/diseno.md`).

### Fase 1 · Modelo de datos v2 (1–2 días)

Hito: `events.js` soporta registros a posteriori y migra los datos v1 sin pérdidas.

- [x] Subir `SCHEMA_VERSION` a 2 y añadir campos opcionales: `amount` y `unit` para biberón, `med`, `source`
      (`tap`, `timer` o `dial`).
- [x] Función `store.logPast(type, { durationMin, agoMin, amount, med })` que calcula `start` y `end` a partir del dial.
- [x] Resumen: `lastFeed()`, `suggestedSide()` y `daySummary()`; deshacer quita lo último registrado.
- [x] Pasos del dial como lógica pura (`DIAL`, `dialMove`, `dialIndexOf`): 1 min por muesca hasta 1 h, luego 5 min.
- [x] Tests primero (`tests/events.v2.test.js`): migración v1 → v2, datos corruptos, timestamp 0, límite de 2000 eventos, deshacer.

### Fase 2 · Prototipo a código (3–5 días)

Hito: la vista previa a 360×360 se comporta como el prototipo en el estilo elegido.

- [x] Anillo de 8 acciones: pecho I/D arriba, biberón, pis, caca, baño, medicina, registro. El bisel
      selecciona y el toque en el centro abre.
- [x] Centro: última toma, duración, hace cuánto y lado sugerido.
- [x] Pantalla de dial reutilizable: paso 1 duración (o ml en biberón), paso 2 "¿cuándo?", confirmar.
- [x] Caca y pis con un solo toque; deshacer 4 s en todos los registros.
- [x] Cronómetro en vivo como alternativa al dial.
- [x] Pantalla Registro: lista por día con scroll por bisel y borrar con confirmación.
- [x] Fuente Nunito 700/800 empaquetada en `app/fonts/` (`.woff`, ~40 KB).
- [x] Botón atrás coherente en cada pantalla; textos de 12 caracteres como máximo.
- [x] Ampliar `ui.smoke.test.js` con el flujo del dial y capturas con la skill `preview-in-browser`.

### Extra · Aviso «¡Toca toma!» (hecho, 2026-12-13)

Pedido por Nacho: alarma 3 h después del inicio de cada toma.

- [x] `store.feedAlarmAt()`: inicio de la toma más reciente (pecho, biberón o cronómetro en curso) + 3 h.
- [x] `tizen.alarm` abre la app a esa hora aunque esté cerrada; se reprograma al guardar, deshacer,
      borrar o cancelar. Privilegios `alarm` y `power` en `config.xml`.
- [x] Pantalla «¡Toca toma!» con el pecho que toca y vibración repetida ~30 s; «Vale» o atrás la apaga.
- [x] Aviso configurable (pedido por Nacho): al registrar una toma o empezar el cronómetro se pregunta
      «¿Aviso en?» (3 h por defecto en pecho y biberón; de 30 min a 6 h, o «Sin aviso»). Lo último
      elegido al registrar pasa a ser el valor por defecto de ese tipo. Se cambia después desde la
      primera fila del Registro («Aviso»). Esquema v3: `alarmMin` por toma; ajustes en `bebelog.settings`.
- [ ] Probar en el reloj (fase 3): que la alarma despierte la pantalla con la app cerrada.

### Extra · Ajustes pedidos por Nacho (hecho, 2026-12-13)

- [x] Si se elige el mismo pecho que en la última toma, pregunta «¿Otra vez el derecho?» con
      «Sí» o «Cambiar a izq.».
- [x] «¿Cuándo empezó?» arranca en «Ahora» (antes proponía «hace X min» según la duración).

### Fase 3 · Primera instalación en el reloj (1 día, necesita PC x86-64)

Hito: BebeLog instalado y abierto en el Gear S3.

- [ ] Instalar Tizen Studio, Wearable 4.0 y Samsung Certificate Extension en el PC.
- [ ] Activar depuración en el reloj y crear el certificado con el perfil `bebelog`.
- [ ] `scripts/build.sh` y `scripts/deploy.sh <ip>`.
- [ ] Comprobar en el reloj: bisel, botón atrás, vibración, fuente, rendimiento, datos tras reiniciar.
- [ ] Revisar `sdb dlog ConsoleMessage:*` y corregir lo que falle.

### Fase 4 · Uso real y ajustes (1–2 semanas)

Hito: una semana registrando tomas reales sin perder datos.

- [ ] Usarla día y noche y anotar fricciones.
- [ ] Medir el consumo de batería con la app abierta y en segundo plano.
- [ ] Ajustar tamaños, pasos del dial y textos según el uso.
- [ ] Probar una actualización con datos ya guardados (migración en el reloj).

### Fase 5 · Mejoras (opcional)

- [ ] Exportar el registro (CSV por `tizen.filesystem` o `sdb pull`) para el pediatra.
- [ ] Resumen del día: tomas, pañales y tiempo total al pecho.
- [ ] Sueño, si se echa de menos.
- [ ] Modo nocturno con el estilo Noche, si Nube deslumbra de noche.

## Riesgos y dependencias

| Riesgo | Impacto | Plan |
| --- | --- | --- |
| El único equipo enlazado es una Raspberry Pi (ARM), donde Tizen Studio no funciona | Bloquea la fase 3 | Conseguir un PC x86-64 (Windows, Ubuntu o macOS), aunque sea prestado una tarde. |
| Certificado Samsung: requiere cuenta Samsung y el DUID del reloj; cambia si se actualiza el firmware | No se puede instalar | Guardar el perfil `bebelog` fuera del repo y repetir el distributor certificate si cambia el DUID. |
| Motor web antiguo del reloj (Tizen 2.3.2–4.0) | Fallos que no se ven en el navegador | ES5 forzado por el lint, CSS sin propiedades modernas, y probar pronto en el reloj. |
| Pérdida de datos al actualizar | Los padres pierden el historial | Migración en `normalize()` con tests y prueba de actualización en el reloj. Nunca cambiar el app id `BbyLog0001.BebeLog`. |
| Batería | El reloj no aguanta el día | Fondo negro, pocos píxeles encendidos y temporizadores parados cuando la app no está visible. |
| Fuentes del prototipo pesadas o con licencia incompatible | Más tamaño o problema legal | Comprobar en la fase 0; si no encajan, fuente del sistema. |

## Próximos pasos

1. Fase 3: conseguir un PC x86-64 con Tizen Studio y el certificado Samsung, e instalar en el reloj.
2. Mientras tanto, se puede probar todo en la vista previa (`npm run preview`).
