-- Tejido · rediseño del flujo (parte 2)
-- Solicitud → Revisión semanal (miércoles) → Co-creación y ficha → Socialización → Aprobación
--           → Operación y seguimiento → Realización → Informe y ROI

-- ───────────── 0. Datos anteriores: se reinician (decisión del usuario) ─────────────
delete from hitos;   -- cascada: etapas, entregables, notificaciones del hito, etc.

-- ───────────── 1. Columnas nuevas ─────────────
alter table profiles add column if not exists ambito text check (ambito is null or ambito in ('Colombia','Otros países'));
alter table invitaciones add column if not exists ambito text check (ambito is null or ambito in ('Colombia','Otros países'));

alter table hitos
  add column if not exists solicitante_id uuid references profiles(id),
  add column if not exists descripcion text,
  add column if not exists objetivo text,
  add column if not exists tipo_participacion text check (tipo_participacion is null or tipo_participacion in ('asistente','patrocinador','speaker','stand','organizador','otro')),
  add column if not exists contacto_nombre text,
  add column if not exists contacto_email text,
  add column if not exists contacto_telefono text,
  add column if not exists capacidad int check (capacidad is null or capacidad > 0),
  add column if not exists solicitado_en timestamptz,
  add column if not exists revision_fecha date,
  add column if not exists devuelta_motivo text,
  add column if not exists excepcion_plazo_motivo text,
  add column if not exists aprobado_en timestamptz;
create index if not exists hitos_solicitante on hitos (solicitante_id);

alter table presupuestos add column if not exists viaticos numeric;
alter table cierres add column if not exists retorno_valor numeric, add column if not exists retorno_notas text;

create table if not exists festivos (fecha date primary key, nombre text not null);

create table if not exists revisiones (
  hito_id uuid primary key references hitos(id) on delete cascade,
  entendimiento_ok boolean, entendimiento_nota text,
  viabilidad_ok boolean, viabilidad_nota text,
  factibilidad_ok boolean, factibilidad_nota text,
  comentario text,
  revisado_por uuid references profiles(id),
  revisado_en timestamptz
);

create table if not exists fichas (
  hito_id uuid primary key references hitos(id) on delete cascade,
  concepto text,
  objetivo_participacion text,
  rol_dropi text,
  aporte_pr text,
  aporte_marketing text,
  aporte_datos text,
  actualizado_en timestamptz not null default now()
);

create table if not exists socializaciones (
  hito_id uuid primary key references hitos(id) on delete cascade,
  fecha_reunion date,
  acta text,
  ok_financiero boolean not null default false, ok_financiero_por uuid references profiles(id), ok_financiero_en timestamptz,
  ok_solicitante boolean not null default false, ok_solicitante_por uuid references profiles(id), ok_solicitante_en timestamptz,
  ok_pr boolean not null default false, ok_pr_por uuid references profiles(id), ok_pr_en timestamptz
);

create table if not exists asistentes_evento (
  id uuid primary key default gen_random_uuid(),
  hito_id uuid not null references hitos(id) on delete cascade,
  nombre text not null,
  cargo text,
  area text,
  funcion text,
  viaticos numeric not null default 0,
  moneda char(3) not null default 'COP' references monedas(codigo)
);

create table if not exists cronograma_items (
  id uuid primary key default gen_random_uuid(),
  hito_id uuid not null references hitos(id) on delete cascade,
  actividad text not null,
  fecha date not null,
  responsable text,
  completo boolean not null default false,
  creado_en timestamptz not null default now()
);

create table if not exists requerimientos (
  id uuid primary key default gen_random_uuid(),
  hito_id uuid not null references hitos(id) on delete cascade,
  area text not null check (area in ('marketing','datos','pr','eventos','financiero')),
  titulo text not null,
  detalle text,
  estado text not null default 'pendiente' check (estado in ('pendiente','en_curso','entregado')),
  creado_en timestamptz not null default now()
);

-- ───────────── 2. Catálogos: etapas, tipos y plantillas ─────────────
update etapas set movilizador_id = null, plazo_ref = 'inicio', plazo_dias = null;
update etapas set nombre = 'Solicitud',                 rol_dueno = 'comercial',     roles_aprobadores = '{admin,lider_eventos,comercial,posicionamiento}',
  descripcion = 'Solicitud completa y con 1 mes o más de anticipación' where id = 0;
update etapas set nombre = 'Revisión semanal',          rol_dueno = 'lider_eventos', roles_aprobadores = '{admin,lider_eventos}',
  descripcion = 'Entendimiento, viabilidad y factibilidad: cada miércoles, solo el área de Eventos' where id = 1;
update etapas set nombre = 'Co-creación y ficha',       rol_dueno = 'lider_eventos', roles_aprobadores = '{admin,lider_eventos}',
  descripcion = 'Ficha del evento con presupuesto y viáticos (máximo 3 días hábiles tras la revisión)' where id = 2;
update etapas set nombre = 'Socialización',             rol_dueno = 'lider_eventos', roles_aprobadores = '{admin,lider_eventos}',
  descripcion = 'Visto bueno de Financiero, solicitante y PR; personas, viáticos y cronograma (1 día hábil tras la ficha)' where id = 3;
update etapas set nombre = 'Aprobación',                rol_dueno = 'admin',         roles_aprobadores = '{admin}',
  descripcion = 'Aprobado: entra al calendario y se envía el requerimiento a Marketing' where id = 4;
update etapas set nombre = 'Operación y seguimiento',   rol_dueno = 'lider_eventos', roles_aprobadores = '{admin,lider_eventos,lider_impacto}',
  descripcion = 'Cronograma al día, stand y checklist crítico, con el solicitante' where id = 5;
update etapas set nombre = 'Realización',               rol_dueno = 'marcom',        roles_aprobadores = '{admin,lider_eventos,marcom,datos}',
  descripcion = 'Evento ejecutado, datos capturados y material audiovisual publicado' where id = 6;
update etapas set nombre = 'Informe y ROI',             rol_dueno = 'datos',         roles_aprobadores = '{admin}',
  descripcion = 'Informe del evento y su retorno de inversión' where id = 7;

update tipos_hito set etapas_omitidas = '{}';

delete from plantillas_entregables;
-- (En una base nueva las etapas las carga seed.sql después; por eso solo se insertan si la etapa ya existe)
insert into plantillas_entregables (tipo_hito, etapa_id, nombre, campo, obligatorio, critico, orden)
select v.tipo_hito::tipo_hito, v.etapa_id, v.nombre, v.campo, v.obligatorio, v.critico, v.orden
from (values
  ('evento_externo', 6, 'Vocería ejecutada (sí/no)', 'voceria_ejecutada', true, false, 1),
  ('evento_propio',  6, 'Vocería ejecutada (sí/no)', 'voceria_ejecutada', true, false, 1),
  ('evento_externo', 6, 'Fotos y video cargados', 'fotos_video', true, false, 2),
  ('evento_propio',  6, 'Fotos y video cargados', 'fotos_video', true, false, 2),
  ('evento_externo', 6, 'Incidencias (o "ninguna")', 'incidencias', false, false, 3),
  ('evento_propio',  6, 'Incidencias (o "ninguna")', 'incidencias', false, false, 3),
  ('accion_social',  5, 'Fundación aliada confirmada', 'fundacion', true, true, 1),
  ('accion_social',  5, 'Beneficiarios definidos', 'beneficiarios', true, false, 2),
  ('accion_social',  5, 'Equipos a entregar', 'equipos', true, false, 3),
  ('accion_social',  6, 'Acta firmada', 'acta', true, false, 1)
) as v(tipo_hito, etapa_id, nombre, campo, obligatorio, critico, orden)
where exists (select 1 from etapas e where e.id = v.etapa_id);

-- Rol sugerido de la vertical (≥ 8 protagonista, 5–7 presente, ≤ 4 no va). Si se inserta ya confirmada
-- sin elegir rol a mano, toma el sugerido en vez de quedar en "no va".
create or replace function vertical_rol_sugerido() returns trigger
language plpgsql set search_path = public as $$
declare sug rol_vertical := case when new.pertinencia + new.importancia >= 8 then 'protagonista'
                                 when new.pertinencia + new.importancia >= 5 then 'presente' else 'no_va' end;
begin
  if not new.rol_confirmado or (tg_op = 'INSERT' and new.rol = 'no_va') then new.rol := sug; end if;
  return new;
end $$;

-- notificar_usuario ignora destinatarios nulos (hitos creados sin solicitante)
create or replace function notificar_usuario(
  p_user uuid, p_hito uuid, p_tipo text, p_titulo text, p_detalle text, p_clave text
) returns void language sql security definer set search_path = public as $$
  insert into notificaciones (user_id, tipo, hito_id, titulo, detalle, clave_unica)
  select p_user, p_tipo, p_hito, p_titulo, p_detalle, p_clave where p_user is not null
  on conflict (user_id, clave_unica) where clave_unica is not null do nothing
$$;

-- ───────────── 3. Roles y alcance ─────────────
create or replace function es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() in ('admin','lider_eventos','doer_eventos','lider_impacto','marcom','datos','financiero'), false)
$$;

create or replace function es_externo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(mi_rol() in ('comercial','posicionamiento'), false)
$$;

create or replace function es_solicitante(p_hito uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from hitos where id = p_hito and solicitante_id = auth.uid())
$$;

create or replace function hoy_co() returns date
language sql stable set search_path = public as $$ select (now() at time zone 'America/Bogota')::date $$;

create or replace function es_habil(d date) returns boolean
language sql stable set search_path = public as $$
  select extract(isodow from d) < 6 and not exists (select 1 from festivos f where f.fecha = d)
$$;

-- Suma n días hábiles (lunes a viernes, sin festivos cargados) a una fecha
create or replace function sumar_dias_habiles(d date, n int) returns date
language plpgsql stable set search_path = public as $$
declare r date := d; k int := 0;
begin
  while k < n loop
    r := r + 1;
    if es_habil(r) then k := k + 1; end if;
  end loop;
  return r;
end $$;

-- Revisión de los miércoles: lo que llega hasta el martes entra al miércoles de esa semana;
-- desde el miércoles, al miércoles de la semana siguiente.
create or replace function proxima_revision(d date default null) returns date
language plpgsql stable set search_path = public as $$
declare f date := coalesce(d, hoy_co()); dow int := extract(isodow from coalesce(d, hoy_co()))::int;
begin
  return case when dow <= 2 then f + (3 - dow) else f + (10 - dow) end;
end $$;

-- Un evento debe empezar al menos un mes después de la solicitud
create or replace function fecha_minima_evento(d date default null) returns date
language sql stable set search_path = public as $$ select (coalesce(d, hoy_co()) + interval '1 month')::date $$;

create or replace function modulo_de_etapa(p_etapa smallint) returns text
language sql immutable set search_path = public as $$
  select case p_etapa when 0 then 'ficha' when 1 then 'revision' when 2 then 'cocreacion' when 3 then 'socializacion'
    when 4 then 'aprobacion' when 5 then 'evento' when 6 then 'realizacion' when 7 then 'cierre' end
$$;

-- ───────────── 4. Matriz de permisos ─────────────
create or replace function puede(p_hito uuid, p_modulo text, p_accion text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v rol_app := mi_rol();
  rd rol_app[]; wr rol_app[];
  con_alcance boolean := false;
  h hitos;
begin
  if v is null or v = 'consulta' then return false; end if;
  if v = 'admin' then return true; end if;

  -- Solicitantes externos (Comercial / Posicionamiento): solo sus solicitudes
  if v in ('comercial','posicionamiento') then
    select * into h from hitos where id = p_hito;
    if not found or h.solicitante_id is distinct from auth.uid() then return false; end if;
    if p_accion = 'r' then return true; end if;
    return case p_modulo
      when 'ficha' then h.etapa_id = 0 and h.estado = 'activo'
      when 'socializacion' then h.etapa_id = 3 and h.estado = 'activo'
      when 'cronograma' then h.etapa_id in (3, 5) and h.estado = 'activo'
      else false end;
  end if;

  case p_modulo
    when 'ficha' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,lider_impacto,marcom}';
    when 'revision' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos}';
    when 'cocreacion' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,lider_impacto,marcom,datos}';
    when 'evaluacion' then   -- matriz de verticales (parte de la ficha)
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,lider_impacto}';
    when 'presupuesto' then
      rd := '{lider_eventos,lider_impacto,datos,financiero}'; wr := '{lider_eventos,lider_impacto}';
    when 'socializacion' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos}';
    when 'cronograma' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,doer_eventos,lider_impacto}';
    when 'aprobacion' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{}';
    when 'evento' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,marcom}'; wr := '{lider_eventos,doer_eventos,lider_impacto}';
    when 'costos_items' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,datos,financiero}'; wr := '{lider_eventos,doer_eventos,lider_impacto}';
    when 'social' then
      rd := '{lider_eventos,lider_impacto,marcom,datos}'; wr := '{lider_impacto}';
    when 'captura' then
      rd := '{lider_eventos,doer_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,lider_impacto}';
    when 'realizacion' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,marcom,datos}';
    when 'medios' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,marcom}';
    when 'resultados' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{datos}';
    when 'cierre' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{datos}';
    when 'narrativa' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{marcom}';
    when 'datos' then
      rd := '{lider_eventos,lider_impacto,marcom,datos}'; wr := '{datos}';
    when 'requerimientos' then
      rd := '{lider_eventos,lider_impacto,marcom,datos,financiero}'; wr := '{lider_eventos,marcom,datos}';
    else return false;
  end case;

  if p_accion = 'r' then
    if not (v = any(rd)) then return false; end if;
  else
    if not (v = any(wr)) then return false; end if;
  end if;

  -- (P) solo en hitos asignados o de su eje
  if v = 'doer_eventos' then con_alcance := true;
  elsif v = 'lider_impacto' and (
          p_modulo in ('evaluacion','evento','costos_items','presupuesto','captura','resultados','social','cocreacion','cronograma')
          or (p_modulo = 'ficha' and p_accion = 'w')) then con_alcance := true;
  elsif v = 'marcom' and p_modulo = 'ficha' and p_accion = 'w' then con_alcance := true;
  end if;

  if con_alcance then return en_alcance(p_hito); end if;
  return true;
end $$;

-- ───────────── 5. Plazos por etapa ─────────────
create or replace function calcular_vence(p_hito uuid, p_etapa smallint) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare h hitos; hoy date := hoy_co();
begin
  select * into h from hitos where id = p_hito;
  if not found then return null; end if;
  return case p_etapa
    -- cada miércoles
    when 1 then case when h.revision_fecha is null then null else ((h.revision_fecha + 1)::timestamp at time zone 'America/Bogota') end
    -- 3 días hábiles tras la revisión
    when 2 then ((sumar_dias_habiles(hoy, 3) + 1)::timestamp at time zone 'America/Bogota')
    -- 1 día hábil tras la ficha
    when 3 then ((sumar_dias_habiles(hoy, 1) + 1)::timestamp at time zone 'America/Bogota')
    when 4 then ((sumar_dias_habiles(hoy, 2) + 1)::timestamp at time zone 'America/Bogota')
    -- hasta el último día de arranque del evento
    when 5 then ((h.fecha_inicio + 1)::timestamp at time zone 'America/Bogota')
    -- ventana de 48 h tras terminar el evento
    when 6 then ((h.fecha_fin + 3)::timestamp at time zone 'America/Bogota')
    when 7 then ((h.fecha_fin + 35)::timestamp at time zone 'America/Bogota')
    else null end;
end $$;

create or replace function hito_inicializar() returns trigger
language plpgsql security definer set search_path = public as $$
declare t tipos_hito;
begin
  select * into t from tipos_hito where tipo = new.tipo;
  insert into hito_etapas (hito_id, etapa_id, estado, abierta_en)
  select new.id, e.id, case when e.id = 0 then 'abierta'::estado_etapa else 'pendiente'::estado_etapa end,
         case when e.id = 0 then now() end
  from etapas e;
  insert into revisiones (hito_id) values (new.id);
  insert into fichas (hito_id) values (new.id);
  insert into socializaciones (hito_id) values (new.id);
  insert into narrativas (hito_id) values (new.id);
  insert into presupuestos (hito_id) values (new.id);
  insert into cierres (hito_id) values (new.id);
  if t.es_evento then insert into stands (hito_id) values (new.id); end if;
  perform sincronizar_entregables(new.id);
  return new;
end $$;

create or replace function hito_fechas_cambian() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.fecha_inicio <> old.fecha_inicio or new.fecha_fin <> old.fecha_fin then
    update hito_etapas he set vence_en = calcular_vence(new.id, he.etapa_id)
    where he.hito_id = new.id and he.estado = 'abierta' and he.etapa_id in (5, 6, 7);
  end if;
  return new;
end $$;

-- El cliente no puede mover etapa, cerrar, tocar el semáforo ni las marcas del flujo; y la regla de 1 mes se respeta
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
    if new.fecha_inicio <> old.fecha_inicio and new.etapa_id <= 1 and not es_admin()
       and new.fecha_inicio < fecha_minima_evento() and new.excepcion_plazo_motivo is null then
      raise exception 'El evento debe ser al menos un mes después de la solicitud: la fecha mínima es el %', to_char(fecha_minima_evento(), 'DD/MM/YYYY');
    end if;
  end if;
  return new;
end $$;

create or replace function socializacion_proteger() returns trigger
language plpgsql set search_path = public as $$
begin
  if not interno() and auth.uid() is not null then
    if new.ok_financiero <> old.ok_financiero or new.ok_solicitante <> old.ok_solicitante or new.ok_pr <> old.ok_pr then
      raise exception 'Los vistos buenos se dan con dar_visto_bueno()';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists socializacion_proteger on socializaciones;
create trigger socializacion_proteger before update on socializaciones for each row execute function socializacion_proteger();

create or replace function ficha_tocada() returns trigger
language plpgsql set search_path = public as $$ begin new.actualizado_en := now(); return new; end $$;
drop trigger if exists ficha_tocada on fichas;
create trigger ficha_tocada before update on fichas for each row execute function ficha_tocada();

create or replace function revision_firma() returns trigger
language plpgsql set search_path = public as $$
begin
  new.revisado_por := auth.uid(); new.revisado_en := now(); return new;
end $$;
drop trigger if exists revision_firma on revisiones;
create trigger revision_firma before update on revisiones for each row execute function revision_firma();

drop trigger if exists aud_revisiones on revisiones;
create trigger aud_revisiones after update on revisiones for each row execute function audit_row();
drop trigger if exists aud_socializaciones on socializaciones;
create trigger aud_socializaciones after update on socializaciones for each row execute function audit_row();
drop trigger if exists aud_requerimientos on requerimientos;
create trigger aud_requerimientos after insert or update on requerimientos for each row execute function audit_row();
drop trigger if exists aud_asistentes on asistentes_evento;
create trigger aud_asistentes after insert or delete on asistentes_evento for each row execute function audit_row();

-- ───────────── 6. Compuertas ─────────────
create or replace function faltantes_compuerta(p_hito uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  h hitos; t tipos_hito; f text[] := '{}'; r record; rv revisiones; fi fichas; so socializaciones; st stands;
  pres presupuestos; hoy date := hoy_co();
begin
  if auth.uid() is not null and not puede(p_hito, 'ficha', 'r') then return '{}'; end if;
  select * into h from hitos where id = p_hito;
  if not found then return array['El hito no existe']; end if;
  select * into t from tipos_hito where tipo = h.tipo;
  select * into pres from presupuestos where hito_id = p_hito;

  if h.etapa_id = 0 then
    if coalesce(trim(h.nombre),'') = '' then f := f || 'Falta el nombre del evento'::text; end if;
    if not exists (select 1 from hito_paises where hito_id = p_hito and principal) then f := f || 'Falta el país principal'::text; end if;
    if coalesce(trim(h.descripcion),'') = '' then f := f || 'Falta la descripción de lo que se espera del evento'::text; end if;
    if coalesce(trim(h.objetivo),'') = '' then f := f || 'Falta el objetivo o la justificación de participar'::text; end if;
    if h.tipo_participacion is null then f := f || 'Falta el tipo de participación (asistente, patrocinador, speaker, stand…)'::text; end if;
    if t.es_evento then
      if coalesce(trim(h.ciudad),'') = '' then f := f || 'Falta la ciudad'::text; end if;
      if coalesce(trim(h.organizador),'') = '' then f := f || 'Falta el organizador o proveedor del evento'::text; end if;
      if coalesce(trim(h.contacto_nombre),'') = '' then f := f || 'Falta el nombre del contacto del organizador'::text; end if;
      if coalesce(trim(h.contacto_email),'') = '' and coalesce(trim(h.contacto_telefono),'') = '' then
        f := f || 'Falta un correo o teléfono del contacto del organizador'::text;
      end if;
      if h.capacidad is null then f := f || 'Falta la capacidad del evento'::text; end if;
    end if;
    if h.fecha_inicio < fecha_minima_evento(hoy) and h.excepcion_plazo_motivo is null then
      f := f || format('La fecha del evento debe ser al menos un mes después de hoy (mínimo %s)', to_char(fecha_minima_evento(hoy), 'DD/MM/YYYY'));
    end if;

  elsif h.etapa_id = 1 then
    select * into rv from revisiones where hito_id = p_hito;
    if rv.entendimiento_ok is null then f := f || 'Falta evaluar el entendimiento'::text; end if;
    if rv.viabilidad_ok is null then f := f || 'Falta evaluar la viabilidad'::text; end if;
    if rv.factibilidad_ok is null then f := f || 'Falta evaluar la factibilidad'::text; end if;
    if rv.entendimiento_ok is not null and coalesce(trim(rv.entendimiento_nota),'') = '' then f := f || 'Falta la nota de entendimiento'::text; end if;
    if rv.viabilidad_ok is not null and coalesce(trim(rv.viabilidad_nota),'') = '' then f := f || 'Falta la nota de viabilidad'::text; end if;
    if rv.factibilidad_ok is not null and coalesce(trim(rv.factibilidad_nota),'') = '' then f := f || 'Falta la nota de factibilidad'::text; end if;
    if rv.entendimiento_ok is false or rv.viabilidad_ok is false or rv.factibilidad_ok is false then
      f := f || 'Una revisión no se cumple: devuelve la solicitud al solicitante o recházala'::text;
    end if;
    if h.revision_fecha is not null and hoy < h.revision_fecha then
      f := f || format('La revisión está programada para el miércoles %s', to_char(h.revision_fecha, 'DD/MM/YYYY'));
    end if;

  elsif h.etapa_id = 2 then
    select * into fi from fichas where hito_id = p_hito;
    if coalesce(trim(fi.concepto),'') = '' then f := f || 'Falta el concepto del evento'::text; end if;
    if coalesce(trim(fi.objetivo_participacion),'') = '' then f := f || 'Falta el objetivo de participación'::text; end if;
    if pres.presupuesto_total is null then f := f || 'Falta el presupuesto total'::text; end if;
    if pres.viaticos is null then f := f || 'Falta el valor de los viáticos'::text; end if;
    if t.usa_captura then
      if not exists (select 1 from hito_verticales where hito_id = p_hito and rol <> 'no_va') then
        f := f || 'Ninguna vertical está marcada como Protagonista o Presente'::text;
      end if;
      for r in select v.nombre, hv.* from hito_verticales hv join verticales v on v.id = hv.vertical_id
               where hv.hito_id = p_hito and hv.rol <> 'no_va' loop
        if r.audiencia_objetivo is null or r.meta_leads is null then
          f := f || format('%s: falta audiencia objetivo o meta de leads', r.nombre);
        end if;
        if not r.rol_confirmado then
          f := f || format('%s: el líder de eventos debe confirmar el rol', r.nombre);
        end if;
      end loop;
    end if;

  elsif h.etapa_id = 3 then
    select * into so from socializaciones where hito_id = p_hito;
    if so.fecha_reunion is null then f := f || 'Falta la fecha de la reunión de socialización'::text; end if;
    if not exists (select 1 from asistentes_evento where hito_id = p_hito) then f := f || 'Falta la ficha de personas que van al evento'::text; end if;
    if not exists (select 1 from cronograma_items where hito_id = p_hito) then f := f || 'Falta el cronograma de fechas'::text; end if;
    if not so.ok_financiero then f := f || 'Falta el visto bueno de Financiero'::text; end if;
    if not so.ok_solicitante then f := f || 'Falta el visto bueno del solicitante'::text; end if;
    if not so.ok_pr then f := f || 'Falta el visto bueno de PR'::text; end if;

  elsif h.etapa_id = 5 then
    if t.es_evento then
      select * into st from stands where hito_id = p_hito;
      if st.ancho_m is null or st.fondo_m is null then f := f || 'Faltan las medidas del stand (ancho × fondo)'::text; end if;
      if coalesce(trim(st.tipo),'') = '' then f := f || 'Falta el tipo de stand'::text; end if;
      if not exists (select 1 from checklist_items where hito_id = p_hito) then f := f || 'El checklist operativo está vacío'::text; end if;
    end if;
    for r in select concepto from checklist_items where hito_id = p_hito and critico and not completo loop
      f := f || format('Checklist crítico pendiente: %s', r.concepto);
    end loop;
    for r in select actividad, fecha from cronograma_items where hito_id = p_hito and not completo and fecha <= hoy order by fecha loop
      f := f || format('Cronograma pendiente: %s (%s)', r.actividad, to_char(r.fecha, 'DD/MM'));
    end loop;
    if t.usa_captura then
      for r in select v.nombre from hito_verticales hv join verticales v on v.id = hv.vertical_id
               where hv.hito_id = p_hito and hv.rol <> 'no_va'
                 and not exists (select 1 from planes_captura pc
                                 where pc.hito_id = p_hito and pc.vertical_id = hv.vertical_id and pc.aprobado) loop
        f := f || format('Falta el plan de captura aprobado de %s', r.nombre);
      end loop;
    end if;
    if hoy < h.fecha_inicio then f := f || 'El evento aún no comienza'::text; end if;

  elsif h.etapa_id = 6 then
    if hoy < h.fecha_fin then f := f || 'El evento aún no termina'::text; end if;
    if t.es_evento and h.asistentes_reales is null then f := f || 'Falta la asistencia real registrada por el organizador'::text; end if;
    if not exists (select 1 from publicaciones where hito_id = p_hito) then f := f || 'Falta registrar al menos una publicación'::text; end if;
    for r in select titulo from requerimientos where hito_id = p_hito and area = 'marketing' and estado <> 'entregado' loop
      f := f || format('Requerimiento de Marketing pendiente: %s', r.titulo);
    end loop;

  elsif h.etapa_id = 7 then
    if t.es_evento and h.asistentes_reales is null then f := f || 'Falta la asistencia real'::text; end if;
    if pres.costo_real is null then f := f || 'Falta el costo real del evento'::text; end if;
    if (select retorno_valor from cierres where hito_id = p_hito) is null then f := f || 'Falta el valor de retorno para calcular el ROI (puede ser 0)'::text; end if;
    if t.usa_captura then
      for r in select v.nombre from hito_verticales hv join verticales v on v.id = hv.vertical_id
               where hv.hito_id = p_hito and hv.rol <> 'no_va'
                 and not exists (select 1 from resultados_leads rl where rl.hito_id = p_hito and rl.vertical_id = hv.vertical_id) loop
        f := f || format('Faltan los resultados del CRM de %s', r.nombre);
      end loop;
    end if;
    if coalesce((select count(*) from cierres c, unnest(c.aprendizajes) a
                 where c.hito_id = p_hito and length(trim(a)) > 0), 0) < 3 then
      f := f || 'Faltan los 3 aprendizajes'::text;
    end if;
  end if;

  for r in select p.nombre from entregables en join plantillas_entregables p on p.id = en.plantilla_id
           where en.hito_id = p_hito and p.etapa_id = h.etapa_id and p.obligatorio and not en.completo
           order by p.orden loop
    f := f || format('Entregable pendiente: %s', r.nombre);
  end loop;

  return f;
end $$;

create or replace function avanzar_etapa(
  p_hito uuid, p_comentario text default null, p_forzar boolean default false, p_motivo text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v rol_app := mi_rol(); h hitos; e etapas; sig etapas; f text[]; t tipos_hito;
  v_detalle text; v_roles rol_app[]; v_texto text; v_rev date;
begin
  if v is null then raise exception 'Sin sesión activa'; end if;
  select * into h from hitos where id = p_hito for update;
  if not found then raise exception 'El hito no existe'; end if;
  if h.estado <> 'activo' then raise exception 'El hito está % y no puede avanzar', h.estado; end if;
  select * into e from etapas where id = h.etapa_id;
  select * into t from tipos_hito where tipo = h.tipo;

  if p_forzar then
    if v <> 'admin' then raise exception 'Solo un administrador puede forzar el avance'; end if;
    if coalesce(trim(p_motivo),'') = '' then raise exception 'El motivo es obligatorio para forzar el avance'; end if;
  else
    if not (v = any(e.roles_aprobadores)) or not puede(p_hito, modulo_de_etapa(e.id), 'w') then
      raise exception 'Tu rol no aprueba la compuerta de %', e.nombre;
    end if;
    f := faltantes_compuerta(p_hito);
    if array_length(f, 1) > 0 then
      return jsonb_build_object('ok', false, 'faltantes', to_jsonb(f), 'etapa', e.nombre);
    end if;
  end if;

  perform set_config('tejido.interno','on',true);

  update hito_etapas set estado = 'aprobada', aprobada_por = auth.uid(), aprobada_en = now(),
         comentario = p_comentario, forzada = p_forzar, motivo = p_motivo
   where hito_id = p_hito and etapa_id = e.id;

  -- Marcas propias de cada etapa
  if e.id = 0 then
    v_rev := proxima_revision(hoy_co());
    update hitos set solicitado_en = now(), revision_fecha = v_rev, devuelta_motivo = null where id = p_hito;
  elsif e.id = 4 then
    update hitos set aprobado_en = now() where id = p_hito;
    if not exists (select 1 from requerimientos where hito_id = p_hito and area = 'marketing') then
      insert into requerimientos (hito_id, area, titulo, detalle)
      values (p_hito, 'marketing', 'Plan de comunicación y material audiovisual de ' || h.nombre,
              'Evento aprobado del ' || to_char(h.fecha_inicio, 'DD/MM/YYYY') || ' al ' || to_char(h.fecha_fin, 'DD/MM/YYYY') ||
              '. Define piezas, vocería y publicaciones según el objetivo de participación de la ficha.');
    end if;
    perform notificar_roles('{marcom}', p_hito, 'requerimiento_marketing',
      'Nuevo requerimiento de Marketing: ' || h.nombre, 'El evento fue aprobado y entra al calendario. Revisa el requerimiento en la pestaña Realización.',
      format('req-mkt-%s', p_hito));
  end if;

  select * into sig from etapas
   where orden > e.orden and id not in (select etapa_id from hito_etapas where hito_id = p_hito and estado = 'omitida')
   order by orden limit 1;

  if not found then
    update hitos set estado = 'cerrado', semaforo = 'verde' where id = p_hito;
    update cierres set cerrado_en = now() where hito_id = p_hito;
    perform notificar_usuario(h.solicitante_id, p_hito, 'informe_listo', format('Informe y ROI de %s listo', h.nombre),
      'El evento se cerró. Consulta el informe en la solicitud.', format('cierre-%s', p_hito));
    perform set_config('tejido.interno','off',true);
    return jsonb_build_object('ok', true, 'cerrado', true);
  end if;

  update hito_etapas set estado = 'abierta', abierta_en = now(), vence_en = null where hito_id = p_hito and etapa_id = sig.id;
  update hitos set etapa_id = sig.id where id = p_hito;
  update hito_etapas set vence_en = calcular_vence(p_hito, sig.id) where hito_id = p_hito and etapa_id = sig.id;
  perform sincronizar_entregables(p_hito);

  v_texto := case sig.id
    when 1 then 'Revisión programada para el miércoles ' || to_char((select revision_fecha from hitos where id = p_hito), 'DD/MM/YYYY') || ': entendimiento, viabilidad y factibilidad.'
    else coalesce(sig.descripcion, 'Revisa lo que falta en el detalle del hito') end;

  v_roles := array[sig.rol_dueno];
  if sig.id = 5 and t.es_social then v_roles := array['lider_impacto']::rol_app[]; end if;
  perform notificar_roles(v_roles, p_hito, 'etapa_abierta', format('%s: entra a %s', h.nombre, sig.nombre), v_texto, format('etapa-%s-%s', p_hito, sig.id));
  perform notificar_roles('{admin}', p_hito, 'etapa_abierta', format('%s pasó a %s', h.nombre, sig.nombre), null, format('etapa-adm-%s-%s', p_hito, sig.id));
  if sig.id = 3 then
    perform notificar_roles('{financiero}', p_hito, 'socializacion', format('%s: reunión de socialización', h.nombre),
      'Revisa presupuesto y viáticos de la ficha y da tu visto bueno.', format('soc-fin-%s', p_hito));
  end if;
  perform notificar_usuario(h.solicitante_id, p_hito, 'solicitud_avanza', format('Tu solicitud "%s" pasó a %s', h.nombre, sig.nombre), v_texto,
    format('sol-%s-%s', p_hito, sig.id));

  perform set_config('tejido.interno','off',true);
  perform refrescar_semaforos(p_hito);
  return jsonb_build_object('ok', true, 'etapa_id', sig.id, 'etapa', sig.nombre);
end $$;

-- Devuelve la solicitud al solicitante (solo el área de Eventos, en la revisión)
create or replace function devolver_solicitud(p_hito uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare h hitos;
begin
  if mi_rol() not in ('admin','lider_eventos') then raise exception 'Solo el área de Eventos devuelve solicitudes'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'El motivo es obligatorio'; end if;
  select * into h from hitos where id = p_hito for update;
  if not found then raise exception 'El hito no existe'; end if;
  if h.etapa_id <> 1 or h.estado <> 'activo' then raise exception 'Solo se devuelve una solicitud que está en la revisión semanal'; end if;
  perform set_config('tejido.interno','on',true);
  update hito_etapas set estado = 'pendiente', vence_en = null, abierta_en = null where hito_id = p_hito and etapa_id = 1;
  update hito_etapas set estado = 'abierta', abierta_en = now(), aprobada_en = null, aprobada_por = null, forzada = false, motivo = null
   where hito_id = p_hito and etapa_id = 0;
  update hitos set etapa_id = 0, devuelta_motivo = p_motivo, revision_fecha = null where id = p_hito;
  perform notificar_usuario(h.solicitante_id, p_hito, 'solicitud_devuelta', format('Devolvieron tu solicitud "%s"', h.nombre), p_motivo,
    format('dev-%s-%s', p_hito, extract(epoch from now())::bigint));
  perform set_config('tejido.interno','off',true);
end $$;

-- Visto bueno de la reunión de socialización: Financiero, solicitante y PR
create or replace function dar_visto_bueno(p_hito uuid, p_area text, p_ok boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare v rol_app := mi_rol(); h hitos;
begin
  select * into h from hitos where id = p_hito;
  if not found then raise exception 'El hito no existe'; end if;
  if h.etapa_id <> 3 or h.estado <> 'activo' then raise exception 'El visto bueno se da en la etapa de Socialización'; end if;
  if p_area = 'financiero' and v not in ('financiero','admin') then raise exception 'Solo Financiero da este visto bueno'; end if;
  if p_area = 'solicitante' and not (es_solicitante(p_hito) or v = 'admin') then raise exception 'Solo el solicitante da este visto bueno'; end if;
  if p_area = 'pr' and v not in ('lider_eventos','admin') then raise exception 'Solo el área de Eventos (PR) da este visto bueno'; end if;
  if p_area not in ('financiero','solicitante','pr') then raise exception 'Área desconocida'; end if;
  perform set_config('tejido.interno','on',true);
  if p_area = 'financiero' then update socializaciones set ok_financiero = p_ok, ok_financiero_por = auth.uid(), ok_financiero_en = now() where hito_id = p_hito;
  elsif p_area = 'solicitante' then update socializaciones set ok_solicitante = p_ok, ok_solicitante_por = auth.uid(), ok_solicitante_en = now() where hito_id = p_hito;
  else update socializaciones set ok_pr = p_ok, ok_pr_por = auth.uid(), ok_pr_en = now() where hito_id = p_hito; end if;
  perform set_config('tejido.interno','off',true);
end $$;

create or replace function cambiar_estado_hito(p_hito uuid, p_estado estado_hito, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare h hitos;
begin
  if p_estado = 'cerrado' then raise exception 'Un hito solo se cierra desde la compuerta de Informe y ROI'; end if;
  if mi_rol() not in ('admin','lider_eventos','lider_impacto') or not puede(p_hito, 'ficha', 'w') then
    raise exception 'Tu rol no puede cambiar el estado del hito';
  end if;
  if p_estado in ('en_pausa','descartado') and coalesce(trim(p_motivo),'') = '' then
    raise exception 'El motivo es obligatorio';
  end if;
  select * into h from hitos where id = p_hito;
  perform set_config('tejido.interno','on',true);
  update hitos set estado = p_estado, motivo_estado = case when p_estado = 'activo' then null else p_motivo end where id = p_hito;
  if p_estado <> 'activo' then
    perform notificar_usuario(h.solicitante_id, p_hito, 'solicitud_estado',
      format('Tu solicitud "%s" quedó %s', h.nombre, case p_estado when 'descartado' then 'rechazada' else 'en pausa' end), p_motivo,
      format('est-%s-%s', p_hito, extract(epoch from now())::bigint));
  end if;
  perform set_config('tejido.interno','off',true);
  perform refrescar_semaforos(p_hito);
end $$;

drop function if exists admin_actualizar_usuario(uuid, rol_app, boolean, text);
create or replace function admin_actualizar_usuario(p_user uuid, p_rol rol_app, p_activo boolean, p_motivo text, p_ambito text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo un administrador gestiona usuarios'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'El motivo es obligatorio'; end if;
  if p_user = auth.uid() and (p_rol <> 'admin' or not p_activo) then
    raise exception 'No puedes quitarte el acceso de administrador a ti mismo';
  end if;
  perform set_config('tejido.motivo', p_motivo, true);
  update profiles set rol = p_rol, activo = p_activo, ambito = case when p_rol = 'comercial' then p_ambito else null end where id = p_user;
  perform set_config('tejido.motivo', '', true);
end $$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv invitaciones;
begin
  select * into inv from invitaciones where email = lower(new.email);
  if not found then
    raise exception 'Correo no invitado: %', new.email using errcode = 'P0001';
  end if;
  insert into profiles (id, nombre, email, rol, ambito)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'full_name',''), inv.nombre, split_part(new.email,'@',1)),
          lower(new.email), inv.rol, inv.ambito);
  update invitaciones set aceptada_en = now() where email = inv.email;
  return new;
end $$;

-- ───────────── 7. Crear la solicitud ─────────────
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
          nullif(p->>'capacidad','')::int, nullif(p->>'descripcion',''), nullif(p->>'objetivo',''), nullif(p->>'tipo_participacion',''),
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

create or replace function duplicar_hito(p_hito uuid, p_fecha_inicio date, p_fecha_fin date) returns uuid
language plpgsql security definer set search_path = public as $$
declare o hitos; v_id uuid; pres presupuestos;
begin
  if mi_rol() not in ('admin','lider_eventos','marcom','lider_impacto','comercial','posicionamiento') then raise exception 'Tu rol no puede crear solicitudes'; end if;
  if not puede(p_hito, 'ficha', 'r') then raise exception 'El hito no existe'; end if;
  select * into o from hitos where id = p_hito;
  select * into pres from presupuestos where hito_id = p_hito;
  v_id := crear_hito(jsonb_build_object(
    'nombre', o.nombre, 'tipo', o.tipo, 'eje_id', o.eje_id, 'ejes_secundarios', to_jsonb(o.ejes_secundarios),
    'fecha_inicio', p_fecha_inicio, 'fecha_fin', p_fecha_fin, 'ciudad', o.ciudad, 'venue', o.venue,
    'organizador', o.organizador, 'contacto_nombre', o.contacto_nombre, 'contacto_email', o.contacto_email,
    'contacto_telefono', o.contacto_telefono, 'capacidad', o.capacidad, 'descripcion', o.descripcion, 'objetivo', o.objetivo,
    'tipo_participacion', o.tipo_participacion, 'url', o.url, 'asistentes_estimados', o.asistentes_estimados,
    'moneda', o.moneda, 'costo_estimado', case when mi_rol() in ('comercial','posicionamiento') then null else pres.costo_estimado end,
    'paises', (select coalesce(jsonb_agg(pais_codigo order by principal desc), '[]'::jsonb) from hito_paises where hito_id = p_hito)));
  insert into hito_verticales (hito_id, vertical_id, pertinencia, importancia, rol, audiencia_objetivo, meta_leads)
    select v_id, vertical_id, pertinencia, importancia, rol, audiencia_objetivo, meta_leads
    from hito_verticales where hito_id = p_hito and mi_rol() not in ('comercial','posicionamiento');
  return v_id;
end $$;

-- ───────────── 8. Semáforo y alertas ─────────────
create or replace function refrescar_semaforos(p_hito uuid default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; v_nuevo semaforo; n int := 0; f text[]; v_vencida boolean;
begin
  perform set_config('tejido.interno','on',true);
  for r in
    select h.id, h.nombre, h.semaforo, h.etapa_id, h.fecha_inicio, h.fecha_fin, h.estado, e.nombre as etapa, e.rol_dueno,
           e.roles_aprobadores, he.vence_en
    from hitos h
    join etapas e on e.id = h.etapa_id
    join hito_etapas he on he.hito_id = h.id and he.etapa_id = h.etapa_id
    where (p_hito is null or h.id = p_hito) and h.estado in ('activo','cerrado')
  loop
    v_vencida := r.estado = 'activo' and r.vence_en is not null and r.vence_en < now();
    v_nuevo := case
      when not v_vencida then 'verde'
      when (r.fecha_inicio - hoy_co()) between 0 and 6 then 'rojo'
      else 'ambar' end;
    if v_nuevo <> r.semaforo then
      update hitos set semaforo = v_nuevo where id = r.id;
      n := n + 1;
    end if;

    if v_vencida then
      perform notificar_roles(array[r.rol_dueno,'admin']::rol_app[], r.id, 'compuerta_vencida',
        format('%s: la etapa %s está vencida', r.nombre, r.etapa),
        case when r.etapa_id = 6 then 'Venció la ventana de 48 h sin publicación' else 'Superó el plazo de la etapa' end,
        format('venc-%s-%s-%s', r.id, r.etapa_id, v_nuevo));
    elsif r.estado = 'activo' and r.etapa_id >= 1 then
      f := faltantes_compuerta(r.id);
      if coalesce(array_length(f,1),0) = 0 then
        perform notificar_roles(r.roles_aprobadores, r.id, 'compuerta_lista',
          format('%s: la etapa %s está lista para aprobar', r.nombre, r.etapa), null,
          format('lista-%s-%s', r.id, r.etapa_id));
      end if;
    end if;

    if r.estado = 'activo' and r.etapa_id = 6 and r.fecha_fin <= hoy_co() then
      perform notificar_roles('{marcom}', r.id, 'ventana_48h',
        format('Empezó la ventana de 48 h de %s', r.nombre),
        'Publica el material del evento antes de que se cumplan 48 h de su cierre.',
        format('48h-%s', r.id));
    end if;
  end loop;
  perform set_config('tejido.interno','off',true);
  return n;
end $$;

create or replace function alerta_paises(p_hoy date default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  d date := coalesce(p_hoy, hoy_co());
  v_ini date := date_trunc('quarter', coalesce(p_hoy, hoy_co()))::date;
  v_fin date := (date_trunc('quarter', coalesce(p_hoy, hoy_co())) + interval '3 months - 1 day')::date;
  v_trim text := to_char(coalesce(p_hoy, hoy_co()), 'YYYY') || '-Q' || extract(quarter from coalesce(p_hoy, hoy_co()))::int;
  r record; n int := 0;
begin
  if v_fin - d > 30 then return 0; end if;
  for r in
    select p.codigo, p.nombre from paises p
    where p.prioridad in ('alta','media_alta','media')
      and not exists (
        select 1 from hito_paises hp join hitos h on h.id = hp.hito_id
        where hp.pais_codigo = p.codigo and h.estado <> 'descartado'
          and h.fecha_inicio <= v_fin and h.fecha_fin >= v_ini)
  loop
    perform notificar_roles('{admin}', null, 'pais_sin_presencia',
      format('%s no tiene eventos en %s', r.nombre, v_trim),
      'Es un país de prioridad alta o media y el trimestre cierra en menos de 30 días.',
      format('pais-%s-%s', r.codigo, v_trim));
    n := n + 1;
  end loop;
  return n;
end $$;

-- ───────────── 9. RLS ─────────────
create or replace procedure _politicas(tbl text, modulo text, hito_expr text, solo_actualizar boolean default false)
language plpgsql as $$
begin
  execute format('create policy %I on public.%I for select to authenticated using (puede(%s, %L, %L))', tbl || '_sel', tbl, hito_expr, modulo, 'r');
  execute format('create policy %I on public.%I for update to authenticated using (puede(%s, %L, %L)) with check (puede(%s, %L, %L))',
                 tbl || '_upd', tbl, hito_expr, modulo, 'w', hito_expr, modulo, 'w');
  if not solo_actualizar then
    execute format('create policy %I on public.%I for insert to authenticated with check (puede(%s, %L, %L))', tbl || '_ins', tbl, hito_expr, modulo, 'w');
    execute format('create policy %I on public.%I for delete to authenticated using (puede(%s, %L, %L))', tbl || '_del', tbl, hito_expr, modulo, 'w');
  end if;
end $$;

do $$
declare t text;
begin
  foreach t in array array['revisiones','fichas','socializaciones','asistentes_evento','cronograma_items','requerimientos','festivos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

call _politicas('revisiones', 'revision', 'hito_id', true);
call _politicas('fichas', 'cocreacion', 'hito_id', true);
call _politicas('socializaciones', 'socializacion', 'hito_id', true);
call _politicas('asistentes_evento', 'socializacion', 'hito_id');
call _politicas('cronograma_items', 'cronograma', 'hito_id');
call _politicas('requerimientos', 'requerimientos', 'hito_id');
drop procedure _politicas(text, text, text, boolean);

create policy festivos_sel on festivos for select to authenticated using (mi_rol() is not null);
create policy festivos_adm on festivos for all to authenticated using (es_admin()) with check (es_admin());

-- Los solicitantes externos solo ven sus solicitudes; el resto del personal ve todo
drop policy if exists hitos_sel on hitos;
create policy hitos_sel on hitos for select to authenticated
  using (es_staff() or (es_externo() and solicitante_id = auth.uid()));
drop policy if exists hito_paises_sel on hito_paises;
create policy hito_paises_sel on hito_paises for select to authenticated using (puede(hito_id, 'ficha', 'r'));
drop policy if exists hito_asig_sel on hito_asignaciones;
create policy hito_asig_sel on hito_asignaciones for select to authenticated using (puede(hito_id, 'ficha', 'r'));
drop policy if exists hito_vert_sel on hito_verticales;
create policy hito_vert_sel on hito_verticales for select to authenticated using (puede(hito_id, 'ficha', 'r'));
drop policy if exists hito_etapas_sel on hito_etapas;
create policy hito_etapas_sel on hito_etapas for select to authenticated using (puede(hito_id, 'ficha', 'r'));

-- Calendario: personal interno ve todo; Consulta solo lo aprobado; el solicitante externo, lo suyo
create or replace view v_calendario as
select h.id, h.nombre, h.tipo, h.fecha_inicio, h.fecha_fin, h.fecha_por_confirmar,
       (select hp.pais_codigo from hito_paises hp where hp.hito_id = h.id and hp.principal) as pais_codigo,
       array(select hp.pais_codigo::text from hito_paises hp where hp.hito_id = h.id order by hp.principal desc, hp.pais_codigo) as paises,
       h.ciudad, h.venue, e.id as eje_id, e.nombre as eje, e.color as eje_color, h.estado,
       array(select v.nombre from hito_verticales hv join verticales v on v.id = hv.vertical_id
             where hv.hito_id = h.id and hv.rol <> 'no_va' order by v.nombre) as verticales
from hitos h
join ejes e on e.id = h.eje_id
where h.estado <> 'descartado' and (
  es_staff()
  or (es_externo() and h.solicitante_id = auth.uid())
  or (mi_rol() = 'consulta' and h.aprobado_en is not null)
);

-- ───────────── 10. Permisos de ejecución ─────────────
revoke execute on all functions in schema public from public, anon;
revoke execute on function
  tareas_programadas(), refrescar_semaforos(uuid), alerta_paises(date),
  notificar_roles(rol_app[], uuid, text, text, text, text), notificar_usuario(uuid, uuid, text, text, text, text),
  sincronizar_entregables(uuid), calcular_vence(uuid, smallint),
  asignacion_notificar(), audit_row(), evaluacion_total(), handle_new_user(), hito_fechas_cambian(), hito_inicializar(),
  ficha_tocada(), revision_firma()
  from authenticated;
