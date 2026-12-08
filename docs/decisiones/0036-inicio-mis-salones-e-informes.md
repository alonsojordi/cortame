# 0036 · Inicio del salón, «Mis salones» e Informes

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-26, RF-3D, RF-72, RNF-62

## Contexto
Jordi revisó el panel en el móvil y pidió menos ruido: una sola acción principal en el inicio, un
inicio que sirva aunque hoy no quede nada, una lista de salones manejable y unos Informes que quepan
en pantalla.

## Decisiones
1. **Inicio.** Si hoy no queda ninguna cita, bajo «No quedan citas hoy» se enseña la próxima cita
   (hora grande, cliente, servicio, profesional y día), buscada en los siguientes 90 días. Solo «Nueva
   cita» es botón principal; «Ver la cita» y «Abrir mi página de reservas» pasan a secundarios.
2. **Buscador (RF-3D).** El listado público muestra siempre los salones de la demo en la web de prueba
   (ADR 0012), aunque su interruptor esté apagado. El panel decía lo contrario. Ahora, en un salón demo,
   el panel dice que sale en el buscador y no ofrece un interruptor que no cambiaría nada. En producción
   no cambia nada. No hay migración.
3. **Mis salones.** El último salón abierto sale primero. Se guarda en la cookie técnica
   `cortame_ultimo_salon` (solo el id del salón, HttpOnly, 180 días, la pone el proxy al abrir
   `/panel/salones/<id>`); la lista siempre sale de las políticas RLS, así que un id ajeno no
   enseña nada. Con 9 salones o más aparece una caja de búsqueda que filtra en el navegador. La tarjeta
   «Protege tu cuenta» se compacta.
4. **Informes (RF-72).** Los periodos van en una fila de tres columnas iguales, la lista de «A quién
   llamar» pasa a línea si no cabe, las horas usan el formato de número del idioma («0,8 h») y cada
   profesional muestra «Libre lo que queda de semana» (horas de trabajo de hoy a domingo menos las
   reservadas; se pide con la misma función `salon_report`).

## Consecuencias
- La cookie debe citarse en la política de cookies como técnica (pendiente de revisión legal, igual que
  `cortame_citas`).
- «Libre lo que queda de semana» cuenta las horas de trabajo de todo el día de hoy, también las ya pasadas.
