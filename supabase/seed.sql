-- Tejido · datos semilla (PRD §11). Se puede ejecutar varias veces.

-- ───── Ejes y movilizadores ─────
insert into ejes (id, slug, nombre, color, kpi) values
  (1, 'ecommerce',        'E-commerce',         '#FF9D38', 'Activaciones desde eventos'),
  (2, 'tecnologia',       'Tecnología',         '#38BDF8', 'Presencia en rankings y relación con founders / VCs'),
  (3, 'gremios_gobierno', 'Gremios y gobierno', '#A78BFA', 'Afiliaciones y mesas activas'),
  (4, 'social',           'Social',             '#34D399', 'Alianzas RSE activas')
on conflict (id) do update set nombre = excluded.nombre, color = excluded.color, kpi = excluded.kpi;

insert into movilizadores (id, nombre, orden, icono) values
  (1, 'Datos', 1, 'database'), (2, 'Narrativa', 2, 'message-circle'),
  (3, 'Eventos', 3, 'users'),  (4, 'Medios', 4, 'send')
on conflict (id) do nothing;

-- ───── Etapas del flujo de solicitud de eventos ─────
insert into etapas (id, nombre, orden, movilizador_id, rol_dueno, roles_aprobadores, plazo_ref, plazo_dias, descripcion) values
  (0, 'Solicitud',               0, null, 'comercial',     '{admin,lider_eventos,comercial,posicionamiento}', 'inicio', null, 'Solicitud completa y con 1 mes o más de anticipación'),
  (1, 'Revisión semanal',        1, null, 'lider_eventos', '{admin,lider_eventos}',                           'inicio', null, 'Entendimiento, viabilidad y factibilidad: cada miércoles, solo el área de Eventos'),
  (2, 'Co-creación y ficha',     2, null, 'lider_eventos', '{admin,lider_eventos}',                           'inicio', null, 'Ficha del evento con presupuesto y viáticos (máximo 3 días hábiles tras la revisión)'),
  (3, 'Socialización',           3, null, 'lider_eventos', '{admin,lider_eventos}',                           'inicio', null, 'Visto bueno de Financiero, solicitante y PR; personas, viáticos y cronograma (1 día hábil tras la ficha)'),
  (4, 'Aprobación',              4, null, 'admin',         '{admin}',                                         'inicio', null, 'Aprobado: entra al calendario y se envía el requerimiento a Marketing'),
  (5, 'Operación y seguimiento', 5, null, 'lider_eventos', '{admin,lider_eventos,lider_impacto}',             'inicio', null, 'Cronograma al día, stand y checklist crítico, con el solicitante'),
  (6, 'Realización',             6, null, 'marcom',        '{admin,lider_eventos,marcom,datos}',              'inicio', null, 'Evento ejecutado, datos capturados y material audiovisual publicado'),
  (7, 'Informe y ROI',           7, null, 'datos',         '{admin}',                                         'inicio', null, 'Informe del evento y su retorno de inversión')
on conflict (id) do update set nombre = excluded.nombre, rol_dueno = excluded.rol_dueno, roles_aprobadores = excluded.roles_aprobadores,
  descripcion = excluded.descripcion, movilizador_id = null, plazo_dias = null;

-- ───── Tipos de hito (todos recorren las 8 etapas) ─────
insert into tipos_hito (tipo, nombre, etapas_omitidas, es_evento, usa_captura, es_social) values
  ('evento_externo',  'Evento externo',          '{}', true,  true,  false),
  ('evento_propio',   'Evento propio',           '{}', true,  true,  false),
  ('medios',          'Aparición en medios',     '{}', false, false, false),
  ('ranking_premio',  'Ranking o premio',        '{}', false, false, false),
  ('gremio_gobierno', 'Gremio o mesa de gobierno','{}',false, false, false),
  ('accion_social',   'Acción social',           '{}', false, false, true),
  ('campana',         'Campaña',                 '{}', false, false, false)
on conflict (tipo) do update set etapas_omitidas = excluded.etapas_omitidas, es_evento = excluded.es_evento,
  usa_captura = excluded.usa_captura, es_social = excluded.es_social;

-- ───── Monedas (tasas REFERENCIALES: actualízalas en Administración) ─────
insert into monedas (codigo, cop_por_unidad, usd_por_unidad) values
  ('COP', 1, 0.00025), ('USD', 4000, 1), ('EUR', 4400, 1.1), ('MXN', 220, 0.055), ('VES', 100, 0.025),
  ('CLP', 4.2, 0.00105), ('PEN', 1070, 0.267), ('GTQ', 515, 0.129), ('ARS', 4, 0.001), ('PYG', 0.52, 0.00013),
  ('CRC', 7.8, 0.00195), ('RON', 880, 0.22), ('PLN', 960, 0.24), ('HUF', 10.8, 0.0027), ('CZK', 170, 0.0425)
on conflict (codigo) do nothing;

-- ───── 22 países ─────
insert into paises (codigo, nombre, region, marca, estado, prioridad, moneda, zona_horaria) values
  ('CO','Colombia','LATAM','Dropi','Mercado madre, sede en Cali','alta','COP','America/Bogota'),
  ('MX','México','LATAM','Dropi','Segundo catálogo más grande','alta','MXN','America/Mexico_City'),
  ('VE','Venezuela','LATAM','Dropi','Lanzamiento reciente','media_alta','VES','America/Caracas'),
  ('CL','Chile','LATAM','Dropi','Consolidado o en expansión','media','CLP','America/Santiago'),
  ('EC','Ecuador','LATAM','Dropi','Consolidado o en expansión','media','USD','America/Guayaquil'),
  ('PE','Perú','LATAM','Dropi','Consolidado o en expansión','media','PEN','America/Lima'),
  ('PA','Panamá','LATAM','Dropi','Consolidado o en expansión','media','USD','America/Panama'),
  ('GT','Guatemala','LATAM','Dropi','Consolidado o en expansión','media','GTQ','America/Guatemala'),
  ('AR','Argentina','LATAM','Dropi','Expansión (con Droplatam)','media_baja','ARS','America/Argentina/Buenos_Aires'),
  ('PY','Paraguay','LATAM','Dropi','Expansión','media_baja','PYG','America/Asuncion'),
  ('CR','Costa Rica','LATAM','Dropi','Expansión','media_baja','CRC','America/Costa_Rica'),
  ('ES','España','Europa','Dropi Pro','Mercado más maduro de Europa','media','EUR','Europe/Madrid'),
  ('PT','Portugal','Europa','Dropi Pro','Mercado más maduro de Europa','media','EUR','Europe/Lisbon'),
  ('RO','Rumanía','Europa','Dropi Pro','Operación','baja','RON','Europe/Bucharest'),
  ('PL','Polonia','Europa','Dropi Pro','Operación','baja','PLN','Europe/Warsaw'),
  ('HU','Hungría','Europa','Dropi Pro','Operación','baja','HUF','Europe/Budapest'),
  ('SI','Eslovenia','Europa','Dropi Pro','Operación','baja','EUR','Europe/Ljubljana'),
  ('SK','Eslovaquia','Europa','Dropi Pro','Operación','baja','EUR','Europe/Bratislava'),
  ('HR','Croacia','Europa','Dropi Pro','Operación','baja','EUR','Europe/Zagreb'),
  ('GR','Grecia','Europa','Dropi Pro','Operación','baja','EUR','Europe/Athens'),
  ('BG','Bulgaria','Europa','Dropi Pro','Operación','baja','EUR','Europe/Sofia'),
  ('CZ','República Checa','Europa','Dropi Pro','Operación','baja','CZK','Europe/Prague')
on conflict (codigo) do nothing;

-- ───── Verticales (catálogo editable) y reglas A/B/C de referencia para el CRM ─────
insert into verticales (nombre, slug, codigo, reglas_calificacion) values
  ('Dropshippers', 'dropshippers', 'DROP', '{"A":"Ya vende en línea","B":"Quiere empezar en menos de 30 días","C":"Curiosidad"}'),
  ('Proveedores', 'proveedores', 'PROV', '{"A":"Fabricante o importador con inventario propio","B":"Distribuidor","C":"Sin producto"}'),
  ('Marcas propias', 'marcas-propias', 'MARC', '{}'),
  ('Logística y Fulfillment', 'logistica-fulfillment', 'LOGI', '{}'),
  ('Dropi Academy', 'dropi-academy', 'ACAD', '{}'),
  ('ROAX', 'roax', 'ROAX', '{"A":"Tienda activa con pauta o volumen de pedidos","B":"Tienda nueva","C":"Sin tienda"}'),
  ('Chatea Pro', 'chatea-pro', 'CHAT', '{"A":"Tienda activa con pauta o volumen de pedidos","B":"Tienda nueva","C":"Sin tienda"}'),
  ('DropiPay', 'dropipay', 'DPAY', '{}'),
  ('ConfioPagos', 'confiopagos', 'CONF', '{}'),
  ('Vibe', 'vibe', 'VIBE', '{}'),
  ('Dropi Pro', 'dropi-pro', 'DPRO', '{}')
on conflict (slug) do nothing;

-- ───── Configuración ─────
insert into configuracion (clave, valor) values
  ('semaforo_umbrales', '{"verde": 90, "ambar": 60}'),
  ('dias_alerta_roja', '7'),
  ('ventana_amplificacion_horas', '48')
on conflict (clave) do nothing;

-- ───── Plantillas de entregables por tipo de hito y etapa ─────
insert into plantillas_entregables (tipo_hito, etapa_id, nombre, campo, obligatorio, critico, orden) values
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
on conflict (tipo_hito, etapa_id, campo) do nothing;

-- No hay hitos de ejemplo: el equipo carga las solicitudes reales desde la app.
