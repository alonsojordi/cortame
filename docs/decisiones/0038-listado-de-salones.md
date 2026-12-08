# 0038 · Listado de peluquerías en la portada

Estado: aceptada · Fecha: 2026-12-08 · Requisitos: RF-3D, RF-31, RNF-62

## Contexto
En la portada, Jordi vio el título «Todas» repetido (ya está la ficha «Todas» marcada), un buscador sin
ayuda dentro del campo y los salones demo de Manacor sin «Primer hueco».

## Decisiones
1. Sin título «Todas» repetido: el encabezado de la lista queda solo para lectores de pantalla cuando no
   hay población elegida. El campo de búsqueda sigue con su etiqueta y añade el texto de ayuda «Nombre o
   población».
2. **Causa de los salones sin hueco:** no eran los datos. Los 18 salones de Manacor tienen equipo, servicios
   y horario (martes a sábado). La vista rápida solo se calculaba para los 10 primeros de la lista
   (`QUICK_SLOTS_LIMIT`) y el resto salía sin hueco. Se sube el tope a 30 y, por si algún salón sigue
   sin hueco (sin servicios o sin horario), los que enseñan «Primer hueco» salen antes, sin cambiar el
   orden dentro de cada grupo. No hay migración.

## Consecuencias
- Cada salón de la lista cuesta unas consultas en el servidor: con más de 30 salones visibles, los que
  pasen del tope salen sin hueco y detrás. Si el listado crece, hará falta paginar.
