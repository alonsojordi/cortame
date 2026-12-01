/*
 * Service worker de Cortame (RF-44, ADR 0022). Solo sirve para los avisos push: no guarda
 * páginas ni datos en el dispositivo (RNF-54) ni intercepta peticiones.
 * Referencias: Push API y Notifications API (MDN); Apple exige mostrar siempre un aviso al
 * recibir un push, o Safari retira el permiso.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/** Solo se abren direcciones de esta misma web (nunca //otro-sitio, /\\otro-sitio ni https://…). */
function safeUrl(value) {
  return typeof value === "string" && /^\/(?![\/\\])/.test(value) ? value : "/panel";
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "Cortame";
  // Siempre se muestra algo, aunque el contenido llegue vacío o roto.
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      tag: typeof data.tag === "string" ? data.tag : undefined,
      icon: "/icons/icon-192.png",
      data: { url: safeUrl(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client && "navigate" in client) {
          return client.focus().then(() => client.navigate(url));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
