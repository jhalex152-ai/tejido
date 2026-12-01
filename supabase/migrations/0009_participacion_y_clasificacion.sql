-- Tejido · 0009: tipo de participación múltiple y clasificación interna solo para el administrador

-- ───────────── 1. Tipo de participación: varias opciones ─────────────
alter table hitos drop constraint if exists hitos_tipo_participacion_check;
alter table hitos alter column tipo_participacion type text[]
  using case when tipo_participacion is null then null else array[tipo_participacion] end;
alter table hitos add constraint hitos_tipo_participacion_check check (
  tipo_participacion is null
  or (coalesce(array_length(tipo_participacion, 1), 0) > 0
      and tipo_participacion <@ array['asistente','patrocinador','speaker','stand','organizador','otro']::text[]));

create or replace function crear_hito(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v rol_app := mi_rol(); v_eje smallint := coalesce(nullif(p->>'eje_id','')::smallint, 1);
  v_id uuid; v_slug text; v_base text; i int := 1; pc text; v_primero boolean := true;
  v_ini date := (p->>'fecha_inicio')::date; v_min date := fecha_minima_evento();
  v_exc text := nullif(trim(coalesce(p->>'excepcion_motivo','')), ''); v_sol uuid := auth.uid();
begin
  if v is null or v not in ('admin','lider_eventos','marcom','lider_impacto','comercial','posicionamiento') then
    raise exception 'Tu rol no puede crear solicitudes';
  end if;
  if v = 'lider_impacto' and v_eje <> 4 then raise exception 'El líder de impacto solo crea hitos del eje social'; end if;
  if jsonb_array_length(coalesce(p->'paises','[]'::jsonb)) = 0 then raise exception 'Indica al menos un país'; end if;
  if v_ini is null then raise exception 'Indica la fecha de inicio del evento'; end if;

  if v_ini < v_min then
    if v = 'admin' and v_exc is not null then null;
    else raise exception 'El evento debe ser al menos un mes después de la solicitud: la fecha mínima es el %', to_char(v_min, 'DD/MM/YYYY');
    end if;
  else
    v_exc := null;
  end if;
  if v in ('admin','lider_eventos') and nullif(p->>'solicitante_id','') is not null then v_sol := (p->>'solicitante_id')::uuid; end if;

  v_base := slugify(p->>'nombre') || '-' || extract(year from v_ini)::int;
  v_slug := v_base;
  while exists (select 1 from hitos where slug = v_slug) loop i := i + 1; v_slug := v_base || '-' || i; end loop;

  insert into hitos (nombre, slug, tipo, eje_id, ejes_secundarios, fecha_inicio, fecha_fin, hora_inicio, ciudad, venue,
                     organizador, contacto_nombre, contacto_email, contacto_telefono, capacidad, descripcion, objetivo, tipo_participacion,
                     url, asistentes_estimados, moneda, fecha_por_confirmar, excepcion_plazo_motivo, creado_por, responsable_id, solicitante_id)
  values (p->>'nombre', v_slug, (p->>'tipo')::tipo_hito, v_eje,
          coalesce(array(select jsonb_array_elements_text(p->'ejes_secundarios'))::smallint[], '{}'),
          v_ini, coalesce(nullif(p->>'fecha_fin','')::date, v_ini), nullif(p->>'hora_inicio','')::time,
          nullif(p->>'ciudad',''), nullif(p->>'venue',''), nullif(p->>'organizador',''),
          nullif(p->>'contacto_nombre',''), nullif(p->>'contacto_email',''), nullif(p->>'contacto_telefono',''),
          nullif(p->>'capacidad','')::int, nullif(p->>'descripcion',''), nullif(p->>'objetivo',''), (select array_agg(x) from jsonb_array_elements_text(case jsonb_typeof(p->'tipo_participacion')
                       when 'array' then p->'tipo_participacion'
                       when 'string' then jsonb_build_array(p->>'tipo_participacion')
                       else '[]'::jsonb end) x),
          nullif(p->>'url',''), nullif(p->>'asistentes_estimados','')::int, coalesce(nullif(p->>'moneda',''),'COP'),
          coalesce((p->>'fecha_por_confirmar')::boolean, false), v_exc, auth.uid(), auth.uid(), v_sol)
  returning id into v_id;

  for pc in select jsonb_array_elements_text(p->'paises') loop
    insert into hito_paises (hito_id, pais_codigo, principal) values (v_id, pc, v_primero);
    v_primero := false;
  end loop;

  update presupuestos set costo_estimado = nullif(p->>'costo_estimado','')::numeric where hito_id = v_id;
  if v in ('admin','lider_eventos','lider_impacto','marcom') then
    insert into hito_asignaciones (hito_id, user_id, funcion) values (v_id, auth.uid(), 'responsable') on conflict do nothing;
  end if;
  return v_id;
end $$;

-- ───────────── 2. Eje y ejes secundarios: clasificación interna (solo admin) ─────────────
create or replace function hito_proteger() returns trigger
language plpgsql set search_path = public as $$
begin
  if not interno() and auth.uid() is not null then
    if new.etapa_id <> old.etapa_id or new.semaforo <> old.semaforo
       or new.puntaje_evaluacion is distinct from old.puntaje_evaluacion
       or new.solicitante_id is distinct from old.solicitante_id
       or new.solicitado_en is distinct from old.solicitado_en
       or new.revision_fecha is distinct from old.revision_fecha
       or new.aprobado_en is distinct from old.aprobado_en
       or new.devuelta_motivo is distinct from old.devuelta_motivo
       or new.excepcion_plazo_motivo is distinct from old.excepcion_plazo_motivo
       or (new.estado <> old.estado and (new.estado = 'cerrado' or old.estado = 'cerrado')) then
      raise exception 'La etapa y las marcas del flujo solo cambian con avanzar_etapa()';
    end if;
    if (new.eje_id is distinct from old.eje_id or new.ejes_secundarios is distinct from old.ejes_secundarios) and not es_admin() then
      raise exception 'La clasificación interna (eje y ejes secundarios) solo la cambia un administrador';
    end if;
    if new.fecha_inicio <> old.fecha_inicio and new.etapa_id <= 1 and not es_admin()
       and new.fecha_inicio < fecha_minima_evento() and new.excepcion_plazo_motivo is null then
      raise exception 'El evento debe ser al menos un mes después de la solicitud: la fecha mínima es el %', to_char(fecha_minima_evento(), 'DD/MM/YYYY');
    end if;
  end if;
  return new;
end $$;
