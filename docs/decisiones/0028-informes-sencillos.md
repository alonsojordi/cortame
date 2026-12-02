# ADR 0028 · Informes sencillos: «Cómo va el salón»

Fecha: 2026-12-02 · Estado: aceptada · Requisitos: RF-72, RNF de privacidad y accesibilidad (WCAG 2.2 AA), premisa de sencillez (`docs/01-producto.md` §3)

## Contexto
Un salón pequeño no quiere un panel de cifras: quiere saber cuánta gente falta, qué se pide más y a quién debe llamar. Solo el propietario debe verlo, y no hay cobros registrados, así que no hay ingresos que enseñar.

## Decisión
- **Una sola pantalla, `/panel/salones/<id>/informes`**, con un selector de periodo (esta semana, este mes, últimos 3 meses) y cuatro respuestas: ocupación por profesional, ausencias y cancelaciones tardías, servicios más pedidos y clientes que no vuelven. Solo el propietario la ve (el resto recibe un 404, como cualquier sección que no es suya).
- **Los cálculos viven en Postgres**: `public.salon_report(salón, desde, hasta, semanas)`, función `security invoker` con `set search_path = ''`. La RLS de cada tabla sigue mandando y, además, la función exige ser propietario (con MFA si la tiene) y devuelve `42501` en caso contrario. No hay tablas nuevas ni se guardan cifras: se calculan al pedirlas.
- **Fechas en la zona del salón.** El periodo se elige en días del calendario del salón (`reportRange`, `packages/core`) y la función convierte los límites y las jornadas a UTC con la zona del salón. El cambio de hora cuenta bien (el 29 de marzo de 2026, de 1:00 a 4:00 hay dos horas de trabajo, no tres) y una cita que cruza la medianoche solo cuenta lo que cae dentro del periodo.
- **Reglas de las cifras** (para que se entiendan y no se discutan):
  - Ocupación = minutos de tramos activos de citas no canceladas ÷ minutos de jornada de cada profesional (su horario propio o el del salón), sin cierres del salón ni ausencias (`time_off`). Las exposiciones (tiempo en que el profesional queda libre) no cuentan como ocupado.
  - Ausencias = citas con estado «no vino»; cancelación tardía = cancelada con menos de 24 horas de antelación. El porcentaje es sobre las citas que ya debían haber venido (más las canceladas tarde). Sin citas no hay porcentaje (`null`), no un cero.
  - Servicios más pedidos: los 5 con más citas no canceladas del periodo.
  - Clientes que no vuelven: su última visita pasada es anterior a 4, 8 (por defecto) o 12 semanas y no tienen ninguna cita futura. Hasta 20, los más recientes primero, con enlace a su ficha. Las fichas anonimizadas no salen.
  - **Sin ingresos ni propinas**: no hay cobros registrados y no se inventan cifras; la pantalla lo dice.
- **Gráfico propio en SVG**, sin librerías ni recursos de terceros: barras de ocupación con el porcentaje y las horas escritos en cada fila (no depende del color: longitud, borde y texto) y una tabla equivalente para lectores de pantalla (el dibujo se oculta para ellos). Colores solo de los tokens, que cumplen AA.

## Alternativas descartadas
- **Una librería de gráficos.** Recursos de terceros en el navegador y más peso (CLAUDE.md, seguridad).
- **Calcular en TypeScript** leyendo todas las citas. Mueve datos personales sin necesidad y duplica reglas que Postgres ya conoce (horarios, cierres, ausencias).
- **Vistas materializadas.** Complejidad sin necesidad para salones de 1 a 5 personas.

## Consecuencias
- «Cancelación tardía» no distingue quién canceló: si cancela el salón, también cuenta (se avisa en la pantalla). Mejora: guardar quién canceló (`docs/06`).
- La ocupación de un periodo que incluye días futuros compara lo reservado hasta ahora con todas las horas de trabajo del periodo: es «cuánto llevas llenado».
