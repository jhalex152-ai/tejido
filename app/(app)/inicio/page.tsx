import Link from 'next/link'
import { AlertTriangle, ArrowRight, CalendarClock, Plus } from 'lucide-react'
import { requireConAcceso } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getCatalogos, listarHitos } from '@/lib/data'
import { HitoCard } from '@/components/hitos/card'
import { Empty, PageHeader, SemaforoDot } from '@/components/ui'
import { ROL_LABEL } from '@/lib/constants'
import { diasHasta, fechaCorta } from '@/lib/fechas'
import { fechaLarga, fechaMinimaEvento, hoyBogota, proximaRevision } from '@/lib/flujo'
import { esExterno, puedeCrearSolicitud } from '@/lib/permisos'

export default async function Inicio() {
  const u = await requireConAcceso()
  const sb = await createClient()
  const [hitos, cat, { data: asig }, { data: notifs }] = await Promise.all([
    listarHitos(), getCatalogos(),
    sb.from('hito_asignaciones').select('hito_id').eq('user_id', u.id),
    sb.from('notificaciones').select('id,titulo,detalle,hito_id,creado_en').eq('leida', false).order('creado_en', { ascending: false }).limit(5),
  ])
  const hoy = hoyBogota()
  const activos = hitos.filter((h) => h.estado === 'activo')
  const etapaDe = (id: number) => cat.etapas.find((e) => e.id === id)!

  // ───── Solicitante externo: sus solicitudes y qué sigue ─────
  if (esExterno(u.rol)) {
    const devueltas = activos.filter((h) => h.etapa_id === 0 && h.devuelta_motivo)
    const borradores = activos.filter((h) => h.etapa_id === 0 && !h.devuelta_motivo)
    const porVistoBueno = activos.filter((h) => h.etapa_id === 3)
    return (
      <>
        <PageHeader eyebrow={`${ROL_LABEL[u.rol]}${u.ambito ? ` · ${u.ambito}` : ''}`} title={`Hola, ${u.nombre.split(' ')[0]}`}>
          <Link href="/hitos/nuevo" className="btn-primary"><Plus size={16} />Nueva solicitud</Link>
        </PageHeader>

        <section className="card-raised mb-8">
          <p className="eyebrow flex items-center gap-2"><CalendarClock size={14} />Antes de solicitar</p>
          <ul className="mt-2 grid gap-3 text-[14px] md:grid-cols-3">
            <li><b>1 mes de anticipación.</b> El evento debe empezar desde el {fechaLarga(fechaMinimaEvento(hoy))} en adelante.</li>
            <li><b>Revisión cada miércoles.</b> Si la envías hoy, se revisa el {fechaLarga(proximaRevision(hoy))}.</li>
            <li><b>Datos mínimos.</b> Tipo de evento, organizador y su contacto, capacidad, descripción y objetivo.</li>
          </ul>
        </section>

        {(devueltas.length > 0 || porVistoBueno.length > 0) && (
          <section className="mb-8" aria-labelledby="accion">
            <h2 id="accion" className="mb-3 flex items-center gap-2 text-lg"><AlertTriangle size={18} className="text-sem-amber" />Te toca a ti</h2>
            <ul className="grid gap-3 md:grid-cols-2">
              {devueltas.map((h) => (
                <li key={h.id}><Link href={`/hitos/${h.id}`} className="block rounded-box border border-sem-amber/50 bg-sem-amber/5 p-4 hover:border-brand">
                  <p className="font-semibold">{h.nombre}</p><p className="text-[13px] text-sem-amber">Devuelta por Eventos</p><p className="mt-1 text-[14px] text-ink-soft">{h.devuelta_motivo}</p></Link></li>
              ))}
              {porVistoBueno.map((h) => (
                <li key={h.id}><Link href={`/hitos/${h.id}?tab=socializacion`} className="block rounded-box border border-brand/50 p-4 hover:border-brand">
                  <p className="font-semibold">{h.nombre}</p><p className="text-[13px] text-brand-light">En socialización</p><p className="mt-1 text-[14px] text-ink-soft">Carga las personas que van y el cronograma, y da tu visto bueno.</p></Link></li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="mias" className="mb-8">
          <div className="mb-3 flex items-center justify-between"><h2 id="mias" className="text-lg">Mis solicitudes</h2><Link href="/hitos" className="flex items-center gap-1 text-[13px] text-brand-light">Ver todas <ArrowRight size={14} /></Link></div>
          {hitos.length === 0 ? <Empty title="Todavía no has hecho solicitudes." action={<Link href="/hitos/nuevo" className="btn-primary">Crear la primera</Link>} />
            : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{hitos.slice(0, 9).map((h) => <li key={h.id}><HitoCard hito={h} ejes={cat.ejes} ocultarEje /></li>)}</ul>}
          {borradores.length > 0 && <p className="mt-3 text-[13px] text-sem-amber">{borradores.length} en borrador: falta completarlas y enviarlas.</p>}
        </section>

        {(notifs ?? []).length > 0 && (
          <section aria-labelledby="av"><div className="mb-3 flex items-center justify-between"><h2 id="av" className="text-lg">Avisos sin leer</h2><Link href="/notificaciones" className="text-[13px] text-brand-light">Ver todos</Link></div>
            <ul className="space-y-2">{notifs!.map((n) => (
              <li key={n.id}><Link href={n.hito_id ? `/hitos/${n.hito_id}` : '/notificaciones'} className="block rounded-box border border-line bg-surface p-3.5 hover:border-brand"><p className="text-[14px] font-medium">{n.titulo}</p>{n.detalle && <p className="text-[13px] text-ink-muted">{n.detalle}</p>}</Link></li>))}</ul></section>
        )}
      </>
    )
  }

  // ───── Personal interno ─────
  const mios = new Set((asig ?? []).map((a) => a.hito_id))
  const enRevision = activos.filter((h) => h.etapa_id === 1).sort((a, b) => (a.revision_fecha ?? '').localeCompare(b.revision_fecha ?? ''))
  const porRevisar = enRevision.filter((h) => !h.revision_fecha || h.revision_fecha <= proximaRevision(hoy) || h.revision_fecha <= hoy)
  const toca = activos.filter((h) => u.rol === 'admin' ? h.semaforo !== 'verde' : etapaDe(h.etapa_id).rol_dueno === u.rol || mios.has(h.id) || (u.rol === 'financiero' && h.etapa_id === 3))
  const faltantes = await Promise.all(toca.slice(0, 8).map(async (h) => {
    const { data } = await sb.rpc('faltantes_compuerta', { p_hito: h.id })
    return [h.id, (data ?? []) as string[]] as const
  }))
  const falta = new Map(faltantes)
  const proximos = activos.filter((h) => { const d = diasHasta(h.fecha_inicio); return d >= 0 && d <= 30 && h.aprobado_en })
  const alertas = activos.filter((h) => h.semaforo !== 'verde')
  const veRevision = u.rol === 'admin' || u.rol === 'lider_eventos'

  return (
    <>
      <PageHeader eyebrow={ROL_LABEL[u.rol]} title={`Hola, ${u.nombre.split(' ')[0]}`}>
        {puedeCrearSolicitud(u.rol) && <Link href="/hitos/nuevo" className="btn-outline"><Plus size={16} />Nueva solicitud</Link>}
      </PageHeader>

      {veRevision && (
        <section aria-labelledby="rev" className="mb-8">
          <h2 id="rev" className="mb-1 flex items-center gap-2 text-lg"><CalendarClock size={18} className="text-brand-light" />Revisión semanal · {fechaLarga(proximaRevision(hoy))}</h2>
          <p className="mb-3 text-[13px] text-ink-muted">Cada miércoles el área de Eventos revisa entendimiento, viabilidad y factibilidad.</p>
          {porRevisar.length === 0 ? <Empty title="No hay solicitudes esperando la revisión." /> : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {porRevisar.map((h) => (
                <li key={h.id}><Link href={`/hitos/${h.id}?tab=revision`} className="block rounded-box border border-line bg-surface p-4 hover:border-brand">
                  <p className="font-semibold">{h.nombre}</p>
                  <p className="text-[13px] text-ink-muted">Evento: {fechaCorta(h.fecha_inicio)} · revisión {h.revision_fecha ? fechaLarga(h.revision_fecha) : 'por agendar'}</p>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      )}

      {alertas.length > 0 && (
        <section aria-labelledby="alertas" className="mb-8">
          <h2 id="alertas" className="mb-3 flex items-center gap-2 text-lg"><AlertTriangle size={18} className="text-sem-amber" />Alertas ({alertas.length})</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {alertas.slice(0, 6).map((h) => (
              <li key={h.id}><Link href={`/hitos/${h.id}`} className="flex items-center justify-between gap-3 rounded-box border border-line bg-surface p-3.5 hover:border-brand">
                <span><b className="font-semibold">{h.nombre}</b><span className="block text-[13px] text-ink-muted">{h.semaforo === 'rojo' ? 'Etapa vencida y faltan menos de 7 días' : 'Etapa vencida'} · {etapaDe(h.etapa_id).nombre}</span></span>
                <SemaforoDot valor={h.semaforo} />
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="toca" className="mb-8">
        <h2 id="toca" className="mb-3 text-lg">Lo que me toca</h2>
        {toca.length === 0 ? (
          <Empty title="Nada pendiente por ahora. Cuando una etapa te toque, aparecerá aquí." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {toca.map((h) => {
              const f = falta.get(h.id)
              return (
                <li key={h.id} className="space-y-2">
                  <HitoCard hito={h} ejes={cat.ejes} />
                  {f && <p className="px-2 text-[13px] text-ink-muted">{f.length === 0 ? '✓ La etapa está lista para aprobar' : `${f.length === 1 ? '1 pendiente' : `${f.length} pendientes`}: ${f[0]}${f.length > 1 ? ` y ${f.length - 1} más` : ''}`}</p>}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="prox" className="mb-8">
        <div className="mb-3 flex items-center justify-between"><h2 id="prox" className="text-lg">Eventos aprobados en los próximos 30 días</h2><Link href="/calendario" className="flex items-center gap-1 text-[13px] text-brand-light">Ver calendario <ArrowRight size={14} /></Link></div>
        {proximos.length === 0 ? <Empty title="No hay eventos aprobados en los próximos 30 días." />
          : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{proximos.map((h) => <li key={h.id}><HitoCard hito={h} ejes={cat.ejes} /></li>)}</ul>}
      </section>

      {(notifs ?? []).length > 0 && (
        <section aria-labelledby="av">
          <div className="mb-3 flex items-center justify-between"><h2 id="av" className="text-lg">Avisos sin leer</h2><Link href="/notificaciones" className="text-[13px] text-brand-light">Ver todos</Link></div>
          <ul className="space-y-2">{notifs!.map((n) => (
            <li key={n.id}><Link href={n.hito_id ? `/hitos/${n.hito_id}` : '/notificaciones'} className="block rounded-box border border-line bg-surface p-3.5 hover:border-brand"><p className="text-[14px] font-medium">{n.titulo}</p>{n.detalle && <p className="text-[13px] text-ink-muted">{n.detalle}</p>}</Link></li>))}</ul>
        </section>
      )}
    </>
  )
}
