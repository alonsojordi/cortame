# 0056 · «Ver más días» en la reserva

Estado: aceptada · Fecha: 2026-12-30 · Requisitos: RF-36, RF-31

## Contexto
La tira de días enseñaba solo 14 días, aunque cada salón admite reservar hasta 60 por defecto (hasta 365). Quien quería una cita para dentro de tres semanas no podía elegirla (docs/06).

## Decisiones
1. **Bloques de 14 días desde hoy.** El bloque sale del día elegido en la dirección (`?dia=`): no hay parámetros nuevos ni estado. `dayWindow` (`components/booking/day-window.ts`) es una función pura con tests.
2. **Dos enlaces secundarios bajo la tira**: «Ver más días» (lleva al primer día del bloque siguiente) y «Días anteriores». Solo salen si hay bloque al que ir y nunca más allá de la antelación máxima del salón.
3. **En los bloques siguientes no sale «Lo antes posible»** (es del primer hueco y ya se vio).
4. **Dónde:** reserva pública y cambio de hora desde el enlace. La agenda del salón mantiene los 14 días.
5. Sin dependencias nuevas; textos en los cinco idiomas.
