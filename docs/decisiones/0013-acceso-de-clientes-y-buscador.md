# ADR 0013 · Acceso de clientes: portada con dos puertas y buscador de salones

Fecha: 2026-11-29 · Estado: aceptada · Relacionada: ADR 0006, 0010, 0012 · Requisitos: RF-30, RF-31, RF-33, RF-3D · RGPD art. 5.1.c y 25

## Contexto
Jordi quiere que la web sirva a tres tipos de persona:
- quien gestiona una peluquería (ya entra con el enlace mágico y llega a su panel);
- quien quiere cortarse el pelo;
- la administración de la plataforma, sin que los demás la vean.

Hasta ahora, un cliente solo podía reservar si alguien le pasaba el enlace del salón (`/s/<enlace>`). La portada solo hablaba a los salones.

La administración ya es invisible (ADR 0006): `/admin` responde 404 a quien no administra y el enlace del menú solo aparece a quien sí. No se cambia.

## Decisión
- **Portada con dos puertas.** Arriba, para clientes: un título y el buscador. Debajo, para salones: lo que ofrece Cortame y el botón para entrar en el panel. Ningún enlace a la administración.
- **Buscador por nombre o población** en `/buscar?q=`. Es un formulario GET normal, sin JavaScript, que funciona con el botón de volver del móvil. Cada resultado abre la página de reserva de siempre, sin cuenta (RF-33).
- **Cada salón decide si aparece** (`salons.listed`, apagado por defecto). El dueño lo cambia con un botón en la página de inicio de su salón. La RLS de `salons` ya solo deja cambiarlo al owner (con la MFA, si la tiene).
  - Motivo: el nombre de un salón de una persona autónoma puede ser un dato personal. Publicarlo en un directorio es un tratamiento nuevo, y lo respetuoso es que lo active quien lo lleva (protección de datos desde el diseño y por defecto, RGPD art. 25.2).
- **Lo mínimo** (art. 5.1.c). La búsqueda devuelve solo el nombre, la dirección y el enlace. Nada de teléfonos, profesionales ni clientes. Como mucho 20 resultados, y con menos de 2 letras no busca nada, para que no se pueda sacar el directorio entero de golpe. Lo que escribe el cliente no se guarda ni se registra (RNF-41).
- **`public.search_salons(p_query, p_include_demo)`**: `security definer` con `search_path = ''`. Solo la ejecuta `service_role`, desde el servidor de la web. `anon` y `authenticated` no pueden llamarla por la API.
  - Compara en minúsculas y sin tildes, con `translate()` y sin extensiones, para que "peluqueria" encuentre "Peluquería".
  - Usa `strpos` en lugar de `like`, para que `%` o `_` no hagan de comodín.
- **Demo.** Las peluquerías de la demo (ADR 0012) salen en el buscador solo si la web y la base de datos están en modo prueba (ADR 0010). La web lo indica con `p_include_demo`.

## Alternativas descartadas
- **Todos los salones visibles por defecto.** Más sencillo para arrancar, pero publica datos sin que el salón lo haya decidido.
- **Marketplace con reseñas y huecos libres.** Es la fase 3 del producto. Esto es solo un buscador: no cobra comisión ni ordena por nada más que el nombre.
- **Búsqueda en el navegador con la clave pública.** Obligaría a abrir `salons` a `anon` con una política RLS. Así, la tabla sigue cerrada y solo sale lo que devuelve la función.

## Consecuencias
- El salón que no active el buscador sigue funcionando igual, con su enlace.
- Más adelante: búsqueda por cercanía (necesitaría coordenadas y, para el cliente, permiso de ubicación). "Mis citas" para clientes irá en otro PR, con su propio ADR.
