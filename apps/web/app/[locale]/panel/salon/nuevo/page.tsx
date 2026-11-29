import { getTranslations } from "next-intl/server";
import { requirePanelSession } from "@/server/auth/guard";
import { CreateSalonForm } from "./create-salon-form";

export default async function NewSalonPage() {
  const session = await requirePanelSession();
  const t = await getTranslations("salon.create");
  return (
    <>
      <h1>{t("title")}</h1>
      <p>{t("intro")}</p>
      <CreateSalonForm locale={session.locale} />
    </>
  );
}
