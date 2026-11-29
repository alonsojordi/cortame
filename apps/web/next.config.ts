import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { staticSecurityHeaders } from "./server/security/headers";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: [
    "@cortame/core",
    "@cortame/db",
    "@cortame/email",
    "@cortame/i18n",
    "@cortame/tokens",
  ],
  async headers() {
    // Cabeceras fijas para todas las rutas (RNF-21). La CSP con nonce se añade en proxy.ts.
    return [{ source: "/:path*", headers: staticSecurityHeaders() }];
  },
};

export default withNextIntl(nextConfig);
