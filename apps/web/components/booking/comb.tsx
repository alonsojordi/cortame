/**
 * El peine del día (docs/05-diseno.md §2): una púa por cada 15 minutos del horario del
 * salón. Púa llena = ocupado; púa corta en color hueco = libre. Es solo una imagen: las
 * horas de verdad son los botones de debajo, así que para el lector de pantalla basta con
 * un resumen.
 */
export function Comb({
  teeth,
  label,
}: {
  teeth: { free: boolean; label: string }[];
  label: string;
}) {
  return (
    <div className="comb" role="img" aria-label={label}>
      <div className="comb-teeth">
        {teeth.map((tooth) => (
          <span
            key={tooth.label}
            className="comb-tooth"
            data-free={tooth.free ? "true" : undefined}
          />
        ))}
      </div>
      <div className="comb-hours" aria-hidden="true">
        {teeth.map((tooth) => (
          <span key={tooth.label}>
            {tooth.label.endsWith(":00") ? String(Number(tooth.label.slice(0, 2))) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
