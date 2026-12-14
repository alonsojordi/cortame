# 05 · Dirección de diseño

Estado: propuesta v0.3 · 2026-12-01 (ADR 0039) · Marca: **Cortame**.

**Logotipo:** la palabra "Cortame" en Barlow Condensed, sola, sin ningún dibujo. El icono de la app será una hora (por ejemplo 12:15) sobre el color de acento; la opción concreta la elige Jordi.

## 1. Punto de partida
La mayoría de agendas de belleza se parecen entre sí: fondo blanco o crema, rosa o malva, tarjetas redondeadas idénticas con sombra suave, iconos de línea genéricos e ilustraciones de personas sin rostro. Las páginas generadas con IA repiten además otros tics: etiquetas en mayúsculas sobre cada título, una palabra del titular en otro color, flechas al final de cada botón, numeraciones 01/02/03 decorativas y animaciones de aparición en cada bloque.

Nuestro diseño sale del **mundo real de la peluquería de barrio en España**, no de una plantilla SaaS.

## 2. Idea central: las horas
El elemento memorable de la marca son **las horas tal como las ve el cliente al reservar**. Una hora es el dato más importante de la app y se dibuja siempre igual, en tres estados:

| Estado | Cómo se ve |
|---|---|
| Hora libre | Borde y texto del color de acento (`desinfectante-texto` en claro, el acento en oscuro) |
| Hora ocupada | Borde discontinuo y texto tachado |
| Hora elegida | Fondo amarillo `hueco`, con borde y texto `acero` |

- Aparece en el selector de hora, en la portada (tres horas de ejemplo), en la confirmación (la hora reservada, grande) y en «Hoy» (la cita de ahora).
- Siempre en Barlow Condensed con cifras tabulares.
- Es información, no decoración: el estado se entiende por la forma del borde y el tachado, no solo por el color (WCAG 1.4.1).
- No hay animaciones de marca. La confirmación no se anima.

## 3. La pantalla de turno
Las horas, además de sus tres estados, se muestran como en las pantallas de "su turno" de las carnicerías y los mercados españoles: números grandes, condensados y de alto contraste. Una hora es el dato más importante de la app, así que se trata como un número protagonista y no como texto pequeño dentro de un botón.

```
┌───────────────┐
│  10:45        │  ← hora en tipografía condensada, grande
│  Corte + barba│
│  con Toni     │
└───────────────┘
```

## 4. Color
Inspirado en materiales reales del oficio: el azul verdoso del desinfectante de las barberías, el acero de las tijeras y las toallas blancas.

| Token | Hex | Uso |
|---|---|---|
| `toalla` | `#F3F5F4` | Fondo claro (blanco frío, no crema) |
| `acero` | `#1D2B36` | Texto principal y fondo del modo oscuro elevado |
| `desinfectante` | `#1C9A9A` | Acento de marca: horas libres, estados activos, superficies grandes |
| `desinfectante-texto` | `#0F6E6E` | Acento cuando es texto o borde fino (contraste AA sobre `toalla`) |
| `hueco` | `#F2B84B` | Huecos libres y última hora; nunca como texto sobre claro |
| `alerta` | `#B3261E` | Errores, no presentado, borrar |

Modo oscuro: fondo `#101C24` (acero profundo), texto `#E8EEEC`, acento `#3CC2BF`, error `#FF7A70` (`alerta` sobre el fondo oscuro no llega a 3:1).

El modo claro es el de por defecto para todos; el oscuro solo se activa con el botón de tema (ADR 0032).

La variable `--color-error` vale `alerta` en claro y `#FF7A70` en oscuro: los errores siempre la usan.

**Contrastes medidos (WCAG 2.2):**
| Par | Ratio | Uso permitido |
|---|---|---|
| `acero` sobre `toalla` | 13,2:1 | Todo el texto |
| `desinfectante-texto` sobre `toalla` | 5,5:1 | Enlaces, texto de acento, bordes |
| Blanco sobre `desinfectante-texto` | 6,0:1 | **Botón principal** (relleno `desinfectante-texto`, texto blanco) |
| `desinfectante` sobre `toalla` | 3,1:1 | Solo gráficos (mínimo 3:1 para elementos no textuales); nunca texto |
| Blanco sobre `desinfectante` | 3,4:1 | Solo texto grande (≥ 24 px, o ≥ 19 px en negrita) |
| `acero` sobre `hueco` | 8,1:1 | Etiquetas de hueco libre y última hora |
| `hueco` sobre `toalla` | 1,6:1 | **Prohibido** como gráfico aislado: el hueco siempre lleva borde `acero` o texto encima |
| `alerta` sobre `toalla` | 6,0:1 | Mensajes de error |
| Texto claro sobre fondo oscuro | 14,7:1 | Todo el texto en modo oscuro |
| Acento oscuro sobre fondo oscuro | 8,0:1 | Acento en modo oscuro |
| Error oscuro (`#FF7A70`) sobre fondo oscuro | 6,8:1 | Mensajes y bordes de error en modo oscuro |

Estos pares se verifican automáticamente en CI; cualquier combinación nueva pasa por el mismo comprobador.

## 5. Tipografía
Dos familias claramente distintas, ambas con licencia abierta y **servidas desde nuestro dominio** (sin CDN de terceros, por privacidad y rendimiento):

| Rol | Familia | Por qué |
|---|---|---|
| Horas, números, titulares cortos | **Barlow Condensed** (seminegrita) | Evoca la rotulación de escaparate y las pantallas de turno; caben horas grandes en móvil |
| Texto e interfaz | **Atkinson Hyperlegible Next** | Diseñada para máxima legibilidad con baja visión; distingue bien 1/l/I y 0/O, clave para teléfonos y horas |

Escala modular de proporción 1,25 sobre 16 px. Cifras tabulares en todas las horas. Texto en minúsculas de frase; sin mayúsculas sostenidas en etiquetas.

Cifras con cero normal: Atkinson Hyperlegible Next trae el cero tachado y ninguna función OpenType lo quita. Por eso los precios, los teléfonos, los códigos postales y los números de una dirección van en Barlow Condensed (clase `numeric` o `numeric-inline`; para un texto libre, el componente `NumericText`). Una fila de servicio es una sola línea: «40 min · + 5 min de margen · 22,00 €».

## 6. Forma y estructura
- **Radios con jerarquía**, no uno igual para todo: botones de acción principal con extremos redondos (como el mango de unas tijeras), contenedores y horas con radio pequeño.
- **Sin rejillas de tarjetas idénticas.** Las listas son listas; las agendas son rejillas de tiempo reales.
- **Sombras casi inexistentes.** La profundidad se marca con color de fondo, no con sombras grises genéricas.
- Alineación a la izquierda en todo el texto. Centrado solo en la pantalla de confirmación.
- Numeración solo donde hay secuencia real (los pasos de la reserva).

## 7. Fotografía e ilustración
- Nada de ilustraciones genéricas ni imágenes generadas.
- Cada salón sube fotos reales de su local y su trabajo; el asistente da consejos breves para hacerlas con el móvil.
- Si no hay foto, se usa la inicial del salón sobre `desinfectante` y nada más.
- Iconos: un set propio y reducido (unos 20), de trazo recto y grosor constante.

## 8. Voz y textos
- Tuteo, frases cortas, verbos claros. Como habla un buen peluquero de barrio, sin jerga de startup.
- Los botones dicen lo que pasa: "Reservar a las 10:45", "Cancelar cita", "Avisar del retraso". La misma acción conserva el mismo nombre en todo el flujo.
- Los errores explican qué pasó y qué hacer: "Ese hueco lo acaba de coger otra persona. Te enseñamos los más cercanos."
- Las pantallas vacías invitan a actuar: "Aún no hay servicios. Empieza con la plantilla de barbería o crea el primero."
- Castellano y catalán escritos de forma nativa, no traducidos palabra por palabra.

## 9. Pantallas clave
1. **Página pública del salón:** nombre y foto real, hueco más próximo, servicios más pedidos, botón de reserva fijo abajo para usar con el pulgar.
2. **Selector de hora** (propuesta B3, elegida por Jordi el 2026-11-30): arriba el hueco más próximo con un botón; después los días con cuántas horas libres quedan ("8 libres", "completo", "cerrado"); y, para el día elegido, una rejilla por horas partida en mañana y tarde, con cada hora en una fila de cuatro cuartos: libre con borde y texto de acento, ocupada con borde discontinuo y tachada, y la hora elegida con fondo `hueco`.
3. **Confirmación:** la hora reservada, grande y como hora elegida; botón "Añadir al calendario".
4. **Modo silla:** "Ahora" y "Siguiente" a pantalla completa, botones de llegada, fin, no presentado y retraso, todos a una mano.
5. **Agenda semanal:** rejilla por profesional con su color; las fases de exposición se ven rayadas (el profesional queda libre). En el móvil (menos de 768 px) la semana es una lista por día, con la hora grande (ADR 0033).

**Agenda del día en móvil:** un solo desplazamiento vertical (el de la página). Cada cita enseña la hora y el cliente en la misma línea y, desde 30 minutos, el servicio debajo. Los controles (Anterior, Hoy, Siguiente, Ver la semana) caben en una fila y la tercera columna asoma para indicar que hay más. Con tres o más columnas hay desplazamiento lateral y los nombres no quedan fijos arriba (limitación del navegador: `position: sticky` no funciona dentro de un contenedor con scroll lateral). «Volver a la agenda» regresa a la vista de origen (día o semana).

**Color de los profesionales** (ADR 0033): seis colores fijos (`staffColors` en `packages/tokens`, `--color-prof-0` a `--color-prof-5`), todos con al menos 4,5:1 sobre el fondo. Es un punto junto al nombre y el filo de la cita; el nombre siempre va escrito.

## 10. Lista de control anti-plantilla
Revisar en cada pantalla antes de dar por buena:
- [ ] Ninguna etiqueta en mayúsculas sobre títulos.
- [ ] Ninguna palabra del titular resaltada en otro color o cursiva.
- [ ] Sin flechas decorativas en botones ni enlaces.
- [ ] Sin numeración 01/02/03 si no hay secuencia.
- [ ] Sin degradados decorativos ni sombras grises genéricas.
- [ ] Sin animaciones de aparición al hacer scroll.
- [ ] Sin imágenes de stock ni ilustraciones genéricas.
- [ ] Contraste AA verificado en claro y oscuro.
- [ ] Usable con una mano y con el pulgar en un móvil de 6,1".
- [ ] ¿La entendería a la primera alguien que no ha usado nunca la app? (premisa de sencillez, `01-producto.md` §3)
- [ ] ¿Se reconocería esta pantalla como nuestra sin ver el logotipo?

## Inicio, Mis salones e Informes (ADR 0036)
- El inicio del salón tiene una sola acción principal («Nueva cita»); el resto son secundarias.
- Los periodos de Informes van en una fila de columnas iguales; nada fuerza un ancho mayor que la pantalla.
- «Mis salones» pone primero el último abierto y solo muestra buscador desde 9 salones.

## Reserva pública (ADR 0037)
- Cabecera de una línea en los pasos 2 y 3; la tarjeta completa solo en el paso 1, con «Más información» plegada.
- El servicio se marca (círculo) antes de reservar; sin marcar, el botón fijo está desactivado.
- Filas de la rejilla de horas sin etiqueta repetida; mañana y tarde como enlaces de salto.

## Listado de peluquerías (ADR 0038)
- Sin títulos repetidos con las fichas de población; el buscador lleva ayuda dentro del campo además de su etiqueta.
- Los salones con «Primer hueco» salen antes que los que no tienen hueco que enseñar.

## Páginas 404 y de error (ADR 0042)
Título que dice qué pasó, una frase que dice qué hacer y un solo botón principal («Ver peluquerías»). Misma cabecera de la marca, sin ilustraciones, sin animaciones y sin detalles técnicos.

## Objetivos táctiles, cifras y números (ADR 0043)
- Todo lo que se pulsa mide 44 px de alto útil (padding, no letra más grande). Excepción: enlaces dentro de una frase.
- Horas y teléfonos dentro de frases y botones: Barlow Condensed, cifras tabulares. Atkinson Hyperlegible Next trae el cero tachado y no hay un cero normal en la fuente: las direcciones lo mantienen.
- Números con decimales siempre con `formatNumber` (coma en es y ca, punto en en).

## Errores del formulario y confirmación (ADR 0044)
Un error se ve con resumen arriba (enlaces), borde del campo y mensaje corto de una línea; sin barra lateral ni etiqueta roja. La confirmación de la reserva no lleva parámetros en la URL: el aviso «Reservado» sale una sola vez.

## Menú «Más», Compartir y botón principal (ADR 0045)
«Más» es una hoja modal con título y «Cerrar», iconos de trazo recto y foco atrapado. Compartir va en lista (canal a la izquierda, «Copiar» a la derecha, aviso «Copiado»). Cada pantalla tiene un solo botón principal relleno. Las etiquetas pequeñas no bajan de 16 px.

## Títulos de página

Cada pantalla tiene un título propio con la forma «Pantalla · Salón · Cortame» (WCAG 2.2, criterio 2.4.2). La página pone «Pantalla» desde `pageTitles` (o su propio espacio de nombres); el layout de las páginas del salón añade el nombre del salón y el layout de idioma añade «Cortame» (`title.template`). El test `e2e/titulos.spec.ts` recorre las rutas del panel y falla si dos comparten título o si alguna se queda en «Cortame». Los botones de periodo de Informes usan textos cortos («3 meses») para caber en una línea a 375 px.
