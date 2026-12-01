-- Pruebas del flujo de solicitud de eventos, permisos (RLS) y compuertas. Cada DO es una transacción; falla si algo no se cumple.

create or replace function _as(e text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', (select id::text from profiles where email = e), true);
  perform set_config('role', 'authenticated', true);
end $$;
create or replace function _falla(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;
create or replace function _faltantes(p uuid) returns text language sql as $$ select array_to_string(faltantes_compuerta(p), ' | ') $$;
create or replace function _sol(p_nombre text, p_ini date, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('nombre', p_nombre, 'tipo', 'evento_externo', 'eje_id', 1, 'paises', jsonb_build_array('CO'),
                            'fecha_inicio', p_ini, 'fecha_fin', p_ini + 1, 'ciudad', 'Bogotá') || p_extra $$;
create table _ctx (k text primary key, v text);
grant all on _ctx to public;
grant execute on function _as(text), _falla(text), _faltantes(uuid), _sol(text, date, jsonb) to public;

-- ───────── 0. Invitaciones, reglas puras de fechas ─────────
do $$
declare n int; ok boolean := false;
begin
  insert into invitaciones (email, rol, nombre, ambito) values
    ('ceo@t.co','admin','CEO',null), ('jaqui@t.co','lider_eventos','Jaqui',null), ('adriana@t.co','doer_eventos','Adriana',null),
    ('sandra@t.co','lider_impacto','Sandra',null), ('harold@t.co','marcom','Harold',null), ('ricky@t.co','datos','Ricky',null),
    ('fin@t.co','financiero','Financiero',null), ('com1@t.co','comercial','Comercial Colombia','Colombia'),
    ('com2@t.co','comercial','Comercial Países','Otros países'), ('pos@t.co','posicionamiento','Posicionamiento',null),
    ('vert@t.co','consulta','Líder de vertical',null);
  insert into auth.users (email) select email from invitaciones;
  select count(*) into n from profiles; assert n = 11, 'deben crearse 11 perfiles, hay ' || n;
  assert (select ambito from profiles where email = 'com1@t.co') = 'Colombia', 'el ámbito del comercial pasa al perfil';
  begin insert into auth.users (email) values ('intruso@x.co'); exception when sqlstate 'P0001' then ok := true; end;
  assert ok, 'un correo no invitado NO debe poder registrarse';
  select count(*) into n from paises; assert n = 22;
  select count(*) into n from hitos; assert n = 0, 'la base arranca sin hitos';
  select count(*) into n from etapas; assert n = 8;
  assert (select nombre from etapas where id = 1) = 'Revisión semanal';
  raise notice 'ok - 11 usuarios (3 roles nuevos), acceso solo por invitación, 8 etapas nuevas';
end $$;

do $$
begin
  -- Revisión de los miércoles (2026-11-30 es lunes)
  assert proxima_revision(date '2026-11-30') = date '2026-12-02', 'lunes → miércoles de esa semana';
  assert proxima_revision(date '2026-12-01') = date '2026-12-02', 'martes → miércoles de esa semana';
  assert proxima_revision(date '2026-12-02') = date '2026-12-09', 'miércoles → miércoles siguiente';
  assert proxima_revision(date '2026-12-03') = date '2026-12-09', 'jueves → miércoles siguiente';
  assert proxima_revision(date '2026-12-05') = date '2026-12-09', 'sábado → miércoles siguiente';
  assert proxima_revision(date '2026-12-06') = date '2026-12-09', 'domingo → miércoles siguiente';
  assert extract(isodow from proxima_revision(date '2027-03-17')) = 3, 'siempre cae miércoles';
  -- Días hábiles: la revisión del miércoles + 3 días hábiles = lunes
  assert sumar_dias_habiles(date '2026-12-02', 3) = date '2026-12-07', 'miércoles + 3 hábiles = lunes';
  assert sumar_dias_habiles(date '2026-12-04', 1) = date '2026-12-07', 'viernes + 1 hábil = lunes';
  insert into festivos values (date '2026-12-07', 'Festivo de prueba');
  assert sumar_dias_habiles(date '2026-12-04', 1) = date '2026-12-08', 'un festivo no cuenta como día hábil';
  delete from festivos;
  assert fecha_minima_evento(date '2026-12-15') = date '2027-01-15', 'mínimo = un mes después';
  assert fecha_minima_evento(date '2026-01-31') = date '2026-02-28', 'fin de mes: 31 ene + 1 mes = 28 feb';
  raise notice 'ok - miércoles, días hábiles, festivos y fecha mínima';
end $$;

-- ───────── 1. Regla de 1 mes ─────────
do $$
declare min date := fecha_minima_evento(); id1 uuid; id2 uuid; e text;
begin
  perform _as('com1@t.co');
  e := _falla(format('select crear_hito(_sol(%L, %L))', 'Muy pronto', min - 1));
  assert e like '%al menos un mes%' and e like '%' || to_char(min, 'DD/MM/YYYY') || '%', 'un día antes del mes se rechaza con la fecha mínima: ' || coalesce(e, 'NULL');
  assert _falla(format('select crear_hito(_sol(%L, %L))', 'En una semana', current_date + 7)) like '%al menos un mes%', 'a una semana se rechaza';
  id1 := crear_hito(_sol('Justo a tiempo', min)); assert id1 is not null, 'exactamente 1 mes sí se acepta';
  reset role;
  perform _as('jaqui@t.co');
  assert _falla(format('select crear_hito(_sol(%L, %L))', 'Eventos tampoco', min - 5)) like '%al menos un mes%', 'ni el área de Eventos se salta la regla';
  assert _falla(format('select crear_hito(_sol(%L, %L, %L))', 'Con motivo', min - 5, '{"excepcion_motivo":"x"}'::jsonb)) like '%al menos un mes%', 'solo el administrador excepciona';
  reset role;
  perform _as('ceo@t.co');
  assert _falla(format('select crear_hito(_sol(%L, %L))', 'Admin sin motivo', min - 5)) like '%al menos un mes%', 'el admin necesita motivo';
  id2 := crear_hito(_sol('Excepción urgente', min - 10, jsonb_build_object('excepcion_motivo', 'Invitación de última hora del CEO')));
  reset role;
  assert (select excepcion_plazo_motivo from hitos where id = id2) = 'Invitación de última hora del CEO', 'la excepción queda registrada';
  -- Sin país o sin fecha tampoco
  perform _as('com1@t.co');
  assert _falla(format('select crear_hito(%L::jsonb)', '{"nombre":"x","tipo":"medios","eje_id":1,"paises":[],"fecha_inicio":"2027-12-01"}')) like '%país%';
  -- Las fechas se pueden mover pero no por debajo del mes (antes de la revisión)
  assert _falla(format('update hitos set fecha_inicio = %L where id = %L', current_date + 3, id1)) like '%al menos un mes%', 'editar la fecha también respeta la regla';
  reset role;
  insert into _ctx values ('pronto', id1::text), ('excepcion', id2::text);
  raise notice 'ok - regla de 1 mes: bloquea a todos, excepción solo del admin con motivo';
end $$;


-- ───────── 2. Cada solicitante ve y toca solo lo suyo ─────────
do $$
declare a uuid; b uuid; c uuid; n int; min date := fecha_minima_evento() + 20;
begin
  perform _as('com1@t.co'); a := crear_hito(_sol('Expo Comercial Colombia', min)); reset role;
  perform _as('com2@t.co'); b := crear_hito(_sol('Expo Comercial Países', min + 1)); reset role;
  perform _as('pos@t.co');  c := crear_hito(_sol('Congreso Posicionamiento', min + 2)); reset role;
  insert into _ctx values ('a', a::text), ('b', b::text), ('c', c::text);

  perform _as('com1@t.co');
  select count(*) into n from hitos; assert n = 2, 'com1 ve solo sus 2 solicitudes, ve ' || n;
  select count(*) into n from hitos where id in (b, c); assert n = 0, 'com1 no ve las de otros';
  select count(*) into n from presupuestos; assert n = 2, 'com1 ve el presupuesto de lo suyo (' || n || ')';
  select count(*) into n from v_calendario; assert n = 2, 'su calendario solo trae lo suyo';
  select count(*) into n from actividad; assert n = 0, 'no ve la auditoría';
  select count(*) into n from profiles; assert n = 1, 'solo ve su propio perfil';
  assert _falla(format('update hitos set etapa_id = 5 where id = %L', a)) like '%avanzar_etapa%', 'no puede mover su solicitud de etapa';
  assert _falla(format('update hitos set solicitante_id = %L where id = %L', (select id from profiles where email = 'com2@t.co'), a)) like '%avanzar_etapa%', 'no puede cambiar el solicitante';
  update hitos set descripcion = 'Descripción editada' where id = a; get diagnostics n = row_count; assert n = 1, 'edita lo suyo';
  update hitos set descripcion = 'Hackeo' where id = b; get diagnostics n = row_count; assert n = 0, 'no edita lo ajeno';
  reset role;

  perform _as('com2@t.co');
  select count(*) into n from hitos where id = a; assert n = 0, 'com2 no ve la solicitud de com1';
  assert faltantes_compuerta(a) = '{}', 'faltantes_compuerta no filtra información ajena';
  reset role;

  perform _as('vert@t.co');
  select count(*) into n from hitos; assert n = 0, 'Consulta no lee hitos';
  select count(*) into n from v_calendario; assert n = 0, 'nada aprobado todavía: Consulta no ve solicitudes';
  reset role;

  perform _as('jaqui@t.co'); select count(*) into n from v_calendario; assert n = 5, 'Eventos ve todas las solicitudes, ve ' || n; reset role;
  perform _as('fin@t.co'); select count(*) into n from hitos; assert n = 5, 'Financiero ve todas'; reset role;
  raise notice 'ok - aislamiento: Comercial/Posicionamiento solo ven lo suyo; Consulta nada sin aprobar; el personal ve todo';
end $$;

-- ───────── 3. Enviar la solicitud: mínimos de información y revisión del miércoles ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; n int; f text; rev date; venc timestamptz;
begin
  perform _as('com1@t.co');
  r := avanzar_etapa(a);
  assert not (r->>'ok')::boolean, 'una solicitud incompleta no se envía';
  f := array_to_string(array(select jsonb_array_elements_text(r->'faltantes')), ' | ');
  assert f like '%objetivo%' and f like '%tipo de participación%' and f like '%organizador%'
     and f like '%contacto%' and f like '%capacidad%', 'pide los mínimos: ' || f;
  update hitos set descripcion = 'Queremos presencia de marca y generar leads de proveedores', objetivo = 'Captar 150 leads calificados',
    tipo_participacion = array['stand'], organizador = 'Feria Org SAS', contacto_nombre = 'Marta Ríos', contacto_email = 'marta@feria.co',
    capacidad = 12000, venue = 'Corferias' where id = a;
  r := avanzar_etapa(a); assert (r->>'ok')::boolean, 'la solicitud completa se envía: ' || r::text;
  reset role;

  select revision_fecha, (select vence_en from hito_etapas where hito_id = a and etapa_id = 1) into rev, venc from hitos where id = a;
  assert (select etapa_id from hitos where id = a) = 1, 'queda en Revisión semanal';
  assert rev = proxima_revision(hoy_co()) and extract(isodow from rev) = 3, 'la revisión se agenda un miércoles: ' || rev;
  assert venc = ((rev + 1)::timestamp at time zone 'America/Bogota'), 'el plazo de la etapa vence al terminar ese miércoles';
  assert (select solicitado_en from hitos where id = a) is not null;
  select count(*) into n from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'jaqui@t.co' and n2.hito_id = a and n2.tipo = 'etapa_abierta';
  assert n = 1, 'Eventos recibe el aviso de la nueva solicitud';
  select count(*) into n from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'com1@t.co' and n2.hito_id = a;
  assert n >= 1, 'el solicitante recibe el aviso de que su solicitud avanzó';

  perform _as('com1@t.co');
  update hitos set descripcion = 'Cambio tardío' where id = a; get diagnostics n = row_count;
  assert n = 0, 'enviada la solicitud, el solicitante ya no edita la ficha';
  assert _falla(format('select avanzar_etapa(%L)', a)) like '%no aprueba%', 'el solicitante no aprueba la revisión';
  reset role;
  raise notice 'ok - mínimos de la solicitud, miércoles agendado (%), plazo y avisos', rev;
end $$;

-- ───────── 4. Revisión semanal: solo Eventos, solo el miércoles ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; f text; e text;
begin
  foreach f in array array['harold@t.co','adriana@t.co','sandra@t.co','ricky@t.co','fin@t.co','com1@t.co','pos@t.co'] loop
    perform _as(f);
    e := _falla(format('select avanzar_etapa(%L)', a));
    assert e is not null, f || ' no puede aprobar la revisión';
    reset role;
  end loop;

  perform _as('jaqui@t.co');
  f := _faltantes(a);
  assert f like '%entendimiento%' and f like '%viabilidad%' and f like '%factibilidad%' and f like '%programada para el miércoles%',
    'la revisión pide las 3 evaluaciones y respeta el miércoles: ' || f;
  update revisiones set entendimiento_ok = true, entendimiento_nota = 'Clara', viabilidad_ok = true, viabilidad_nota = 'Cabe en el trimestre',
    factibilidad_ok = true, factibilidad_nota = 'Hay equipo' where hito_id = a;
  r := avanzar_etapa(a);
  assert not (r->>'ok')::boolean and array_to_string(array(select jsonb_array_elements_text(r->'faltantes')), ' ') like '%miércoles%',
    'antes del miércoles no se aprueba aunque todo esté evaluado';
  reset role;

  perform set_config('request.jwt.claim.sub', '', true);   -- como la base de datos, sin usuario
  update hitos set revision_fecha = hoy_co() where id = a;   -- llegó el miércoles
  perform _as('jaqui@t.co'); r := avanzar_etapa(a, 'Aprobada en la revisión'); assert (r->>'ok')::boolean, 'aprobada el miércoles: ' || r::text; reset role;
  assert (select etapa_id from hitos where id = a) = 2;
  assert (select (vence_en at time zone 'America/Bogota')::date from hito_etapas where hito_id = a and etapa_id = 2) = sumar_dias_habiles(hoy_co(), 3) + 1,
    'co-creación vence a los 3 días hábiles';
  assert (select revisado_por from revisiones where hito_id = a) = (select id from profiles where email = 'jaqui@t.co'), 'la revisión queda firmada';
  raise notice 'ok - revisión: solo Eventos, solo desde el miércoles, plazo de 3 días hábiles para la co-creación';
end $$;

-- ───────── 4b. Devolver y rechazar ─────────
do $$
declare b uuid := (select v::uuid from _ctx where k = 'b'); c uuid := (select v::uuid from _ctx where k = 'c'); r jsonb; n int;
begin
  perform _as('com2@t.co');
  update hitos set descripcion = 'Congreso regional', objetivo = 'Posicionar la marca', tipo_participacion = array['speaker'], organizador = 'Org Brasil',
    contacto_nombre = 'Joao', contacto_telefono = '+55 11 5555', capacidad = 800 where id = b;
  r := avanzar_etapa(b); assert (r->>'ok')::boolean, 'segunda solicitud enviada: ' || r::text; reset role;

  perform _as('jaqui@t.co');
  assert _falla(format('select devolver_solicitud(%L, %L)', b, '')) like '%motivo%', 'devolver exige motivo';
  perform devolver_solicitud(b, 'Falta aclarar quién habla y en qué panel');
  reset role;
  assert (select etapa_id from hitos where id = b) = 0 and (select devuelta_motivo from hitos where id = b) like 'Falta aclarar%', 'vuelve a Solicitud con el motivo';
  select count(*) into n from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'com2@t.co' and n2.tipo = 'solicitud_devuelta';
  assert n = 1, 'el solicitante recibe la devolución';

  perform _as('com2@t.co');
  update hitos set descripcion = 'Congreso regional; hablaremos en el panel de e-commerce' where id = b; get diagnostics n = row_count; assert n = 1, 'devuelta: vuelve a poder editar';
  r := avanzar_etapa(b); assert (r->>'ok')::boolean, 'reenvía'; reset role;
  assert (select etapa_id from hitos where id = b) = 1 and (select devuelta_motivo from hitos where id = b) is null, 'reenviada limpia el motivo';

  perform _as('pos@t.co'); update hitos set descripcion = 'Congreso', objetivo = 'Posicionar', tipo_participacion = array['asistente'], organizador = 'Org',
    contacto_nombre = 'X', contacto_email = 'x@y.co', capacidad = 100 where id = c; r := avanzar_etapa(c); assert (r->>'ok')::boolean; reset role;
  perform _as('jaqui@t.co');
  assert _falla(format('select cambiar_estado_hito(%L, %L, %L)', c, 'descartado', '')) like '%motivo%', 'rechazar exige motivo';
  perform cambiar_estado_hito(c, 'descartado', 'No es prioridad este trimestre');
  reset role;
  assert (select estado from hitos where id = c) = 'descartado';
  select count(*) into n from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'pos@t.co' and n2.tipo = 'solicitud_estado'; assert n = 1, 'avisa el rechazo';
  perform _as('pos@t.co'); select count(*) into n from v_calendario where id = c; assert n = 0, 'lo rechazado sale del calendario'; reset role;
  raise notice 'ok - devolver (con motivo) y reenviar; rechazar con motivo y aviso';
end $$;

-- ───────── 5. Co-creación y ficha del evento ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; f text; roax int := (select id from verticales where slug = 'roax'); n int;
begin
  perform _as('com1@t.co');
  update fichas set concepto = 'x' where hito_id = a; get diagnostics n = row_count; assert n = 0, 'el solicitante no escribe la ficha del evento';
  reset role;
  perform _as('fin@t.co');
  update fichas set concepto = 'x' where hito_id = a; get diagnostics n = row_count; assert n = 0, 'Financiero no escribe la ficha';
  select count(*) into n from presupuestos where hito_id = a; assert n = 1, 'pero sí ve el presupuesto';
  reset role;
  perform _as('com2@t.co'); select count(*) into n from presupuestos; assert n = 1, 'com2 solo ve su presupuesto'; reset role;

  perform _as('jaqui@t.co');
  f := _faltantes(a);
  assert f like '%concepto%' and f like '%presupuesto total%' and f like '%viáticos%' and f like '%vertical%', 'la ficha pide concepto, presupuesto, viáticos y verticales: ' || f;
  update fichas set concepto = 'Stand de 6x4 con demo de ROAX', objetivo_participacion = '150 leads calificados de Proveedores', rol_dropi = 'Expositor' where hito_id = a;
  update presupuestos set presupuesto_total = 18000000, viaticos = 4500000 where hito_id = a;
  insert into hito_verticales (hito_id, vertical_id, pertinencia, importancia, audiencia_objetivo, meta_leads, rol_confirmado) values (a, roax, 5, 4, 2000, 150, true);
  reset role;
  perform _as('harold@t.co');
  update fichas set aporte_marketing = 'Nota de prensa y 3 posts' where hito_id = a; get diagnostics n = row_count; assert n = 1, 'Marketing aporta a la ficha';
  reset role;
  perform _as('ricky@t.co');
  update fichas set aporte_datos = 'Línea base de ferias anteriores' where hito_id = a; get diagnostics n = row_count; assert n = 1, 'Datos aporta a la ficha';
  reset role;
  perform _as('jaqui@t.co'); r := avanzar_etapa(a); assert (r->>'ok')::boolean, 'ficha completa: ' || r::text; reset role;
  assert (select etapa_id from hitos where id = a) = 3;
  assert (select (vence_en at time zone 'America/Bogota')::date from hito_etapas where hito_id = a and etapa_id = 3) = sumar_dias_habiles(hoy_co(), 1) + 1, 'socialización vence al día hábil siguiente';
  assert exists (select 1 from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'fin@t.co' and n2.tipo = 'socializacion'), 'Financiero recibe la convocatoria';
  raise notice 'ok - ficha del evento con presupuesto y viáticos; plazo de 1 día hábil para socializar';
end $$;

-- ───────── 6. Socialización: personas, viáticos, cronograma y vistos buenos ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); b uuid := (select v::uuid from _ctx where k = 'b'); r jsonb; f text;
begin
  perform _as('jaqui@t.co'); f := _faltantes(a);
  assert f like '%reunión%' and f like '%personas que van%' and f like '%cronograma%' and f like '%Financiero%' and f like '%solicitante%' and f like '%PR%', 'pide todo: ' || f;
  update socializaciones set fecha_reunion = hoy_co(), acta = 'Se revisó presupuesto y viáticos' where hito_id = a;
  reset role;

  perform _as('com1@t.co');
  insert into asistentes_evento (hito_id, nombre, cargo, area, funcion, viaticos) values (a, 'Laura Gómez', 'Ejecutiva comercial', 'Comercial', 'Atención del stand', 1500000);
  insert into asistentes_evento (hito_id, nombre, cargo, area, funcion, viaticos) values (a, 'Pedro Díaz', 'Líder PR', 'PR', 'Vocero', 1500000);
  insert into cronograma_items (hito_id, actividad, fecha, responsable) values (a, 'Montaje del stand', (select fecha_inicio - 1 from hitos where id = a), 'Eventos');
  insert into cronograma_items (hito_id, actividad, fecha, responsable) values (a, 'Envío de material gráfico', current_date + 2, 'Marketing');
  assert _falla(format('insert into asistentes_evento (hito_id, nombre) values (%L, %L)', b, 'Intruso')) is not null, 'no puede cargar personas en la solicitud de otro';
  assert _falla(format('select dar_visto_bueno(%L, %L)', a, 'financiero')) like '%Financiero%', 'no puede dar el visto bueno de Financiero';
  perform dar_visto_bueno(a, 'solicitante');
  reset role;
  perform _as('com2@t.co'); assert _falla(format('select dar_visto_bueno(%L, %L)', a, 'solicitante')) is not null, 'otro solicitante no da el visto bueno'; reset role;
  perform _as('adriana@t.co'); assert _falla(format('insert into asistentes_evento (hito_id, nombre) values (%L, %L)', a, 'Doer')) is not null, 'el doer no arma la ficha de personas'; reset role;

  perform _as('fin@t.co');
  assert _falla(format('select dar_visto_bueno(%L, %L)', a, 'solicitante')) like '%solicitante%', 'Financiero no da el visto bueno del solicitante';
  perform dar_visto_bueno(a, 'financiero');
  reset role;
  perform _as('jaqui@t.co');
  assert _falla(format('update socializaciones set ok_pr = true where hito_id = %L', a)) like '%dar_visto_bueno%', 'ni Eventos marca los vistos buenos a mano';
  r := avanzar_etapa(a); assert not (r->>'ok')::boolean and array_to_string(array(select jsonb_array_elements_text(r->'faltantes')), ' ') like '%PR%', 'falta el visto bueno de PR';
  perform dar_visto_bueno(a, 'pr');
  r := avanzar_etapa(a); assert (r->>'ok')::boolean, 'con los 3 vistos buenos pasa a aprobación: ' || r::text;
  reset role;
  assert (select etapa_id from hitos where id = a) = 4;
  assert (select count(*) from asistentes_evento where hito_id = a) = 2 and (select sum(viaticos) from asistentes_evento where hito_id = a) = 3000000;
  raise notice 'ok - socialización: ficha de personas, cronograma y los 3 vistos buenos por su dueño';
end $$;

-- ───────── 7. Aprobación: entra al calendario y le llega el requerimiento a Marketing ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; n int;
begin
  perform _as('vert@t.co'); select count(*) into n from v_calendario where id = a; assert n = 0, 'antes de aprobar no está en el calendario'; reset role;
  perform _as('jaqui@t.co'); assert _falla(format('select avanzar_etapa(%L)', a)) like '%no aprueba%', 'la aprobación no la da el área de Eventos sola'; reset role;
  perform _as('ceo@t.co'); r := avanzar_etapa(a, 'Aprobado'); assert (r->>'ok')::boolean, 'el administrador aprueba'; reset role;
  assert (select aprobado_en from hitos where id = a) is not null and (select etapa_id from hitos where id = a) = 5;
  perform _as('vert@t.co'); select count(*) into n from v_calendario where id = a; assert n = 1, 'aprobado: Consulta lo ve en el calendario';
  select count(*) into n from presupuestos; assert n = 0, 'pero sin costos'; reset role;
  assert (select count(*) from requerimientos where hito_id = a and area = 'marketing' and estado = 'pendiente') = 1, 'nace el requerimiento de Marketing';
  assert exists (select 1 from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'harold@t.co' and n2.tipo = 'requerimiento_marketing'), 'Marketing recibe el aviso';
  perform _as('com2@t.co'); select count(*) into n from v_calendario where id = a; assert n = 0, 'otro solicitante no lo ve'; reset role;
  raise notice 'ok - aprobación: calendario para Consulta y requerimiento a Marketing';
end $$;

-- ───────── 8. Operación y seguimiento ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; f text; n int; roax int := (select id from verticales where slug = 'roax'); plan uuid;
begin
  perform _as('jaqui@t.co');
  f := _faltantes(a);
  assert f like '%medidas del stand%' and f like '%checklist%' and f like '%plan de captura aprobado de ROAX%' and f like '%aún no comienza%', 'operación pide: ' || f;
  update stands set ancho_m = 6, fondo_m = 4.5, tipo = 'Isla' where hito_id = a;
  assert (select m2 from stands where hito_id = a) = 27, 'm² = 6 × 4,5';
  insert into checklist_items (hito_id, concepto, critico) values (a, 'Confirmar montaje', true);
  insert into planes_captura (hito_id, vertical_id, metodo, destino_crm, meta) values (a, roax, 'QR + tablet', 'Formulario Eventos ROAX', 150) returning id into plan;
  reset role;
  perform _as('ceo@t.co'); update planes_captura set aprobado = true where id = plan; reset role;
  perform _as('com1@t.co');
  update cronograma_items set completo = true where hito_id = a and actividad = 'Montaje del stand'; get diagnostics n = row_count;
  assert n = 1, 'el solicitante marca avances del cronograma en la operación';
  reset role;
  -- el evento ya empezó y terminó
  update hitos set fecha_inicio = hoy_co() - 3, fecha_fin = hoy_co() - 2 where id = a;
  update cronograma_items set fecha = hoy_co() - 1 where hito_id = a and actividad = 'Envío de material gráfico';
  perform _as('jaqui@t.co');
  f := _faltantes(a);
  assert f like '%Checklist crítico pendiente: Confirmar montaje%' and f like '%Cronograma pendiente: Envío de material gráfico%', 'sigue bloqueado por el checklist y el cronograma vencido: ' || f;
  update checklist_items set completo = true where hito_id = a; update cronograma_items set completo = true where hito_id = a;
  r := avanzar_etapa(a); assert (r->>'ok')::boolean, 'operación completa: ' || r::text; reset role;
  assert (select etapa_id from hitos where id = a) = 6;
  perform _as('com1@t.co');
  update cronograma_items set completo = false where hito_id = a; get diagnostics n = row_count; assert n = 0, 'en la realización el solicitante ya no edita el cronograma';
  reset role;
  raise notice 'ok - operación: stand, checklist crítico, plan de captura y cronograma con el solicitante';
end $$;

-- ───────── 9. Realización: datos, material audiovisual y requerimiento de Marketing ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; f text; n int;
begin
  perform _as('harold@t.co');
  f := _faltantes(a);
  assert f like '%asistencia real%' and f like '%publicación%' and f like '%Requerimiento de Marketing pendiente%' and f like '%Vocería ejecutada%' and f like '%Fotos y video%', 'realización pide: ' || f;
  insert into publicaciones (hito_id, medio, tipo, url, fecha) values (a, 'LinkedIn Dropi', 'propio', 'https://linkedin.com/x', now());
  update requerimientos set estado = 'entregado' where hito_id = a and area = 'marketing'; get diagnostics n = row_count; assert n = 1, 'Marketing entrega su requerimiento';
  update entregables set completo = true where hito_id = a; get diagnostics n = row_count; assert n >= 2, 'Marketing completa los entregables de la etapa (' || n || ')';
  reset role;
  perform _as('jaqui@t.co'); update hitos set asistentes_reales = 11000 where id = a; reset role;
  perform _as('harold@t.co');
  r := avanzar_etapa(a); assert (r->>'ok')::boolean, 'Marketing aprueba la realización: ' || r::text; reset role;
  assert (select etapa_id from hitos where id = a) = 7;
  raise notice 'ok - realización: publicación, requerimiento de Marketing entregado y asistencia real';
end $$;

-- ───────── 10. Informe y ROI ─────────
do $$
declare a uuid := (select v::uuid from _ctx where k = 'a'); r jsonb; f text; n int; roax int := (select id from verticales where slug = 'roax');
begin
  perform _as('ricky@t.co');
  f := _faltantes(a);
  assert f like '%costo real%' and f like '%retorno%' and f like '%resultados del CRM de ROAX%' and f like '%3 aprendizajes%', 'el informe pide: ' || f;
  insert into resultados_leads (hito_id, vertical_id, capturados, calif_a, calif_b, calif_c, registros, activados_30d) values (a, roax, 400, 120, 60, 100, 90, 30);
  update cierres set retorno_valor = 54000000, retorno_notas = 'Tres contratos de proveedores', aprendizajes = array['Llegar antes','Más material','Medir QR'] where hito_id = a;
  reset role;
  perform _as('fin@t.co'); perform registrar_costo_real(a, 17000000); reset role;
  perform _as('com1@t.co'); assert _falla(format('select registrar_costo_real(%L, 1)', a)) like '%no registra%', 'el solicitante no registra el costo real'; reset role;
  perform _as('harold@t.co'); assert _falla(format('select registrar_costo_real(%L, 1)', a)) like '%no registra%', 'Marketing tampoco'; reset role;
  assert (select presupuesto_total from presupuestos where hito_id = a) = 18000000, 'el presupuesto no se toca';
  perform _as('ceo@t.co'); r := avanzar_etapa(a); assert (r->>'ok')::boolean and (r->>'cerrado')::boolean, 'el administrador cierra el informe: ' || r::text; reset role;
  assert (select estado from hitos where id = a) = 'cerrado';
  assert round(((select retorno_valor from cierres where hito_id = a) - (select costo_real from presupuestos where hito_id = a)) / (select costo_real from presupuestos where hito_id = a) * 100) = 218, 'ROI = 218%';
  assert exists (select 1 from notificaciones n2 join profiles p on p.id = n2.user_id where p.email = 'com1@t.co' and n2.tipo = 'informe_listo'), 'el solicitante recibe el informe';
  perform _as('com1@t.co');
  select count(*) into n from resultados_leads where hito_id = a; assert n = 1, 'el solicitante ve los resultados de su evento';
  select count(*) into n from cierres where hito_id = a and retorno_valor is not null; assert n = 1, 'y su ROI';
  update cierres set retorno_valor = 0 where hito_id = a; get diagnostics n = row_count; assert n = 0, 'pero no puede modificarlos';
  reset role;
  raise notice 'ok - informe y ROI (218%%) y cierre del evento';
end $$;

-- ───────── 11. Forzar, semáforo, duplicar y auditoría ─────────
do $$
declare b uuid := (select v::uuid from _ctx where k = 'b'); s text; n int; d uuid; r jsonb;
begin
  update hito_etapas set vence_en = now() - interval '1 day' where hito_id = b and etapa_id = 1;
  perform refrescar_semaforos(b);
  select semaforo::text into s from hitos where id = b; assert s = 'ambar', 'plazo vencido → ámbar, es ' || s;
  perform set_config('request.jwt.claim.sub', '', true);
  update hitos set fecha_inicio = hoy_co() + 3, fecha_fin = hoy_co() + 4 where id = b;
  perform refrescar_semaforos(b);
  select semaforo::text into s from hitos where id = b; assert s = 'rojo', 'vencido y evento en menos de 7 días → rojo, es ' || s;

  perform _as('jaqui@t.co'); assert _falla(format('select avanzar_etapa(%L, null, true, %L)', b, 'prisa')) like '%administrador%', 'solo el admin fuerza'; reset role;
  perform _as('ceo@t.co');
  assert _falla(format('select avanzar_etapa(%L, null, true, null)', b)) like '%motivo%', 'forzar exige motivo';
  r := avanzar_etapa(b, null, true, 'Evento prioritario pedido por el CEO'); assert (r->>'ok')::boolean; reset role;
  assert (select count(*) from actividad where hito_id = b and accion = 'etapa.forzada' and motivo like 'Evento prioritario%') = 1, 'el forzado queda en el log';

  perform _as('com1@t.co');
  assert _falla(format('select duplicar_hito((select v::uuid from _ctx where k = %L), %L, %L)', 'a', current_date + 5, current_date + 6)) like '%al menos un mes%', 'duplicar respeta el mes';
  d := duplicar_hito((select v::uuid from _ctx where k = 'a'), fecha_minima_evento() + 30, fecha_minima_evento() + 31);
  select count(*) into n from hito_verticales where hito_id = d; assert n = 0, 'el solicitante no hereda la matriz interna de verticales';
  reset role;
  assert (select etapa_id from hitos where id = d) = 0 and (select solicitante_id from hitos where id = d) = (select id from profiles where email = 'com1@t.co');
  perform _as('vert@t.co'); assert _falla(format('select duplicar_hito(%L, %L, %L)', d, current_date + 90, current_date + 91)) is not null, 'Consulta no duplica'; reset role;

  assert _falla('update actividad set accion = ''x''') like '%solo inserción%', 'el log no se edita';
  perform _as('ceo@t.co');
  perform admin_actualizar_usuario((select id from profiles where email = 'com2@t.co'), 'comercial', true, 'Ahora cubre Colombia', 'Colombia');
  perform admin_actualizar_usuario((select id from profiles where email = 'pos@t.co'), 'posicionamiento', true, 'Sin cambios', 'Colombia');
  reset role;
  assert (select ambito from profiles where email = 'com2@t.co') = 'Colombia' and (select ambito from profiles where email = 'pos@t.co') is null, 'el ámbito solo aplica al rol comercial';
  perform _as('harold@t.co'); select count(*) into n from actividad; reset role; assert n = 0, 'Marketing no lee el log';
  raise notice 'ok - semáforo ámbar/rojo, forzar con motivo, duplicar respetando la regla, auditoría y ámbito del comercial';
end $$;

-- ───────── 12. Tipo de participación múltiple y clasificación interna ─────────
do $$
declare d uuid; a uuid := (select v::uuid from _ctx where k = 'a'); r text;
begin
  perform _as('com1@t.co');
  d := crear_hito(_sol('Evento multi', fecha_minima_evento() + 40, '{"tipo_participacion":["stand","speaker","patrocinador"]}'));
  reset role;
  assert (select tipo_participacion from hitos where id = d) = array['stand','speaker','patrocinador'], 'guarda varias formas de participar';
  assert (select tipo_participacion from hitos where id = (select v::uuid from _ctx where k = 'a')) is not null, 'los eventos anteriores conservan su participación';
  assert _falla(format('update hitos set tipo_participacion = array[''inventada''] where id = %L', d)) like '%hitos_tipo_participacion_check%', 'solo valores válidos';
  assert _falla(format('update hitos set tipo_participacion = ''{}'' where id = %L', d)) like '%hitos_tipo_participacion_check%', 'un arreglo vacío no se admite (va null)';
  perform _as('com1@t.co');
  assert _falla(format('update hitos set eje_id = 2 where id = %L', d)) like '%administrador%', 'el solicitante no clasifica el eje';
  assert _falla(format('update hitos set ejes_secundarios = ''{2}'' where id = %L', d)) like '%administrador%', 'ni los ejes secundarios';
  reset role;
  perform _as('jaqui@t.co');
  assert _falla(format('update hitos set eje_id = 2 where id = %L', d)) like '%administrador%', 'Eventos tampoco: solo el admin';
  reset role;
  perform _as('ceo@t.co');
  update hitos set eje_id = 2, ejes_secundarios = '{1,3}' where id = d; reset role;
  assert (select eje_id from hitos where id = d) = 2 and (select ejes_secundarios from hitos where id = d) = '{1,3}', 'el admin clasifica';
  d := (select v::uuid from _ctx where k = 'a');
  raise notice 'ok - participación múltiple (con validación) y clasificación interna solo del administrador';
end $$;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
