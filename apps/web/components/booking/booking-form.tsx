"use client";

import { useTranslations } from "next-intl";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { solveChallenge, type PowChallenge } from "@/lib/proof-of-work";
import { bookAppointment, type BookingField, type BookingState } from "@/server/booking/actions";
import { Link } from "@/i18n/navigation";
import { ErrorSummary } from "@/components/form/error-summary";

interface Props {
  /** Modo prueba (ADR 0010): la información de privacidad avisa de que es una prueba. */
  testMode: boolean;
  /** Anunciar los recordatorios por WhatsApp (interruptor WHATSAPP_REMINDERS, ver docs/06). */
  whatsappReminders: boolean;
  slug: string;
  salonName: string;
  /** Un servicio o, en una reserva combinada (RF-15), varios. */
  serviceId?: string;
  serviceIds?: string[];
  staffId: string;
  startsAt: string;
  time: string;
  challenge: PowChallenge | null;
}

/**
 * Último paso de la reserva (RF-33): nombre, móvil, email y privacidad. Mientras la
 * persona escribe, el navegador resuelve el desafío antibots en segundo plano (RNF-23).
 * Se envía con onSubmit + startTransition para que React no vacíe el formulario si hay
 * un error: nunca se pierde lo escrito (01-producto.md §3).
 */
export function BookingForm(props: Props) {
  const t = useTranslations("booking");
  const id = useId();
  const [state, action, pending] = useActionState<BookingState, FormData>(bookAppointment, {
    status: "idle",
    challenge: props.challenge,
  });
  const challenge = state.challenge ?? props.challenge;
  const solutionRef = useRef<HTMLInputElement>(null);
  const solvingRef = useRef<Promise<unknown> | null>(null);

  // Cada respuesta del servidor trae un desafío nuevo: se resuelve en cuanto llega. La
  // solución anterior se borra al momento, para no enviarla nunca con el desafío nuevo.
  useEffect(() => {
    if (!challenge) return;
    if (solutionRef.current) solutionRef.current.value = "";
    let current = true;
    solvingRef.current = solveChallenge(challenge).then((n) => {
      if (current && solutionRef.current) solutionRef.current.value = n === null ? "" : String(n);
    });
    return () => {
      current = false;
    };
  }, [challenge]);

  // Si ya escribió el email (al enviar), el error «móvil o email, al menos uno» no marca el móvil.
  const [emailFilled, setEmailFilled] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    startTransition(async () => {
      await solvingRef.current;
      const data = new FormData(form, submitter);
      setEmailFilled(String(data.get("email") ?? "").trim() !== "");
      action(data);
    });
  };

  const reported = state.status === "invalid" ? state.fields : [];
  // «Móvil o email, al menos uno» no se muestra si ya escribió el email: su propio error basta.
  const withoutContact = reported.filter((field) => field !== "contact");
  const invalid = emailFilled && withoutContact.length > 0 ? withoutContact : reported;
  const errorId = (field: BookingField) => `${id}-${field}-error`;
  const fieldProps = (field: BookingField) => ({
    "aria-invalid": invalid.includes(field) ? true : undefined,
    "aria-describedby": invalid.includes(field) ? errorId(field) : undefined,
  });
  // Falta móvil y email: el error es de los dos campos a la vez.
  const noContact = invalid.includes("contact");
  const fieldError = (field: BookingField) =>
    invalid.includes(field) ? (
      <p className="field-error error" id={errorId(field)}>
        {t(`errors.${field}`)}
      </p>
    ) : null;

  const fieldIds: Record<BookingField, string> = {
    name: `${id}-name`,
    phone: `${id}-phone`,
    email: `${id}-email`,
    contact: `${id}-phone`,
    privacy: `${id}-privacy`,
  };

  return (
    <form className="stack booking-form" onSubmit={onSubmit} noValidate>
      <input type="hidden" name="slug" value={props.slug} />
      {props.serviceIds ? (
        <input type="hidden" name="serviceIds" value={props.serviceIds.join(",")} />
      ) : (
        <input type="hidden" name="serviceId" value={props.serviceId ?? ""} />
      )}
      <input type="hidden" name="staffId" value={props.staffId} />
      <input type="hidden" name="startsAt" value={props.startsAt} />
      <input type="hidden" name="powSalt" value={challenge?.salt ?? ""} />
      <input type="hidden" name="powChallenge" value={challenge?.challenge ?? ""} />
      <input type="hidden" name="powMax" value={challenge?.max ?? ""} />
      <input type="hidden" name="powSignature" value={challenge?.signature ?? ""} />
      <input type="hidden" name="powSolution" ref={solutionRef} defaultValue="" />
      {/* Campo trampa: invisible para las personas y para el lector de pantalla. */}
      <div className="trap" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {state.status === "taken" ? (
        <div className="alert-box" role="alert">
          <p>{state.alternatives.length > 0 ? t("errors.taken") : t("errors.takenNone")}</p>
          {state.alternatives.length > 0 ? (
            <ul className="times">
              {state.alternatives.map((slot) => (
                <li key={slot.startsAt}>
                  <button
                    className="time"
                    type="submit"
                    name="otherStartsAt"
                    value={slot.startsAt}
                    disabled={pending}
                  >
                    <span>{slot.time}</span>
                    <span className="time-day">{slot.day}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {state.status === "rate" || state.status === "bot" || state.status === "error" ? (
        <ErrorSummary
          title={t(state.status === "error" ? "errors.generic" : `errors.${state.status}`)}
          items={[]}
          focusKey={state}
        />
      ) : null}
      {invalid.length > 0 ? (
        <ErrorSummary
          title={t("errors.review")}
          items={(Object.keys(fieldIds) as BookingField[])
            .filter((field) => invalid.includes(field))
            .map((field) => ({ target: fieldIds[field], message: t(`errors.${field}`) }))}
          focusKey={state}
        />
      ) : null}

      <div className="field">
        <label htmlFor={`${id}-name`}>{t("name")}</label>
        <input
          id={`${id}-name`}
          name="name"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          {...fieldProps("name")}
        />
        {fieldError("name")}
      </div>
      <p className="hint" id={`${id}-contact-hint`}>
        {t("contactHint")}{" "}
        {props.whatsappReminders ? t("contactMobileReminders") : t("contactMobileBetter")}
      </p>
      <div className="field">
        <label htmlFor={`${id}-phone`}>{t("phone")}</label>
        <input
          id={`${id}-phone`}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
          aria-describedby={[
            `${id}-phone-hint`,
            invalid.includes("phone") ? errorId("phone") : "",
            noContact ? errorId("contact") : "",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={invalid.includes("phone") || noContact ? true : undefined}
        />
        <p className="hint" id={`${id}-phone-hint`}>
          {t("phoneHint")}
        </p>
        {fieldError("phone")}
      </div>
      <div className="field">
        <label htmlFor={`${id}-email`}>{t("email")}</label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          aria-describedby={
            [invalid.includes("email") ? errorId("email") : "", noContact ? errorId("contact") : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
          aria-invalid={invalid.includes("email") || noContact ? true : undefined}
        />
        {fieldError("email")}
        {fieldError("contact")}
      </div>

      <div className="privacy">
        <p className="hint" id={`${id}-privacy-info`}>
          {t("privacyInfo", { salon: props.salonName })}{" "}
          <Link href={`/s/${props.slug}/privacidad`} target="_blank">
            {t("privacyLink")}
          </Link>
          {props.testMode ? <> {t("privacyTest")}</> : null}
        </p>
        <div className="check">
          <input
            id={`${id}-privacy`}
            name="privacy"
            type="checkbox"
            required
            aria-describedby={[
              `${id}-privacy-info`,
              invalid.includes("privacy") ? errorId("privacy") : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-invalid={invalid.includes("privacy") ? true : undefined}
          />
          <label htmlFor={`${id}-privacy`}>{t("privacyAccept")}</label>
        </div>
        {fieldError("privacy")}
      </div>

      <button className="button-primary booking-submit" type="submit" disabled={pending}>
        {pending
          ? t("submitting")
          : t.rich("submit", {
              time: props.time,
              hour: (chunks) => <span className="numeric-inline">{chunks}</span>,
            })}
      </button>
      <p className="visually-hidden" aria-live="polite">
        {pending ? t("submitting") : ""}
      </p>
    </form>
  );
}
