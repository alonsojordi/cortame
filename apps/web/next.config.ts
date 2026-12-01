import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { staticSecurityHeaders } from "./server/security/headers";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Las imágenes del salón se suben por una acción de servidor: hasta 4 MB (ADR 0020).
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // El cartel en PDF lee las tipografías de esta carpeta en tiempo de ejecución.
  outputFileTracingIncludes: { "/api/cartel/**": ["./server/share/fonts/**"] },
  transpilePackages: [
    "@cortame/core",
    "@cortame/db",
    "@cortame/email",
    "@cortame/i18n",
    "@cortame/tokens",
  ],
  async headers() {
    // Cabeceras fijas para todas las rutas (RNF-21). La CSP con nonce se añade en proxy.ts.
    return [
      { source: "/:path*", headers: staticSecurityHeaders() },
      // El service worker no se guarda en caché: así una versión nueva llega enseguida
      // (recomendación de web.dev y de MDN para sw.js).
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, max-age=0, must-revalidate" },
          { key: "Content-Type", value: "text/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
