# ADR 0026 · Listado público de peluquerías y demo ampliada de diciembre

Fecha: 2026-12-01 · Estado: aceptada · Relacionada: ADR 0010, 0012, 0013, 0017 · Requisitos: RF-3D, RF-3E · RGPD art. 5.1.c y 25

## Contexto
Jordi pidió dos cosas:
- que la demo tenga citas para todo diciembre y peluquerías en Mallorca y Barcelona;
- un lugar donde consultar el listado de peluquerías registradas.

El buscador del ADR 0013 ya permite encontrar un salón, pero hay que saber qué escribir y no enseña nada hasta que se escriben 2 letras. El administrador de la plataforma ya tiene su propia tabla de salones en `/admin` (ADR 0006): no se toca.

## Decisión

### Listado público (página de inicio `/`; `/peluquerias` redirige)
- Una página normal (sin JavaScript) con todas las peluquerías visibles y un filtro por población: cada población es un enlace `?ciudad=…` con el número de salones. Cada salón lleva a su reserva, sin cuenta (RF-33). Se llega desde la portada y desde el buscador.
- **Mismos salones y mismos datos que el buscador.** Sale quien ha activado «Aparecer en el buscador» (`salons.listed`, apagado por defecto, ADR 0013) y, en modo prueba, los de la demo. Solo nombre, dirección, población y enlace. Nada de teléfonos, profesionales ni clientes (RGPD art. 5.1.c).
  - El ADR 0013 limitaba el buscador a 20 resultados y 2 letras «para que no se pueda sacar el directorio entero de golpe». Aquí sí se muestra todo, porque lo pide el producto y porque cada salón ha elegido salir. Lo que no cambia es el control de quien aparece: el dueño.
- **`public.list_salons(p_city, p_include_demo)` y `public.list_salon_cities(p_include_demo)`**: `security definer` con `search_path = ''`, solo `service_role` (desde el servidor de la web). `anon` y `authenticated` no pueden llamarlas por la API, igual que `search_salons`. El filtro compara sin mayúsculas ni tildes y no interpreta comodines. Máximo 100 salones.
- **La población sale de la dirección**, sin campo nuevo en el alta (`app.salon_city`): lo que hay tras la última coma, sin el código postal. «Carrer del Born 12, 07012 Palma» → «Palma». Si la dirección no tiene coma, el salón sale en «Todas» pero no en ninguna población.
- Lo que elige quien mira no se guarda ni se registra (RNF-41).

### Demo de diciembre de 2026
- `app.demo_seed_december()` añade nueve peluquerías a las dos que ya había (ids `de5a0000-…-03` a `-11`): Palma (2), Sóller, Inca y Manacor, en Mallorca; y Barcelona (3) y Badalona. Cada una con equipo de 2 o 3 personas, 5 servicios (los de peluquería con fases de exposición), horario, festivos (8, 25 y, en Barcelona y Badalona, 26 de diciembre) y vacaciones del segundo profesional en algunas.
- Después llena **todo diciembre de 2026 en las once peluquerías demo** con citas. El reparto sale de un hash del salón, el profesional, el día y la hora, así que cada restablecimiento deja lo mismo. Respeta el horario, los cierres y las ausencias; si un hueco ya está ocupado, la restricción de exclusión de Postgres lo rechaza y se salta (RF-22). Las pasadas quedan hechas (algunas no presentadas), una de cada doce futuras queda anulada y el resto, confirmadas.
- **No se cambia `app.demo_reset()`.** Las nuevas son demo porque su única propietaria es la cuenta de prueba (`app.is_demo_salon`), así que `demo_reset` las borra sin conocerlas. `app.demo_refresh()` ejecuta las dos funciones y es lo que llaman el seed local, `supabase-staging.yml` y `demo-diaria.yml`.
- Se niega a ejecutarse sin el modo prueba, como `demo_reset`. En producción no hay demo.
- Todo es inventado: nombres de negocio, personas y teléfonos (`+34600…`). Las calles son reales; los negocios, no.

## Alternativas descartadas
- **Columna `salons.city` editable.** Es lo más limpio, pero añade un campo al alta (contra la premisa de sencillez) y obliga a rellenarlo a los salones que ya existen. Si la población sacada de la dirección falla a menudo, se añade la columna (docs/06).
- **Llevar las nuevas peluquerías dentro de `demo_reset`.** Otro cambio en una función ya larga que ya tocan otros PR; una función aparte evita conflictos de migraciones.
- **Citas con fecha relativa a hoy.** Jordi pidió diciembre de 2026 completo. La demo diaria sigue reponiendo las citas de los próximos días (`demo_reset`).

## Consecuencias
- En producción el listado empieza vacío: solo salen los salones que activen «Aparecer en el buscador».
- La demo diaria tarda unos segundos más (unas 2.600 citas más) y tiene datos hasta el 31 de diciembre de 2026 (desde el 30-12-2026, la ventana móvil de 30 días la sustituye, ver docs/06). Para otros meses habría que parametrizar el mes en `demo_seed_december`.
- Cuando haya más de 100 salones visibles hará falta paginar el listado (docs/06).
