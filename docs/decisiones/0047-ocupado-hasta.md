# 0047 · «Ocupado hasta»: avisar de que se atiende a alguien sin cita

Estado: aceptada · Fecha: 2026-12-09 · Requisitos: RF-12, RF-28

## Contexto
Un profesional puede estar atendiendo en persona a alguien sin cita (RF-28) y no tener forma de decir hasta cuándo. Los clientes seguían viendo huecos que no iban a poder atender.

## Decisiones
1. **Un botón «Ocupado hasta…» en el Inicio del panel.** Se elige la hora (sugerida: media hora más) y «Marcar como ocupado». Si ya hay una marca, se enseña «Ocupado hasta las HH:MM» con «Quitar». Cada profesional marca lo suyo; propietario y recepción, a cualquiera del salón (mismo permiso que la agenda, `app.can_manage_agenda`).
2. **Se guarda en `time_off`** con la columna nueva `kind` (`absence` por defecto, `busy` para esta marca). Así la disponibilidad pública y la agenda, que ya leen `time_off`, quitan ese tramo sin cambios. No sale en la lista de ausencias del horario.
3. **Caduca sola**: el tramo es de «ahora» a la hora elegida, como mucho 12 horas. Marcar de nuevo sustituye la marca anterior (una activa por profesional) y se limpian las caducadas.
4. **Postgres decide**: `public.set_busy_until` y `public.clear_busy` (`security definer`, `search_path = ''`) comprueban permiso y límites; la hora se interpreta con la zona del salón, leída de la base de datos.
5. No cancela ni mueve citas ya existentes en ese rato.

## Consecuencias
Sin tabla nueva ni cambios en el motor de huecos. Los textos están en los cinco idiomas (traducción automática hasta que se revise).
