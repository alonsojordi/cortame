import { getLegalDocument, type LegalBlock, type LegalDocumentId } from "@cortame/i18n/legal";
import { isLocale } from "@cortame/i18n";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { formatLegalDate } from "./format";

/** Los textos solo llevan direcciones https sueltas: se convierten en enlaces. */
function withLinks(text: string): ReactNode[] {
  return text.split(/(https:\/\/[^\s),]+)/).map((part, index) =>
    part.startsWith("https://") ? (
      <a key={index} href={part} rel="noopener noreferrer">
        {part}
      </a>
    ) : (
      part
    ),
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string") return <p>{withLinks(block)}</p>;
  return (
    <ul>
      {block.list.map((item) => (
        <li key={item}>{withLinks(item)}</li>
      ))}
    </ul>
  );
}

/**
 * Página de un texto legal de Cortame (RF-61, ADR 0018). Castellano y catalán; el resto de
 * idiomas ven el castellano con un aviso y lang="es", para que el lector de pantalla lo
 * pronuncie bien (WCAG 3.1.2).
 */
export async function LegalDocumentPage({ id }: { id: LegalDocumentId }) {
  const locale = await getLocale();
  const t = await getTranslations("legal");
  const { document, language, fallback } = getLegalDocument(isLocale(locale) ? locale : "es", id);

  return (
    <article className="legal" lang={fallback ? language : undefined}>
      {fallback ? (
        <p className="notice" role="note" lang={locale}>
          {t("onlyIn")}
        </p>
      ) : null}
      <h1>{document.title}</h1>
      <p className="notice" role="note">
        {fallback ? <span lang={locale}>{t("draft")}</span> : t("draft")}{" "}
        <span lang={fallback ? locale : undefined}>
          {t("updated", { date: formatLegalDate(locale) })}
        </span>
      </p>
      <p className="legal-intro">{document.intro}</p>
      {document.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.content.map((block, index) => (
            <Block key={index} block={block} />
          ))}
        </section>
      ))}
    </article>
  );
}
