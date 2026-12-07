"use client";

import { DEFAULT_TIME_ZONE, SALON_LOCALES, SPAIN_TIME_ZONES } from "@cortame/core";
import { LOCALE_META, isLocale } from "@cortame/i18n/locales";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { ErrorSummary } from "@/components/form/error-summary";
import { InfoTip } from "@/components/info-tip";
import { Link } from "@/i18n/navigation";
import {
  createSalon,
  type CreateSalonError,
  type CreateSalonState,
  type SalonField,
} from "@/server/salons/actions";

const initialState: CreateSalonState = { errors: [], values: {} };

const TIME_ZONE_LABEL = {
  "Europe/Madrid": "madrid",
  "Atlantic/Canary": "canary",
  "Africa/Ceuta": "ceuta",
} as const satisfies Record<(typeof SPAIN_TIME_ZONES)[number], string>;

/** Error que se muestra junto a cada campo. */
const FIELD_ERRORS: Record<SalonField, CreateSalonError[]> = {
  name: ["name"],
  slug: ["slug", "slugAuto", "slugTaken"],
  phone: ["phone"],
  address: ["address"],
  agreement: ["agreement"],
};

export function CreateSalonForm({ locale }: { locale: string }) {
  const t = useTranslations("salon.create");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(createSalon, initialState);
  const value = (key: string) => state.values[key];

  const fieldError = (field: SalonField) =>
    FIELD_ERRORS[field].find((e) => state.errors.includes(e));

  // Aviso general: el motivo si no es de un campo; si no, que revise los campos marcados.
  const summary =
    state.errors.find((e) => e === "limit" || e === "generic") ??
    (state.errors.length > 0 ? "review" : null);

  const describedBy = (field: SalonField, hint?: string) =>
    [hint, fieldError(field) ? `${field}-error` : undefined].filter(Boolean).join(" ") || undefined;

  const errorFor = (field: SalonField) => {
    const error = fieldError(field);
    return error ? (
      <p id={`${field}-error`} className="error field-error">
        {t(`errors.${error}`)}
      </p>
    ) : null;
  };

  return (
    <form action={formAction} className="stack" noValidate>
      {summary ? (
        <ErrorSummary
          title={t(`errors.${summary}`)}
          items={(Object.keys(FIELD_ERRORS) as SalonField[]).flatMap((field) => {
            const error = fieldError(field);
            return error ? [{ target: field, message: t(`errors.${error}`) }] : [];
          })}
          focusKey={state}
        />
      ) : null}

      <div className="field">
        <label htmlFor="name">{t("name")}</label>
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="organization"
          required
          maxLength={120}
          defaultValue={value("name")}
          aria-invalid={fieldError("name") ? true : undefined}
          aria-describedby={describedBy("name")}
        />
        {errorFor("name")}
      </div>

      <div className="field">
        <InfoTip label={tCommon("moreInfo")} text={t("slugHint")}>
          <label htmlFor="slug">{t("slug")}</label>
        </InfoTip>
        <input
          id="slug"
          name="slug"
          type="text"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={60}
          dir="ltr"
          defaultValue={value("slug")}
          aria-invalid={fieldError("slug") ? true : undefined}
          aria-describedby={describedBy("slug")}
        />
        {errorFor("slug")}
      </div>

      <div className="field">
        <label htmlFor="timeZone">{t("timeZone")}</label>
        <select id="timeZone" name="timeZone" defaultValue={value("timeZone") ?? DEFAULT_TIME_ZONE}>
          {SPAIN_TIME_ZONES.map((zone) => (
            <option key={zone} value={zone}>
              {t(`timeZones.${TIME_ZONE_LABEL[zone]}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="defaultLocale">{t("defaultLocale")}</label>
        <select
          id="defaultLocale"
          name="defaultLocale"
          defaultValue={value("defaultLocale") ?? (isLocale(locale) ? locale : "es")}
        >
          {SALON_LOCALES.map((code) => (
            <option key={code} value={code} lang={code}>
              {LOCALE_META[code].nativeName}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="phone">{t("phone")}</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          maxLength={30}
          dir="ltr"
          defaultValue={value("phone")}
          aria-invalid={fieldError("phone") ? true : undefined}
          aria-describedby={describedBy("phone")}
        />
        {errorFor("phone")}
      </div>

      <div className="field">
        <label htmlFor="address">{t("address")}</label>
        <input
          id="address"
          name="address"
          type="text"
          autoComplete="street-address"
          maxLength={200}
          defaultValue={value("address")}
          aria-invalid={fieldError("address") ? true : undefined}
          aria-describedby={describedBy("address")}
        />
        {errorFor("address")}
      </div>

      {/* Contrato de encargo del tratamiento (RGPD art. 28, RNF-52, ADR 0018). */}
      <div className="privacy">
        <p id="agreement-hint" className="hint">
          {t("agreementHint")}{" "}
          <Link href="/contrato-encargo" target="_blank">
            {t("agreementLink")}
          </Link>
        </p>
        <div className="check">
          <input
            id="agreement"
            name="agreement"
            type="checkbox"
            required
            aria-invalid={fieldError("agreement") ? true : undefined}
            aria-describedby={describedBy("agreement", "agreement-hint")}
          />
          <label htmlFor="agreement">{t("agreement")}</label>
        </div>
        {errorFor("agreement")}
      </div>

      <button className="button-primary" type="submit" disabled={pending}>
        {pending ? t("saving") : t("submit")}
      </button>
    </form>
  );
}
