import type { MetadataRoute } from "next";

/**
 * Manifiesto de la app instalable (RF-44). Referencias: MDN «Web app manifest» y los
 * criterios de instalación de web.dev: nombre, iconos de 192 y 512 px, start_url y display.
 * En iPhone y iPad, display «standalone» es lo que convierte el acceso directo en una web app
 * que puede recibir avisos (WebKit, «Web Push for Web Apps on iOS and iPadOS»).
 * Los colores son los de packages/tokens (--color-fondo y --color-acento en claro).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/panel",
    name: "Cortame",
    short_name: "Cortame",
    description: "Agenda y reservas online para peluquerías y barberías.",
    lang: "es",
    start_url: "/panel",
    scope: "/",
    display: "standalone",
    background_color: "#F3F5F4",
    theme_color: "#0F6E6E",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
