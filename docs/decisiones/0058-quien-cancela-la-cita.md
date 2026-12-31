# 0058 · Quién cancela la cita

Estado: aceptada · Fecha: 2026-12-31 · Requisitos: RF-72, RF-35, RF-21 · Sustituye una limitación del ADR 0028

## Contexto
El informe «Cómo va el salón» contaba como «cancelación tardía» cualquier cita cancelada con menos de 24 horas, también si la cancelaba el propio salón (docs/06). Eso inflaba el porcentaje de ausencias y cancelaciones.

## Decisiones
1. **Columna `appointments.cancelled_by`** (`client`, `salon` o `null`). La rellena un disparador (`app.set_cancelled_by`) al pasar la cita a «cancelada», según el rol de la petición: `service_role` (el servidor ejecutando el enlace de gestión del cliente, RF-35) es `client`; `authenticated` (la agenda del salón, RF-21) es `salon`. Cualquier otro caso queda en `null`.
2. **`salon_report`** deja fuera de las cancelaciones tardías las de `salon`. Las que no tienen dato (anteriores, demo, importaciones) cuentan como hasta ahora, para no cambiar cifras pasadas sin saberlo.
3. Sin cambios en las funciones de cancelar ni en la web; sin dependencias nuevas.

## Consecuencias
El rol sale de `request.jwt.claims`, que PostgREST rellena en cada petición. Si algún día el servidor cancelara en nombre del salón con `service_role`, habría que pasar a un parámetro explícito.
