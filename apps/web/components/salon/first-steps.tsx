import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { SetupProgress } from "@/server/salons/setup";

/**
 * Primeros pasos de un salón nuevo: tres pasos cortos y una sola acción grande, la del
 * siguiente paso pendiente. Desaparece cuando ya hay servicios y equipo; entonces la
 * página del salón enseña el enlace de reservas para compartirlo.
 */
export async function FirstSteps({
  salonId,
  progress,
}: {
  salonId: string;
  progress: SetupProgress;
}) {
  const t = await getTranslations("salonHome.firstSteps");
  const base = `/panel/salones/${salonId}`;
  const steps = [
    { key: "services", done: progress.hasServices, href: `${base}/servicios/nuevo` },
    { key: "team", done: progress.hasStaff, href: `${base}/equipo/nuevo` },
    { key: "share", done: false, href: `${base}/compartir` },
  ] as const;
  const next = steps.find((step) => !step.done) ?? steps[0];
  return (
    <section className="first-steps" aria-labelledby="primeros-pasos">
      <h2 id="primeros-pasos">{t("title")}</h2>
      <ol className="first-steps-list">
        {steps.map((step) => (
          <li key={step.key} data-done={step.done ? "true" : undefined}>
            <span className="first-steps-state">{step.done ? t("done") : t("todo")}</span>{" "}
            {t(`${step.key}`)}
          </li>
        ))}
      </ol>
      <p>
        <Link className="button-primary" href={next.href}>
          {t(`${next.key}Cta`)}
        </Link>
      </p>
    </section>
  );
}
