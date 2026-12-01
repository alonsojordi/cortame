/**
 * Cuenta de prueba (ADR 0017): en la web de prueba se entra con el usuario "test" y la
 * contraseña "test". Supabase Auth identifica a las personas por correo, así que "test" se
 * cambia por este correo antes de entrar. La cuenta la crea app.demo_reset() solo si el
 * modo prueba de la base de datos está encendido.
 */
export const TEST_USER_NAME = "test";
export const TEST_USER_EMAIL = "test@example.com";
