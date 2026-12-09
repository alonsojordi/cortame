import { agendaWindow, assignLanes, placeOnAgenda, Temporal, weekStart } from "@cortame/core";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AgendaNav } from "@/components/agenda/agenda-nav";
import { CalendarGrid, type CalendarColumn } from "@/components/agenda/calendar-grid";
import { WeekList } from "@/components/agenda/week-list";
import { localDate, longDate, shortWeekday, timeLabel } from "@/components/booking/format";
import { Link } from "@/i18n/navigation";
import { ALL_STAFF, defaultStaff, parseAgendaParams } from "@/server/agenda/params";
import { getAgendaDay, getAgendaWeek } from "@/server/agenda/queries";
import { requirePanelSession } from "@/server/auth/guard";
import { getSalonAccess } from "@/server/salons/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("agenda");
  return { title: t("weekTitle") };
}

/**
 * Agenda de la semana (RF-20), de lunes a domingo, con el mismo calendario que el día: una
 * columna por día y las horas fijas a la izquierda. Tocar el día lleva a su calendario.
 */
export default async function AgendaWeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ salonId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requirePanelSession();
  const { salonId } = await params;
  const salon = await getSalonAccess(session, salonId);
  if (!salon) notFound();

  const today = localDate(Temporal.Now.instant(), salon.timeZone);
  const query = parseAgendaParams(await searchParams, today);
  const monday = weekStart(query.date);
  const [t, locale, day, week] = await Promise.all([
    getTranslations("agenda"),
    getLocale(),
    // El equipo activo sale de la agenda del día: mismo filtro que la vista de día.
    getAgendaDay(session, salon, query.date),
    getAgendaWeek(session, salon, monday),
  ]);
  const selected =
    query.staff && (query.staff === ALL_STAFF || day.staff.some((s) => s.id === query.staff))
      ? query.staff
      : defaultStaff(day.staff);
  const staffName = new Map(day.staff.map((s) => [s.id, s.name]));
  const staffColor = new Map(day.staff.map((s) => [s.id, s.color]));
  const days = Array.from({ length: 7 }, (_, i) => monday.add({ days: i }));
  const appointments = week.filter((a) => selected === ALL_STAFF || a.staffId === selected);

  // Un solo tramo de horas para toda la semana: el de los días que tienen citas.
  const dayItems = days.map((date) => ({
    date,
    list: appointments.filter((a) => localDate(a.start, salon.timeZone).equals(date)),
  }));
  const windows = dayItems
    .filter((d) => d.list.length > 0)
    .map((d) => agendaWindow(d.date, salon.timeZone, [], d.list));
  const window = windows.length
    ? {
        startMinute: Math.min(...windows.map((w) => w.startMinute)),
        endMinute: Math.max(...windows.map((w) => w.endMinute)),
      }
    : agendaWindow(monday, salon.timeZone, [], []);

  const columns: CalendarColumn[] = dayItems.map(({ date, list }) => {
    const lanes = assignLanes(list);
    return {
      key: `dia-${date.toString()}`,
      head: `${shortWeekday(date, locale)} ${date.day}`,
      headHref: {
        pathname: `/panel/salones/${salon.id}/agenda`,
        query: { dia: date.toString(), profesional: selected },
      },
      current: date.equals(today),
      blocked: [],
      items: list.flatMap((a, i) => {
        const at = placeOnAgenda(a, date, salon.timeZone, window);
        return at
          ? [
              {
                key: a.id,
                row: at.row,
                span: at.span,
                lane: lanes[i]?.lane ?? 0,
                lanes: lanes[i]?.lanes ?? 1,
                href: {
                  pathname: `/panel/salones/${salon.id}/agenda/cita/${a.id}`,
                  query: { vista: "semana", profesional: selected },
                },
                status: a.status,
                time: timeLabel(a.start, salon.timeZone),
                title: a.clientName,
                service: a.serviceName,
                color: selected === ALL_STAFF ? staffColor.get(a.staffId) : undefined,
                extra:
                  selected === ALL_STAFF
                    ? t("with", { staff: staffName.get(a.staffId) ?? "" })
                    : undefined,
              },
            ]
          : [];
      }),
    };
  });

  return (
    <div className="agenda agenda-wide">
      <p className="breadcrumb">
        <Link href={`/panel/salones/${salon.id}`}>{salon.name}</Link>
      </p>
      <h1>{t("weekTitle")}</h1>
      <AgendaNav
        salonId={salon.id}
        view="semana"
        date={query.date}
        today={today}
        staff={day.staff}
        selected={selected}
      />
      <p className="hint">
        {t("weekOf", {
          from: longDate(days[0] ?? monday, locale),
          to: longDate(days[6] ?? monday, locale),
        })}
      </p>
      <WeekList
        jump={days.map((date) => ({
          key: date.toString(),
          letter: date.toLocaleString(locale, { weekday: "narrow" }),
          number: date.day,
          label: longDate(date, locale),
          href: {
            pathname: `/panel/salones/${salon.id}/agenda/semana`,
            query: { dia: date.toString(), profesional: selected },
          },
          current: date.equals(today),
        }))}
        days={dayItems.map(({ date, list }) => ({
          past: Temporal.PlainDate.compare(date, query.date) < 0,
          key: date.toString(),
          head: longDate(date, locale),
          headHref: {
            pathname: `/panel/salones/${salon.id}/agenda`,
            query: { dia: date.toString(), profesional: selected },
          },
          current: date.equals(today),
          items: list.map((a) => ({
            key: a.id,
            href: {
              pathname: `/panel/salones/${salon.id}/agenda/cita/${a.id}`,
              query: { vista: "semana", profesional: selected },
            },
            time: timeLabel(a.start, salon.timeZone),
            client: a.clientName,
            service: a.serviceName,
            staff: selected === ALL_STAFF ? (staffName.get(a.staffId) ?? "") : undefined,
            color: selected === ALL_STAFF ? staffColor.get(a.staffId) : undefined,
          })),
        }))}
      />
      <div className="week-grid-only">
        <CalendarGrid
          corner={monday.toLocaleString(locale, { month: "short" })}
          window={window}
          columns={columns}
        />
      </div>
    </div>
  );
}
