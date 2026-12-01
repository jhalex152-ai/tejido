import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { getCatalogos } from '@/lib/data'
import { NOMBRE_ETAPA, ROL_LABEL, TIPO_LABEL, TIPO_PARTICIPACION } from '@/lib/constants'
import { fechaCorta, rangoFechas, fechaPlazo } from '@/lib/fechas'
import { fechaLarga } from '@/lib/flujo'
import { fmtMoneda } from '@/lib/kpis'
import { esExterno, puedeLeer } from '@/lib/permisos'
import { Documento } from './motor'
import { DOCUMENTOS, type TipoDocumento } from './tipos'
import type { Hito, Usuario } from '@/lib/types'

const ROL_VERTICAL: Record<string, string> = { protagonista: 'Protagonista', presente: 'Presente', no_va: 'No va' }
const ESTADO_REQ: Record<string, string> = { pendiente: 'Pendiente', en_curso: 'En curso', entregado: 'Entregado' }
const AREA: Record<string, string> = { marketing: 'Marketing', datos: 'Datos', pr: 'PR', eventos: 'Eventos', financiero: 'Financiero' }
const ESTADO_HITO: Record<string, string> = { activo: 'Activa', en_pausa: 'En pausa', descartado: 'Rechazada', cerrado: 'Cerrada' }

const num = (n: number | null | undefined) => (n == null ? null : new Intl.NumberFormat('es-CO').format(n))
const hoyTexto = () => new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date())

/** Arma el PDF de una fase con la información que el usuario puede leer (la base de datos filtra por permisos) */
export async function construirDocumento(tipo: TipoDocumento, hito: Hito, u: Usuario): Promise<Uint8Array> {
  const sb = await createClient()
  const cat = await getCatalogos()
  const externo = esExterno(u.rol)
  const verPres = puedeLeer(u.rol, 'presupuesto')

  const [{ data: sol }, { data: rv }, { data: fi }, { data: pr }, { data: hv }, { data: so }, { data: personas }, { data: crono }, { data: reqs }] = await Promise.all([
    hito.solicitante_id ? sb.from('profiles').select('nombre,rol,ambito').eq('id', hito.solicitante_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('revisiones').select('*').eq('hito_id', hito.id).maybeSingle(),
    sb.from('fichas').select('*').eq('hito_id', hito.id).maybeSingle(),
    verPres ? sb.from('presupuestos').select('costo_estimado,presupuesto_total,viaticos').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from('hito_verticales').select('*').eq('hito_id', hito.id),
    tipo === 'aprobacion' ? sb.from('socializaciones').select('*').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
    tipo === 'aprobacion' ? sb.from('asistentes_evento').select('*').eq('hito_id', hito.id).order('nombre') : Promise.resolve({ data: [] }),
    tipo === 'aprobacion' ? sb.from('cronograma_items').select('*').eq('hito_id', hito.id).order('fecha') : Promise.resolve({ data: [] }),
    tipo === 'aprobacion' ? sb.from('requerimientos').select('*').eq('hito_id', hito.id).order('creado_en') : Promise.resolve({ data: [] }),
  ])
  const revisor = rv?.revisado_por ? (await sb.from('profiles').select('nombre').eq('id', rv.revisado_por).maybeSingle()).data : null

  const paises = [...(hito.hito_paises ?? [])].sort((a, b) => Number(b.principal) - Number(a.principal))
  const nombrePais = (c: string) => cat.paises.find((p) => p.codigo === c)?.nombre ?? c
  const principal = paises[0] ? nombrePais(paises[0].pais_codigo) : null
  const eje = cat.ejes.find((e) => e.id === hito.eje_id)
  const etapa = NOMBRE_ETAPA[hito.etapa_id] ?? ''
  const rango = `${rangoFechas(hito.fecha_inicio, hito.fecha_fin)} ${hito.fecha_fin.slice(0, 4)}`
  const fechas = hito.fecha_por_confirmar ? `${rango} (por confirmar)` : rango
  const subtitulo = tipo === 'revision' ? 'Entendimiento · Viabilidad · Factibilidad' : tipo === 'ficha' ? 'Co-creación y conceptualización' : 'Solicitud aprobada · calendario de eventos'

  const d = await Documento.crear({
    titulo: DOCUMENTOS[tipo].titulo, subtitulo, evento: hito.nombre,
    chips: [TIPO_LABEL[hito.tipo], principal ?? '', fechas, `Etapa: ${etapa}`, ESTADO_HITO[hito.estado] ?? ''],
  }, u.nombre, hoyTexto())

  // ───── 1. Solicitud ─────
  d.seccion('La solicitud')
  d.datos([
    ['Solicitante', sol ? `${sol.nombre} (${sol.rol === 'comercial' ? `Comercial${sol.ambito ? ` · ${sol.ambito}` : ''}` : ROL_LABEL[sol.rol as keyof typeof ROL_LABEL] ?? sol.rol})` : null],
    ['Enviada el', hito.solicitado_en ? fechaCorta(hito.solicitado_en) : null],
    ['Tipo de evento', TIPO_LABEL[hito.tipo]],
    ['Tipo de participación', hito.tipo_participacion?.length ? hito.tipo_participacion.map((t) => TIPO_PARTICIPACION[t] ?? t).join(' · ') : null],
    ['Fechas', fechas],
    ['Hora de inicio (hora local)', hito.hora_inicio?.slice(0, 5)],
    ['País', principal],
    ['Ciudad y lugar', [hito.ciudad, hito.venue].filter(Boolean).join(' · ')],
    ['Organizador o proveedor', hito.organizador],
    ['Capacidad del evento', hito.capacidad ? `${num(hito.capacidad)} personas` : null],
    ['Contacto del organizador', [hito.contacto_nombre, hito.contacto_email, hito.contacto_telefono].filter(Boolean).join(' · ')],
    ['Link del evento', hito.url],
    ['Asistentes esperados de Dropi', num(hito.asistentes_estimados)],
    ['Costo estimado (solicitud)', verPres && pr?.costo_estimado != null ? fmtMoneda(Number(pr.costo_estimado), hito.moneda) : null],
  ])
  d.parrafo('Descripción de lo que se espera', hito.descripcion)
  d.parrafo('Objetivo o justificación de participar', hito.objetivo)
  if (hito.excepcion_plazo_motivo) d.nota(`Excepción a la regla de 1 mes (administrador): ${hito.excepcion_plazo_motivo}`)

  // ───── 2. Revisión ─────
  const criterios: [string, boolean | null | undefined, string | null | undefined][] = [
    ['Entendimiento', rv?.entendimiento_ok, rv?.entendimiento_nota], ['Viabilidad', rv?.viabilidad_ok, rv?.viabilidad_nota], ['Factibilidad', rv?.factibilidad_ok, rv?.factibilidad_nota],
  ]
  d.seccion('Revisión semanal')
  d.datos([
    ['Revisión programada', hito.revision_fecha ? fechaLarga(hito.revision_fecha) : null],
    ['Resultado', hito.etapa_id >= 2 ? 'Aprobada por el área de Eventos' : hito.etapa_id === 1 ? 'En revisión' : hito.devuelta_motivo ? 'Devuelta al solicitante' : 'Pendiente de envío'],
    ['Última edición', rv?.revisado_en ? `${fechaCorta(rv.revisado_en)}${revisor ? ` · ${revisor.nombre}` : ''}` : null],
  ])
  if (hito.devuelta_motivo) d.nota(`Devuelta por Eventos: ${hito.devuelta_motivo}`)
  d.tabla(['Criterio', 'Resultado', 'Nota de la revisión'],
    criterios.map(([k, ok, nota]) => [k, ok == null ? 'Sin evaluar' : ok ? 'Cumple' : 'No cumple', nota ?? '']), [2.2, 1.6, 6])
  d.parrafo('Comentario para el solicitante', rv?.comentario)

  if (!externo) {
    d.seccion('Clasificación interna')
    d.datos([
      ['Eje principal', eje?.nombre],
      ['Ejes secundarios', (hito.ejes_secundarios ?? []).map((id) => cat.ejes.find((e) => e.id === id)?.nombre).filter(Boolean).join(' · ') || 'Ninguno'],
      ['Otros países', paises.slice(1).map((p) => nombrePais(p.pais_codigo)).join(' · ') || 'Ninguno'],
    ], 3)
  }

  if (tipo === 'revision') return d.terminar()

  // ───── 3. Ficha del evento ─────
  d.seccion('Ficha del evento')
  d.parrafo('Concepto del evento', fi?.concepto)
  d.parrafo('Objetivo de participación', fi?.objetivo_participacion)
  d.datos([['Rol de Dropi', fi?.rol_dropi]])
  d.parrafo('Aporte de PR', fi?.aporte_pr)
  d.parrafo('Aporte de Marketing', fi?.aporte_marketing)
  d.parrafo('Aporte de Datos', fi?.aporte_datos)
  if (!fi?.concepto && !fi?.objetivo_participacion) d.nota('La ficha todavía no tiene concepto ni objetivo de participación.')

  if (verPres && pr && (pr.presupuesto_total != null || pr.viaticos != null)) {
    d.seccion('Presupuesto y viáticos')
    d.datos([
      ['Moneda', hito.moneda],
      ['Costo estimado (solicitud)', pr?.costo_estimado != null ? fmtMoneda(Number(pr.costo_estimado), hito.moneda) : null],
      ['Presupuesto total', pr?.presupuesto_total != null ? fmtMoneda(Number(pr.presupuesto_total), hito.moneda) : null],
      ['Viáticos', pr?.viaticos != null ? fmtMoneda(Number(pr.viaticos), hito.moneda) : null],
    ])
  }

  const verts = (hv ?? []).filter((x) => x.rol !== 'no_va')
  if (verts.length) {
    d.seccion('Verticales de Dropi en el evento')
    d.tabla(['Vertical', 'Rol', 'Audiencia objetivo', 'Meta de leads calificados'],
      verts.map((x) => [cat.verticales.find((v) => v.id === x.vertical_id)?.nombre ?? '', ROL_VERTICAL[x.rol] ?? x.rol, num(x.audiencia_objetivo) ?? '—', num(x.meta_leads) ?? '—']), [3, 2, 2.4, 2.8])
  }

  if (tipo === 'ficha') {
    const venc = (hito.hito_etapas ?? []).find((e) => e.etapa_id === hito.etapa_id)?.vence_en
    if (hito.etapa_id === 2 && venc) d.nota(`Esta ficha está en co-creación: se completa a más tardar el ${fechaPlazo(venc)} (3 días hábiles después de la revisión).`)
    return d.terminar()
  }

  // ───── 4. Socialización (ficha aprobada) ─────
  d.seccion('Socialización')
  d.datos([['Fecha de la reunión', so?.fecha_reunion ? fechaCorta(so.fecha_reunion) : null]])
  d.parrafo('Acta o acuerdos', so?.acta)
  d.tabla(['Área', 'Visto bueno', 'Fecha'], [
    ['Financiero', so?.ok_financiero ? 'Listo' : 'Pendiente', so?.ok_financiero_en ? fechaCorta(so.ok_financiero_en) : ''],
    ['Solicitante', so?.ok_solicitante ? 'Listo' : 'Pendiente', so?.ok_solicitante_en ? fechaCorta(so.ok_solicitante_en) : ''],
    ['PR (Eventos)', so?.ok_pr ? 'Listo' : 'Pendiente', so?.ok_pr_en ? fechaCorta(so.ok_pr_en) : ''],
  ], [3, 2, 2])

  const gente = personas ?? []
  d.seccion('Personas que van al evento')
  if (gente.length) {
    d.tabla(['Nombre', 'Cargo', 'Área', 'Función', 'Viáticos'], gente.map((p) => [p.nombre, p.cargo ?? '', p.area ?? '', p.funcion ?? '', fmtMoneda(Number(p.viaticos), p.moneda)]), [2.4, 2, 1.6, 2.4, 1.8])
    const total = gente.filter((p) => p.moneda === hito.moneda).reduce((a, p) => a + Number(p.viaticos), 0)
    d.datos([['Total de viáticos (' + hito.moneda + ')', fmtMoneda(total, hito.moneda)], ['Personas', String(gente.length)]])
  } else d.nota('No se registraron personas para este evento.')

  const items = crono ?? []
  d.seccion('Cronograma de fechas')
  if (items.length) d.tabla(['Fecha', 'Actividad', 'Responsable', 'Estado'], items.map((c) => [fechaCorta(c.fecha), c.actividad, c.responsable ?? '', c.completo ? 'Completa' : 'Pendiente']), [1.8, 4.6, 2.2, 1.6])
  else d.nota('Todavía no hay actividades en el cronograma.')

  // ───── 5. Aprobación ─────
  d.seccion('Aprobación')
  d.datos([
    ['Aprobado el', hito.aprobado_en ? fechaCorta(hito.aprobado_en) : null],
    ['Calendario de eventos', 'Incluido'],
    ['Etapa actual', etapa],
  ])
  if ((reqs ?? []).length) {
    d.tabla(['Área', 'Requerimiento', 'Estado'], (reqs ?? []).map((r) => [AREA[r.area] ?? r.area, `${r.titulo}${r.detalle ? ` - ${r.detalle}` : ''}`, ESTADO_REQ[r.estado] ?? r.estado]), [1.6, 6, 1.6])
  }
  return d.terminar()
}
