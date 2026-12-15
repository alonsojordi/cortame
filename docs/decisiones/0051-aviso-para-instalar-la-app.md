# 0051 · Aviso para instalar la app en el móvil

Estado: aceptada · Fecha: 2026-12-15 · Requisitos: RF-48 (nuevo), RF-44, ADR 0022

## Contexto
La web ya es instalable (ADR 0022) y la pantalla de avisos explica cómo instalarla, pero casi nadie entra ahí. Instalada, Cortame se abre sin barra del navegador y en iPhone es imprescindible para recibir avisos.

## Decisiones
1. **Un aviso pequeño en el Inicio del panel**, sin color de relleno, solo en móvil o tableta (Android, iPhone, iPad) y solo si la web no está ya instalada (`display-mode: standalone`, o `navigator.standalone` en iOS).
2. **Android y Chrome**: sale cuando el navegador lanza `beforeinstallprompt` (el navegador decide que es instalable). El botón «Instalar Cortame» llama a `prompt()`. Es un evento no estándar («Limited availability» en MDN): donde no existe, no sale nada, que es lo correcto.
3. **iPhone y iPad** (Safari no tiene botón de instalar): dos líneas, «Toca Compartir.» y «Elige “Añadir a pantalla de inicio”.».
4. **«Ahora no» lo cierra para siempre en ese dispositivo.** Se guarda en `localStorage` con `try/catch`: si el navegador lo bloquea, el aviso solo se oculta hasta recargar. Es una preferencia del dispositivo (no del salón) y no contiene datos personales.
5. **Instalabilidad revisada**: el manifiesto (`app/manifest.ts`) tiene nombre, `start_url`, `display: standalone` e iconos de 192 y 512 px más uno «maskable»; los iconos son la hora «12:15» en blanco sobre el color de acento. El service worker solo se registra al activar los avisos y no es necesario para instalar en Chrome.
6. Sin dependencias nuevas.

## Consecuencias
El aviso no sale en ordenador ni en navegadores que no ofrecen instalar. Los e2e simulan el evento del navegador, porque Playwright no puede provocar el real.
