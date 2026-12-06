# Política de seguridad

## Cómo avisar de un fallo de seguridad

**No abras un issue público** para un fallo de seguridad: lo vería todo el mundo antes de que esté arreglado.

Usa el aviso privado de GitHub:

1. Ve a la pestaña **Security** de este repositorio.
2. Pulsa **Report a vulnerability**.
3. Cuenta qué has encontrado, cómo reproducirlo y qué daño podría causar. No incluyas datos personales reales.

Más información: [GitHub Docs, «Privately reporting a security vulnerability»](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability).

## Qué esperar

- Se confirma la recepción en unos días.
- Se arregla primero y se publica después. Se te cita como descubridor si quieres.
- Mientras tanto, por favor no publiques el fallo.

## Alcance

Cortame está en desarrollo y aún no tiene versión en producción. La web de pruebas (`cortame-test.vercel.app`) usa datos ficticios y una cuenta de prueba compartida y pública (`test`/`test`, ADR 0017) a propósito: eso no es un fallo.

Sí interesan, por ejemplo: acceso a datos de otro salón (fallos de RLS), saltarse la validación de citas, fugas de secretos o de datos personales, y fallos en los enlaces de gestión de cita.

Por favor, no pruebes con ataques de denegación de servicio ni con datos de personas reales.
