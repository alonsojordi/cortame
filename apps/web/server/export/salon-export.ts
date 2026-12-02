import { buildIcsCalendar, Temporal, toCsv } from "@cortame/core";

/**
 * Exportación completa del salón (RF-62; RGPD art. 20, portabilidad): clientes, citas,
 * servicios, equipo y notas técnicas en CSV, y las citas futuras en .ics, dentro de un ZIP.
 * Todo son funciones puras: de los datos ya leídos a los archivos. Las fechas y horas van en
 * la zona horaria del salón, en columnas separadas, para abrirse bien en Excel y poder volver
 * a importarse (RF-63).
 */
export interface ExportClient {
  name: string;
  phone: string | null;
  email: string | null;
  locale: string;
  notes: string | null;
  createdAt: string;
  anonymizedAt: string | null;
}

export interface ExportAppointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  source: string;
  contactName: string;
  contactEmail: string | null;
  createdAt: string;
  clientPhone: string;
  items: { position: number; serviceName: string; staffName: string | null }[];
}

export interface ExportService {
  name: string;
  category: string | null;
  priceCents: number | null;
  priceFrom: boolean;
  minutes: number;
  bufferMinutes: number;
  onlineBookable: boolean;
  active: boolean;
}

export interface ExportStaff {
  name: string;
  active: boolean;
  hasAccount: boolean;
}

export interface ExportTechnicalNote {
  clientName: string;
  clientPhone: string;
  createdAt: string;
  body: string;
}

export interface SalonExportData {
  salon: { name: string; timeZone: string; address: string | null; phone: string | null };
  clients: ExportClient[];
  appointments: ExportAppointment[];
  services: ExportService[];
  staff: ExportStaff[];
  technicalNotes: ExportTechnicalNote[];
}

export interface ExportFile {
  name: string;
  data: Buffer;
}

const yesNo = (value: boolean) => (value ? "sí" : "no");

/** Euros con dos decimales y punto, sin símbolo ("12.50"): lo entiende cualquier hoja de cálculo. */
function euros(cents: number | null): string {
  return cents === null ? "" : (cents / 100).toFixed(2);
}

function local(iso: string, timeZone: string) {
  const zoned = Temporal.Instant.from(iso).toZonedDateTimeISO(timeZone);
  return {
    date: zoned.toPlainDate().toString(),
    time: zoned.toPlainTime().toString({ smallestUnit: "minute" }),
  };
}

function utf8(text: string): Buffer {
  return Buffer.from(text, "utf8");
}

const README = `Exportación de datos de Cortame

Estos archivos son una copia completa de los datos de tu salón. Son tuyos: puedes llevártelos cuando quieras.

- clientes.csv: ficha de cada cliente (nombre, móvil, email, idioma, notas privadas).
- citas.csv: todas las citas, una fila por servicio. Fecha y horas en la zona horaria del salón.
- servicios.csv: servicios, precios y duración total en minutos.
- equipo.csv: profesionales y si tienen cuenta de acceso.
- notas-tecnicas.csv: notas técnicas de cada cliente (fórmulas de color, observaciones).
- citas-futuras.ics: las citas pendientes o confirmadas que aún no han llegado, para abrirlas en un calendario.

Los CSV están en UTF-8 con BOM, separados por comas, y se abren en Excel, Numbers y LibreOffice con las tildes bien. Si una celda de texto empieza por = + - o @, se le ha puesto una comilla simple delante para que ningún programa la ejecute como fórmula. Los móviles van en formato internacional (por ejemplo +34600111222).

Este archivo contiene datos personales de tus clientes. Guárdalo en un sitio seguro y bórralo cuando ya no lo necesites.
`;

export function buildSalonExport(data: SalonExportData, now: Temporal.Instant): ExportFile[] {
  const zone = data.salon.timeZone;

  const clients = toCsv(
    ["nombre", "movil", "email", "idioma", "notas_privadas", "cliente_desde", "datos_suprimidos"],
    data.clients.map((c) => [
      c.name,
      c.phone,
      c.email,
      c.locale,
      c.notes,
      local(c.createdAt, zone).date,
      yesNo(c.anonymizedAt !== null),
    ]),
  );

  const appointments = toCsv(
    [
      "id_cita",
      "fecha",
      "hora_inicio",
      "hora_fin",
      "estado",
      "origen",
      "cliente",
      "movil",
      "email_contacto",
      "servicio",
      "profesional",
      "creada",
    ],
    data.appointments.flatMap((a) => {
      const start = local(a.startsAt, zone);
      const end = local(a.endsAt, zone);
      const items = [...a.items].sort((x, y) => x.position - y.position);
      return (items.length > 0 ? items : [{ position: 0, serviceName: "", staffName: null }]).map(
        (item) => [
          a.id,
          start.date,
          start.time,
          end.time,
          a.status,
          a.source,
          a.contactName,
          a.clientPhone,
          a.contactEmail,
          item.serviceName,
          item.staffName,
          local(a.createdAt, zone).date,
        ],
      );
    }),
  );

  const services = toCsv(
    [
      "nombre",
      "categoria",
      "precio_eur",
      "precio_desde",
      "duracion_min",
      "limpieza_min",
      "reservable_online",
      "activo",
    ],
    data.services.map((s) => [
      s.name,
      s.category,
      euros(s.priceCents),
      yesNo(s.priceFrom),
      s.minutes,
      s.bufferMinutes,
      yesNo(s.onlineBookable),
      yesNo(s.active),
    ]),
  );

  const staff = toCsv(
    ["nombre", "activo", "tiene_cuenta"],
    data.staff.map((s) => [s.name, yesNo(s.active), yesNo(s.hasAccount)]),
  );

  const technicalNotes = toCsv(
    ["cliente", "movil", "fecha", "nota"],
    data.technicalNotes.map((n) => [
      n.clientName,
      n.clientPhone,
      local(n.createdAt, zone).date,
      n.body,
    ]),
  );

  const upcoming = data.appointments.filter(
    (a) =>
      (a.status === "pending" || a.status === "confirmed") &&
      Temporal.Instant.compare(Temporal.Instant.from(a.endsAt), now) > 0,
  );
  const ics = buildIcsCalendar(
    upcoming.map((a) => {
      const first = [...a.items].sort((x, y) => x.position - y.position)[0];
      return {
        uid: `${a.id}@cortame`,
        sequence: 0,
        method: "PUBLISH" as const,
        start: Temporal.Instant.from(a.startsAt),
        end: Temporal.Instant.from(a.endsAt),
        stamp: now,
        summary: `${first?.serviceName ?? "Cita"} · ${a.contactName}`,
        location: data.salon.address,
        description: first?.staffName ? `Con ${first.staffName}` : null,
      };
    }),
  );

  return [
    { name: "LEEME.txt", data: utf8(README) },
    { name: "clientes.csv", data: utf8(clients) },
    { name: "citas.csv", data: utf8(appointments) },
    { name: "servicios.csv", data: utf8(services) },
    { name: "equipo.csv", data: utf8(staff) },
    { name: "notas-tecnicas.csv", data: utf8(technicalNotes) },
    { name: "citas-futuras.ics", data: utf8(ics) },
  ];
}
