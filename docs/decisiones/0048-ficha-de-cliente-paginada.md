# 0048. Ficha de cliente: próximas citas, historial paginado y datos plegados

Estado: aceptada · Fecha: 2026-12-09 · Cubre: RF-24, RF-60, RNF-62

## Contexto
La ficha medía más de 13.000 px en móvil: traía hasta 500 citas de golpe, mezclaba futuras y pasadas y dejaba al final, inalcanzables, las acciones sobre los datos del cliente.

## Decisión
- La ficha separa **Próximas citas** (3, con «Ver todas») e **Historial** (las 5 últimas citas ya pasadas).
- El historial se pide al servidor **de 20 en 20 con paginación por cursor** (hora e id de la última cita vista, orden `starts_at desc, id desc`), nunca por «página N»: no salta ni repite citas aunque entren citas nuevas. El cursor viene del navegador y se valida con Zod antes de entrar en la consulta (`server/clients/history.ts`).
- Las cuentas del resumen (visitas, ausencias, cancelaciones) salen de una consulta ligera de estado y hora, no del historial.
- «Cliente desde» es la fecha más antigua entre el alta y la primera cita.
- «Editar contacto» va junto al nombre. Unir, descargar y suprimir van en un apartado plegado «Datos del cliente» al final; «Suprimir» queda separado y abre la pantalla de confirmación, que dice qué se borra.
- La exportación de datos (RF-60) sigue entregando **todas** las citas: ahí no se pagina.

## Consecuencias
- Una cita futura cancelada no aparece en las listas (sí cuenta en «Cancelaciones»).
- No hay cambios en la base de datos ni en la RLS.
