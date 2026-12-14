import { getTranslations } from "next-intl/server";
import { SubmitButton } from "@/components/submit-button";
import { Link } from "@/i18n/navigation";
import { dismissSetup, markWorksAlone } from "@/server/salons/setup-actions";
import type { SetupProgress } from "@/server/salons/setup";

/**
 * Primeros pasos (RF-47, ADR 0050): servicios, horario, equipo (o «trabajo solo») y compartir
 * el enlace. Cada paso lleva a su pantalla y se marca solo cuando está hecho de verdad. La
 * lista desaparece al completarse, y el propietario puede cerrarla antes.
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
    { key: "hours", done: progress.hasHours, href: `${base}/horario` },
    { key: "team", done: progress.hasTeam, href: `${base}/equipo/nuevo` },
    { key: "share", done: progress.hasShared, href: `${base}/compartir` },
  ] as const;
  return (
    <section className="first-steps" aria-labelledby="primeros-pasos">
      <h2 id="primeros-pasos">{t("title")}</h2>
      <ol className="first-steps-list">
        {steps.map((step) => (
          <li key={step.key} data-done={step.done ? "true" : undefined}>
            <span className="first-steps-state">{step.done ? t("done") : t("todo")}</span>{" "}
            <Link href={step.href}>{t(step.key)}</Link>
            {step.key === "team" && !step.done ? (
              <form action={markWorksAlone} className="first-steps-inline">
                <input type="hidden" name="salonId" value={salonId} />
                <SubmitButton
                  label={t("solo")}
                  pendingLabel={t("solo")}
                  className="button-secondary"
                />
              </form>
            ) : null}
          </li>
        ))}
      </ol>
      <form action={dismissSetup}>
        <input type="hidden" name="salonId" value={salonId} />
        <SubmitButton label={t("close")} pendingLabel={t("close")} className="button-secondary" />
      </form>
    </section>
  );
}
