import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getDeletionReceipt } from "@/server/deletion/queries";
import { createSupabaseServerClient } from "@/server/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("receiptPage");
  // El justificante es privado de quien tiene el código: que ningún buscador lo guarde.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/**
 * Justificante de baja de un salón (RF-65): cualquiera con el código comprueba que la baja se
 * pidió y, si ya se ejecutó, cuándo y cuántas fichas se borraron. No lleva el nombre del salón,
 * ni su id, ni datos de personas: solo fechas, cuentas y una huella para detectar copias alteradas.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const receipt = await getDeletionReceipt(supabase, id);
  if (!receipt) notFound();
  const [t, format] = await Promise.all([getTranslations("receiptPage"), getFormatter()]);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Europe/Madrid",
    });

  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <p className="notice" role="status">
        <strong>{t(`status.${receipt.status}`)}</strong>
      </p>
      <dl className="stats">
        <div>
          <dt>{t("code")}</dt>
          <dd dir="ltr">{receipt.id}</dd>
        </div>
        <div>
          <dt>{t("requested")}</dt>
          <dd>{when(receipt.requested_at)}</dd>
        </div>
        {receipt.status === "pending" ? (
          <div>
            <dt>{t("scheduled")}</dt>
            <dd>{when(receipt.scheduled_at)}</dd>
          </div>
        ) : null}
        {receipt.cancelled_at ? (
          <div>
            <dt>{t("cancelledAt")}</dt>
            <dd>{when(receipt.cancelled_at)}</dd>
          </div>
        ) : null}
        {receipt.executed_at ? (
          <div>
            <dt>{t("executedAt")}</dt>
            <dd>{when(receipt.executed_at)}</dd>
          </div>
        ) : null}
      </dl>

      {receipt.status === "executed" ? (
        <section className="stack" aria-labelledby="receipt-counts">
          <h2 id="receipt-counts">{t("countsTitle")}</h2>
          <dl className="stats">
            <div>
              <dt>{t("clients")}</dt>
              <dd className="numeric">{format.number(receipt.clients_deleted ?? 0)}</dd>
            </div>
            <div>
              <dt>{t("appointments")}</dt>
              <dd className="numeric">{format.number(receipt.appointments_deleted ?? 0)}</dd>
            </div>
            <div>
              <dt>{t("services")}</dt>
              <dd className="numeric">{format.number(receipt.services_deleted ?? 0)}</dd>
            </div>
            <div>
              <dt>{t("staff")}</dt>
              <dd className="numeric">{format.number(receipt.staff_deleted ?? 0)}</dd>
            </div>
          </dl>
          <h2>{t("fingerprintTitle")}</h2>
          <p className="hint">{t("fingerprintHint")}</p>
          <p dir="ltr" className="numeric" style={{ overflowWrap: "anywhere" }}>
            {receipt.fingerprint}
          </p>
          <h2>{t("refTitle")}</h2>
          <p className="hint">{t("refHint")}</p>
          <p dir="ltr" className="numeric" style={{ overflowWrap: "anywhere" }}>
            {receipt.salon_ref}
          </p>
        </section>
      ) : null}
      <p className="hint">{t("privacy")}</p>
    </>
  );
}
