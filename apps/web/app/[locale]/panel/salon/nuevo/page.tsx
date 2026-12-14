import { getTranslations } from "next-intl/server";
import { requirePanelSession } from "@/server/auth/guard";
import { CreateSalonForm } from "./create-salon-form";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pageTitles");
  return { title: t("salonNew") };
}

export default async function NewSalonPage() {
  const session = await requirePanelSession();
  const t = await getTranslations("salon.create");
  return (
    <>
      <h1>{t("title")}</h1>
      <CreateSalonForm locale={session.locale} />
    </>
  );
}
