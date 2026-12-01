import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ImportWizard } from "@/components/import/import-wizard";
import { Link } from "@/i18n/navigation";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";
import { undoImport } from "@/server/import/actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("importPage");
  return { title: t("metaTitle") };
}

/**
 * Traer datos de otra agenda (RF-63): importar clientes o citas futuras desde un CSV, con vista
 * previa, y deshacer una importación. Solo el propietario. Los resultados de deshacer llegan por
 * la dirección (?deshecho=citas-clientes) con solo dos números, nunca datos de clientes.
 */
export default async function ImportPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<{ deshecho?: string; error?: string }>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const query = await searchParams;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();
  const [t, tData, format] = await Promise.all([
    getTranslations("importPage"),
    getTranslations("dataPage"),
    getFormatter(),
  ]);
  const base = `/panel/salones/${salon.id}`;

  const header = (
    <>
      <p className="breadcrumb">
        <Link href={`${base}/datos`}>{tData("title")}</Link>
      </p>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
    </>
  );
  if (salon.role !== "owner") {
    return (
      <>
        {header}
        <p className="notice" role="note">
          {t("ownerOnly")}
        </p>
      </>
    );
  }

  const [services, staff, batches] = await Promise.all([
    session.supabase
      .from("services")
      .select("id, name")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("name"),
    session.supabase
      .from("staff")
      .select("id, name")
      .eq("salon_id", salon.id)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    session.supabase
      .from("import_batches")
      .select("id, kind, created_at, clients_created, appointments_created, undone_at")
      .eq("salon_id", salon.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const undone = /^(\d{1,5})-(\d{1,5})$/.exec(query.deshecho ?? "");
  const problem = z.enum(["forbidden", "error"]).safeParse(query.error);

  return (
    <>
      {header}
      {undone ? (
        <p className="notice" role="status">
          {t("undoDone", { appointments: Number(undone[1]), clients: Number(undone[2]) })}
        </p>
      ) : null}
      {problem.success ? (
        <p className="error" role="alert">
          {t(`problems.${problem.data}`)}
        </p>
      ) : null}

      <ImportWizard salonId={salon.id} services={services.data ?? []} staff={staff.data ?? []} />

      <section className="stack" aria-labelledby="import-recent">
        <h2 id="import-recent">{t("recentTitle")}</h2>
        <p className="hint">{t("recentHint")}</p>
        {!batches.data || batches.data.length === 0 ? (
          <p>{t("recentEmpty")}</p>
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-labelledby="recent-caption">
            <table>
              <caption id="recent-caption" className="visually-hidden">
                {t("recentTitle")}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t("colWhen")}</th>
                  <th scope="col">{t("colWhat")}</th>
                  <th scope="col">{t("colUndo")}</th>
                </tr>
              </thead>
              <tbody>
                {batches.data.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      {format.dateTime(new Date(batch.created_at), {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: salon.timeZone,
                      })}
                    </td>
                    <td>
                      {t("recentCounts", {
                        clients: batch.clients_created,
                        appointments: batch.appointments_created,
                      })}
                    </td>
                    <td>
                      {batch.undone_at ? (
                        t("undone")
                      ) : (
                        <form action={undoImport}>
                          <input type="hidden" name="salonId" value={salon.id} />
                          <input type="hidden" name="batchId" value={batch.id} />
                          <button type="submit" className="button-secondary">
                            {t("undo")}
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
