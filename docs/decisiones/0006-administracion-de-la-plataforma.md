# ADR 0006 · Administración de la plataforma

Fecha: 2026-11-29 · Estado: aceptada

## Contexto
Jordi necesita un área para administrar Cortame como responsable de la plataforma. Es distinta del panel de cada salón. En esta primera versión, basta con ver los salones dados de alta y cuántas cuentas hay.

## Decisión
- **Quién administra.** Las cuentas cuyo correo está en la variable de servidor `PLATFORM_ADMIN_EMAILS`, separados por comas. El correo sale del JWT, que el servidor verifica con `getClaims`. Supabase solo emite ese JWT después de confirmar el correo con el enlace mágico. La variable no lleva el prefijo `NEXT_PUBLIC_`, así que no llega al navegador. Tampoco hay ningún correo en el repositorio ni en las migraciones.
- **MFA obligatoria.** Para administrar hay que tener la verificación en dos pasos activada y haber pasado el código en la sesión (`aal2`), como los propietarios que la han activado (RNF-01). Aquí no se puede aplazar (ADR 0007).
- **Acceso.** Ruta `/admin`. A quien no administra se le responde 404, así que no se revela que la página existe. Sin sesión, se redirige a entrar.
- **Datos.** El servidor lee los datos con la clave secreta de Supabase (`SUPABASE_SECRET_KEY`), que se salta la RLS. Por eso solo se usa después de comprobar al administrador, y siempre en Server Components.
  - Se muestran los salones con nombre, dirección, fecha de alta y número de personas con acceso, profesionales y servicios.
  - De las cuentas se muestra solo el total.
  - No se muestran correos ni datos de los clientes de los salones (RGPD, minimización de datos, art. 5.1.c).

## Alternativas descartadas
- **Tabla de administradores en la base de datos.** Daría el control a la RLS, pero para dar de alta al primer administrador haría falta un cambio a mano en remoto o poner su correo en una migración. Cuando haya acciones de escritura (suspender un salón, por ejemplo), se valorará pasar a una tabla y añadir un registro de auditoría.
- **Ver todos los datos de los salones.** Para administrar no hace falta, y sería un tratamiento de datos personales sin necesidad.

## Consecuencias
- En cada entorno (previews y, más adelante, producción) hay que configurar en el servidor `PLATFORM_ADMIN_EMAILS` y `SUPABASE_SECRET_KEY`, las dos en Vercel como tipo Secret.
- Pendiente: un registro de auditoría de los accesos a `/admin` cuando exista `audit_log`.
