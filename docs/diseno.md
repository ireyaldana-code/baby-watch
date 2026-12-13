# Diseño: estilo «Nube»

Estilo elegido para la v1 (2026-12-13). Sale del
[prototipo interactivo](https://claude.ai/artifact/WyE2875tTY34uANSBivF4w); este documento es la
referencia para pasarlo a `app/css/style.css` y `EVENT_TYPES` en la fase 2.

Pastel suave y redondeado sobre negro puro, como un libro de bebé. Cada tipo tiene su color fijo,
igual en botones, arco del dial e historial.

## Colores

| Token | Valor | Uso |
| --- | --- | --- |
| `bg` | `#000000` | Fondo de todas las pantallas (AMOLED) |
| `fg` | `#f7f4f0` | Texto principal |
| `muted` | `#a8a29e` | Texto secundario, etiquetas, «hace X min» |
| `accent` | `#ffd6e0` | Botón Deshacer, foco por defecto |
| `track` | `#2e2a2c` | Pista del dial, bordes, fila seleccionada del registro |
| `icon-on` | `#2a1f24` | Iconos y texto sobre discos de color |
| `sel-ring` | `#ffffff` | Anillo del botón seleccionado con el bisel |
| `toast-bg` | `#1c1c1f` | Fondo del toast |

Color por tipo (`EVENT_TYPES[type].color`):

| Tipo | Clave | Color |
| --- | --- | --- |
| Pecho izquierdo | `feed_left` | `#ffb3c6` |
| Pecho derecho | `feed_right` | `#ff8fab` |
| Biberón | `bottle` | `#ffe29a` |
| Pis | `pee` | `#a0e7ff` |
| Caca | `poop` | `#e0b48a` |
| Baño | `bath` | `#b9fbc0` |
| Medicina | `medicine` | `#cdb4ff` |
| Registro (no es un tipo) | `log` | `#e9e7e4` |
| Sueño (fuera del anillo en la v1) | `sleep` | se conserva el actual `#9d8df1` |

Los dos pechos tienen un rosa muy parecido: el lado se distingue por la letra **I** / **D** en
una insignia negra en la esquina inferior derecha del botón, no solo por el color.

## Tipografía

- Fuente: **Nunito** (pesos 500, 700 y 800), redonda y cálida. Peso de los datos destacados: 800.
- Licencia: SIL Open Font License 1.1; se puede empaquetar dentro del `.wgt`.
- Empaquetado: ficheros locales en `app/fonts/` (el reloj no tiene por qué tener red). Usar
  subconjunto latino (español: acentos, ñ, ¿, ¡) y formato `.woff` o `.ttf`; no fiarse de
  `.woff2` en el motor web de Tizen 2.3. Pila de respaldo: `'Nunito', sans-serif`.
- Si los tres pesos pesan más de ~150 KB en total, quedarse con 700 y 800.

| Elemento | Tamaño |
| --- | --- |
| Dato principal (dial, cronómetro) | 52–68 px |
| Lado de la última toma | 26 px |
| Pregunta del dial, título de pantalla | 18–20 px |
| Texto normal | 15–16 px |
| Etiquetas secundarias | 13–14 px (solo información no crítica) |

## Formas y medidas

- Botones del anillo: discos rellenos de 64 px, radio del anillo 132 px, 8 posiciones cada 45°,
  empezando en -112,5° para que los dos pechos queden a izquierda y derecha de las 12.
- Botón seleccionado: escala 1,12 y doble anillo `0 0 0 3px #000, 0 0 0 6px #fff`.
- Centro de inicio: círculo de 184 px con borde `track` de 2 px.
- Iconos: trazo de 2,2 px con puntas redondas, 30 px en el anillo, 22 px en el registro.
- Botones de acción del dial: 56 px de alto, `border-radius` 28 px, relleno con el color del tipo.
- Dial: pista de 12 px a radio 166; una vuelta = 1 hora; marcas cada 5 min.
- Toast: 188×60 px, centrado abajo, 4 s, botón Deshacer de 48 px.
