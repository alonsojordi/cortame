import { getLegalDocument, type LegalDocumentId } from "@cortame/i18n/legal";
import { isLocale } from "@cortame/i18n";
import type { Metadata } from "next";
import { LegalDocumentPage } from "./legal-document";

/** Lo común de las cinco páginas legales: título de la pestaña y contenido. */
export function legalPage(id: LegalDocumentId) {
  async function generateMetadata({
    params,
  }: {
    params: Promise<{ locale: string }>;
  }): Promise<Metadata> {
    const { locale } = await params;
    return { title: getLegalDocument(isLocale(locale) ? locale : "es", id).document.title };
  }

  function Page() {
    return <LegalDocumentPage id={id} />;
  }

  return { generateMetadata, Page };
}
