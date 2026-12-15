# 0050 · Primeros pasos guardados en el salón

Estado: aceptada · Fecha: 2026-12-14 · Requisitos: RF-47 (nuevo), RF-02, RF-05, RF-30

## Contexto
La lista de primeros pasos del Inicio solo comprobaba servicios y equipo. Faltaban el horario y compartir el enlace, y no había forma de decir «trabajo solo» ni de cerrar la lista.

## Decisiones
1. **Cuatro pasos**, cada uno con enlace a su pantalla: servicios, horario, equipo (o «Trabajo solo») y compartir el enlace.
2. **Cada paso se marca solo cuando está hecho de verdad**, con una consulta o con la acción que lo hace, nunca con el clic en un enlace: servicios y equipo, contando filas; horario, al guardarlo (el horario por defecto no cuenta); compartir, al copiar el enlace o descargar el QR o el cartel.
3. **El estado vive en el salón, no en el navegador**: cuatro columnas `timestamptz` en `salons` (`setup_hours_at`, `setup_solo_at`, `setup_shared_at`, `setup_dismissed_at`), para que la lista no reaparezca en otro móvil u ordenador. Las escribe `public.mark_setup_step` (`security invoker`, `search_path = ''`): la RLS de `salons` solo deja al propietario con MFA, y si llama otra persona no cambia nada. La RLS no cambia.
4. **Desaparece al completarse** o cuando el propietario pulsa «Cerrar la lista». Solo la ve el propietario.
5. Los salones que ya tenían servicios y equipo reciben `setup_dismissed_at` en la migración, para que no les salga una lista nueva.
6. **Botón principal (ADR 0045):** la lista ya no le quita el botón principal a «Nueva cita» ni a «Ha llegado». Solo cuando no hay agenda de hoy (salón sin equipo), el siguiente paso pendiente es el botón principal. Cada enlace mide al menos 44 px.
7. Copiar el enlace avisa al servidor con una Server Action; si falla, la copia no se ve afectada.

## Consecuencias
Sin dependencias nuevas. Descargar el QR o el cartel marca un paso con una petición GET; es un efecto secundario mínimo, solo para miembros del salón y con efecto solo si es propietario.
