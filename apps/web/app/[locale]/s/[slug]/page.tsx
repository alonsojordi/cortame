import {
  ANY_STAFF,
  bookingStepSchema,
  MAX_COMBO_SERVICES,
  MIN_COMBO_SERVICES,
} from "@cortame/core";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";

import { DAYS_SHOWN } from "@/components/booking/time-picker";

import {
  CancellationPolicy,
  SalonCover,
  SalonHoursList,
  SalonLinks,
} from "@/components/salon/salon-profile";
import { recordSalonVisit } from "@/server/share/visits";

import { getBookingSalon, staffForServices, type BookingService } from "@/server/booking/queries";
import { getSalonHighlights } from "@/server/booking/highlights";

import { SalonHeader, SalonHero, SoonestBar, soonestFor } from "./portada";
import { SeveralStep, ServiceStep, TimeOrDetails } from "./pasos";

type Search = Promise<Record<string, string | string[] | undefined>>;
type Params = Promise<{ slug: string }>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const salon = await getBookingSalon(slug);
  if (!salon) return {};
  const t = await getTranslations("booking");
  return { title: t("metaTitle", { salon: salon.name }) };
}

/**
 * Página pública de reserva (RF-30, RF-31, RF-32, RF-33). Una tarea por pantalla y cada
 * paso en la dirección, para que el botón de volver del móvil funcione. Todo se pinta en
 * el servidor: el navegador solo ejecuta JavaScript en el formulario de datos.
 */
export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { slug } = await params;
  const salon = await getBookingSalon(slug);
  if (!salon) notFound();

  const raw = await searchParams;
  const step = bookingStepSchema.parse({
    servicio: first(raw.servicio),
    servicios: raw.servicios,
    profesional: first(raw.profesional),
    dia: first(raw.dia),
    hora: first(raw.hora),
  });

  // Uno o varios servicios (RF-15). Una dirección con servicios que no existen vuelve a elegirlos.
  const single = salon.services.find((s) => s.id === step.servicio);
  const several = step.servicios.flatMap((id) => salon.services.find((s) => s.id === id) ?? []);
  const comboValid =
    several.length === step.servicios.length &&
    several.length >= MIN_COMBO_SERVICES &&
    several.length <= MAX_COMBO_SERVICES;
  const services: BookingService[] = single ? [single] : comboValid ? several : [];
  const wantsSeveral = !single && (first(raw.varios) === "1" || step.servicios.length > 0);

  const staffOptions = services.length > 0 ? staffForServices(salon, services) : [];
  // Con un solo profesional, el paso "¿con quién?" sobra. Con varios servicios, "me da igual"
  // puede repartirlos entre personas, así que solo sobra si nadie hace todos.
  const onlyStaff =
    services.length === 1 && staffOptions.length === 1 ? staffOptions[0] : undefined;
  const skipStaff = Boolean(onlyStaff) || (services.length > 1 && staffOptions.length === 0);
  const staffChoice =
    onlyStaff?.id ??
    (services.length > 1 && staffOptions.length === 0
      ? ANY_STAFF
      : (staffOptions.find((s) => s.id === step.profesional)?.id ?? ANY_STAFF));

  if (services.length === 0 && wantsSeveral) {
    return (
      <div className="booking">
        <SalonHeader salon={salon} />
        <SeveralStep salon={salon} chosen={step.servicios} submitted={first(raw.enviado) === "1"} />
      </div>
    );
  }

  if (services.length === 0) {
    // Portada del salón (propuesta C1): quién es, si está abierto y el hueco más próximo.
    const highlights = await getSalonHighlights(salon, DAYS_SHOWN);
    const tCommon = await getTranslations("common");
    // Primero se marca un servicio y luego se reserva (ADR 0037). Con un solo servicio ya viene marcado.
    const selected =
      salon.services.length === 1
        ? salon.services[0]
        : salon.services.find((s) => s.id === first(raw.elegido));
    const soonest = selected ? await soonestFor(salon, selected) : null;
    // Visita contada por origen (?o=, RF-3A): solo un contador, sin cookies ni datos personales.
    const requestHeaders = await headers();
    after(() => recordSalonVisit(salon.id, first(raw.o), requestHeaders));
    return (
      <div className="booking">
        <SalonCover salon={salon} />
        <SalonHero salon={salon} highlights={highlights} />
        <ServiceStep
          salon={salon}
          totalSteps={3}
          popularServiceId={highlights.popularServiceId}
          selectedId={selected?.id ?? null}
        />
        <details className="more-info">
          <summary>{tCommon("moreInfo")}</summary>
          <SalonHoursList salon={salon} />
          <SalonLinks salon={salon} />
          <CancellationPolicy salon={salon} />
        </details>
        <SoonestBar salon={salon} selected={selected ?? null} next={soonest} />
      </div>
    );
  }

  return (
    <div className="booking">
      <SalonHeader salon={salon} />
      <TimeOrDetails
        salon={salon}
        services={services}
        staffChoice={staffChoice}
        staffOptions={staffOptions}
        skipStaff={skipStaff}
        day={step.dia}
        startsAt={step.hora}
      />
    </div>
  );
}
