import type { ReactNode } from "react";

// El layout raíz real es app/[locale]/layout.tsx, que fija lang y dir según el idioma.
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
