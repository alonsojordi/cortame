# Guía: crear las claves VAPID de los avisos

Para qué sirven: los avisos del móvil («Nueva cita en tu salón») se envían con el estándar Web Push. Para que Google, Apple o Mozilla sepan que el aviso viene de Cortame y no de otro, la web firma cada aviso con un par de claves, las **claves VAPID** (RFC 8292: https://www.rfc-editor.org/rfc/rfc8292). Hasta que existan, la pantalla «Avisos» dice que todavía no están disponibles. Ver también ADR 0022.

Se crean **una sola vez**. Esta guía permite repetirlas desde cero si algún día hiciera falta (por ejemplo, un entorno nuevo).

## Las tres variables

| Variable | Qué es | Tipo en Vercel | Entornos |
| --- | --- | --- | --- |
| `VAPID_PRIVATE_KEY` | Clave privada. Firma los avisos. **Nunca se comparte ni se sube al repositorio.** | **Secret** (solo servidor) | Production y Preview |
| `VAPID_PUBLIC_KEY` | Clave pública. El navegador la usa para comprobar la firma. No es secreta. | **Config** | Production y Preview |
| `VAPID_SUBJECT` | Contacto de quien envía los avisos: `mailto:correo@…` o una dirección `https://…`. | **Config** | Production y Preview |

`VAPID_SUBJECT` solo sirve para que Google, Apple o Mozilla puedan avisar a quien envía si algo va mal (RFC 8292, apartado 2.1). No se muestra a nadie. Apple rechaza `localhost` y los valores mal formados. Para pruebas vale un correo personal; antes de producción hay que cambiarlo por un contacto del proyecto (`mailto:avisos@<dominio>` o `https://<dominio>/contacto`). **Cambiar el subject no invalida los avisos ya activados**; cambiar las claves, sí.

## Paso a paso

1. **Generar el par de claves.** Hace falta Node.js (versión LTS; https://nodejs.org). Sin clonar el repositorio:
   ```
   npx web-push generate-vapid-keys
   ```
   (Dentro del repositorio: `pnpm --filter @cortame/web push:keys`; es el mismo programa.) Imprime dos líneas, «Public Key» y «Private Key», en base64url (letras, números, `-` y `_`). La pública tiene unos 87 caracteres y la privada unos 43; la web las valida con esa forma.
2. **Guardarlas en Vercel.** Proyecto → Settings → Environment Variables. Crear las tres variables de la tabla de arriba. Para la privada, marcar **Sensitive** (tipo Secret).
3. **Volver a desplegar.** Las variables solo se leen en despliegues nuevos: Deployments → el último → Redeploy (o un nuevo commit).
4. **Guardar una copia de la privada en un gestor de contraseñas.** Vercel no permite volver a verla. Si se pierde, hay que generar un par nuevo (y todos los dispositivos tendrán que activar los avisos otra vez).

## Probarlo (no se puede automatizar)

Ninguna prueba automática puede recibir un aviso de Google, Apple o Mozilla.
- **Android:** abrir la web en Chrome → panel → Avisos → «Activar avisos». Debe llegar un aviso de prueba. Después, reservar una cita como cliente desde otro navegador: debe llegar «Nueva cita».
- **iPhone o iPad (iOS 16.4 o superior):** Safari → Compartir → «Añadir a pantalla de inicio» → abrir Cortame desde ese icono → Avisos → «Activar avisos».
- **Ordenador:** Chrome, Edge o Firefox, igual que en Android.

## Advertencias

- **No rotar las claves** sin necesidad: cada suscripción queda ligada a la clave pública con la que se creó (RFC 8292, apartado 3). Con claves nuevas, los avisos de los dispositivos ya activados dejan de llegar hasta que cada persona los vuelva a activar.
- La clave privada es un secreto: no va en el repositorio, en capturas ni en chats. Si se filtra, hay que generar un par nuevo.
- Sin las variables, la app funciona igual; solo quedan apagados los avisos.
