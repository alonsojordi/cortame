import type { BookingSalon } from "@/server/booking/queries";
import { mediaUrl } from "@/server/share/media";

/** Primera letra del nombre (sin partir un emoji ni una letra compuesta). */
function initial(name: string): string {
  return (Array.from(name.trim())[0] ?? "").toLocaleUpperCase();
}

/**
 * El distintivo del salón: su logotipo si lo ha subido (con su texto alternativo) o, si no,
 * la inicial sobre el color de acento. La imagen sale de nuestro dominio.
 */
export function SalonMark({ salon }: { salon: BookingSalon }) {
  if (salon.logo) {
    return (
      // Es una imagen ya reducida y servida por nosotros: next/image no aporta nada aquí.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="salon-logo"
        src={mediaUrl(salon.slug, "logo", salon.logo.path)}
        alt={salon.logo.alt}
        width={72}
        height={72}
      />
    );
  }
  return (
    <span className="salon-initial" aria-hidden="true">
      {initial(salon.name)}
    </span>
  );
}
