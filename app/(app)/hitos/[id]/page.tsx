import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, Calendar, CheckCircle2, ExternalLink, MapPin } from 'lucide-react'
import { requireConAcceso } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { HITO_SELECT, getCatalogos } from '@/lib/data'
import { EjeChip, SemaforoDot, cn } from '@/components/ui'
import { ETAPAS_FLUJO, NOMBRE_ETAPA, ROL_LABEL, TIPO_LABEL } from '@/lib/constants'
import { fechaCorta, fechaPlazo, horaConZona, rangoFechas } from '@/lib/fechas'
import { Descargar } from '@/components/hitos/descargar'
import { disponible } from '@/lib/pdf/tipos'
import { fechaLarga } from '@/lib/flujo'
import { pasosFlujo } from '@/lib/progreso'
import { esExterno, puedeEscribir, puedeLeer, verAuditoria, type Modulo } from '@/lib/permisos'
import type { Hito } from '@/lib/types'
import { AprobarCompuerta } from './aprobar'
import { Resumen } from './tabs/resumen'
import { Revision } from './tabs/revision'
import { Ficha } from './tabs/ficha'
import { Socializacion } from './tabs/socializacion'
import { Operacion } from './tabs/operacion'
import { Captura } from './tabs/captura'
import { Social } from './tabs/social'
import { Realizacion } from './tabs/realizacion'
import { Informe } from './tabs/informe'
import { Actividad } from './tabs/actividad'

const TAB_DE_ETAPA: Record<number, string> = { 0: 'resumen', 1: 'revision', 2: 'ficha', 3: 'socializacion', 4: 'resumen', 5: 'operacion', 6: 'realizacion', 7: 'informe' }
const MODULO_ETAPA: Modulo[] = ['ficha', 'revision', 'cocreacion', 'socializacion', 'aprobacion', 'evento', 'realizacion', 'cierre']
const ETIQUETA_APROBAR: Record<number, string> = { 0: 'Enviar solicitud a revisión', 1: 'Aprobar la revisión', 2: 'Aprobar la ficha del evento', 3: 'Pasar a aprobación', 4: 'Aprobar el evento', 5: 'Pasar a la realización', 6: 'Cerrar la realización', 7: 'Cerrar el informe' }

export default async function DetalleHito({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; enviada?: string; borrador?: string }> }) {
  const u = await requireConAcceso()
  const { id } = await params
  const { tab: tabParam, enviada, borrador } = await searchParams
  const sb = await createClient()
  const { data } = await sb.from('hitos').select(HITO_SELECT).eq('id', id).maybeSingle()
  if (!data) notFound()
  const hito = data as unknown as Hito
  const [cat, tipoRes, faltRes] = await Promise.all([
    getCatalogos(),
    sb.from('tipos_hito').select('*').eq('tipo', hito.tipo).single(),
    hito.estado === 'activo' ? sb.rpc('faltantes_compuerta', { p_hito: id }) : Promise.resolve({ data: [] as string[] }),
  ])
  const tipo = tipoRes.data as { es_evento: boolean; usa_captura: boolean; es_social: boolean }
  const faltantes = (faltRes.data ?? []) as string[]
  const eje = cat.ejes.find((e) => e.id === hito.eje_id)
  const etapa = cat.etapas.find((e) => e.id === hito.etapa_id)!
  const paises = [...(hito.hito_paises ?? [])].sort((a, b) => Number(b.principal) - Number(a.principal))
  const pPrincipal = cat.paises.find((p) => p.codigo === paises[0]?.pais_codigo)
  const hora = horaConZona(hito.fecha_inicio, hito.hora_inicio, pPrincipal?.zona_horaria ?? null)
  const hitoEtapaActual = hito.hito_etapas?.find((e) => e.etapa_id === hito.etapa_id)
  const externo = esExterno(u.rol)

  const tabs = [
    { k: 'resumen', t: 'Solicitud', ver: true },
    { k: 'revision', t: 'Revisión', ver: puedeLeer(u.rol, 'revision') },
    { k: 'ficha', t: 'Ficha del evento', ver: puedeLeer(u.rol, 'cocreacion') },
    { k: 'socializacion', t: 'Socialización', ver: puedeLeer(u.rol, 'socializacion') },
    { k: 'operacion', t: 'Operación', ver: puedeLeer(u.rol, 'cronograma') },
    { k: 'captura', t: 'Captura de leads', ver: puedeLeer(u.rol, 'captura') && tipo.usa_captura },
    { k: 'social', t: 'Social', ver: puedeLeer(u.rol, 'social') && (tipo.es_social || hito.eje_id === 4) && !externo },
    { k: 'realizacion', t: 'Realización', ver: puedeLeer(u.rol, 'realizacion') },
    { k: 'informe', t: 'Informe y ROI', ver: puedeLeer(u.rol, 'cierre') },
    { k: 'actividad', t: 'Actividad', ver: verAuditoria(u.rol) },
  ].filter((t) => t.ver)
  const tab = tabs.some((t) => t.k === tabParam) ? tabParam! : 'resumen'

  const esAdmin = u.rol === 'admin'
  const puedeAprobar = hito.estado === 'activo' && etapa.roles_aprobadores.includes(u.rol) && u.rol !== 'admin'
    && puedeEscribir(u.rol, MODULO_ETAPA[hito.etapa_id]!, hito.etapa_id)
  const props = { hito, u, cat, tipo }
  const pasos = pasosFlujo(hito.hito_etapas, hito.etapa_id)

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/hitos" className="inline-flex min-h-[44px] items-center text-[13px] text-ink-muted hover:text-ink">← {externo ? 'Mis solicitudes' : 'Eventos'}</Link>

      {enviada && (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-card border border-sem-green/40 bg-sem-green/10 p-4">
          <CheckCircle2 className="mt-0.5 shrink-0 text-sem-green" size={18} />
          <div><p className="font-semibold text-sem-green">Solicitud enviada</p>
            <p className="text-[14px] text-ink-soft">El área de Eventos la revisa el {hito.revision_fecha ? fechaLarga(hito.revision_fecha) : 'próximo miércoles'}. Te avisamos por aquí cuando avance.</p></div>
        </div>
      )}
      {borrador && (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-card border border-sem-amber/40 bg-sem-amber/10 p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-sem-amber" size={18} />
          <div><p className="font-semibold text-sem-amber">Guardada como borrador</p><p className="text-[14px] text-ink-soft">Falta información para enviarla a la revisión: mira la lista de abajo, complétala y envíala.</p></div>
        </div>
      )}

      <header className="card-raised mt-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">{TIPO_LABEL[hito.tipo]}</p>
            <h1 className="mt-1 text-2xl md:text-3xl">{hito.nombre}</h1>
          </div>
          <div className="flex items-center gap-2">
            <SemaforoDot valor={hito.semaforo} label />
            {hito.estado !== 'activo' && <span className="chip-brand">{hito.estado === 'en_pausa' ? 'En pausa' : hito.estado === 'cerrado' ? 'Cerrado' : 'Rechazado'}</span>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[14px] text-ink-soft">
          <span className="flex items-center gap-1.5"><Calendar size={14} className="text-brand-light" />{rangoFechas(hito.fecha_inicio, hito.fecha_fin)} · {hito.fecha_inicio.slice(0, 4)}{hito.fecha_por_confirmar && ' (por confirmar)'}{hora && ` · ${hora}`}</span>
          {(hito.ciudad || hito.venue) && <span className="flex items-center gap-1.5"><MapPin size={14} className="text-brand-light" />{[hito.ciudad, hito.venue].filter(Boolean).join(' · ')}</span>}
          {hito.url && <a href={hito.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 underline"><ExternalLink size={14} />Sitio del evento</a>}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(externo ? paises.filter((p) => p.principal) : paises).map((p) => <span key={p.pais_codigo} className={cn('chip', p.principal && 'border-brand/60 text-ink')}>{cat.paises.find((c) => c.codigo === p.pais_codigo)?.nombre ?? p.pais_codigo}</span>)}
          {eje && !externo && <EjeChip nombre={eje.nombre} color={eje.color} />}
          {hito.aprobado_en && <span className="chip-brand">Aprobado · en el calendario</span>}
        </div>

        <ol className="mt-5 grid grid-cols-4 gap-2 md:grid-cols-8" aria-label="Etapas del flujo">
          {pasos.map((p) => (
            <li key={p.id} className={cn('rounded-box border px-2 py-2 text-center', p.estado === 'hecho' && 'border-brand/50 bg-[rgba(255,111,32,0.08)]', p.estado === 'actual' && 'border-brand shadow-glow', p.estado === 'pendiente' && 'border-line')}>
              <p className={cn('text-[11px] font-bold', p.estado === 'pendiente' ? 'text-ink-faint' : 'text-brand-light')}>{p.estado === 'hecho' ? '✓' : p.id + 1}</p>
              <p className={cn('truncate text-[11px] font-medium', p.estado === 'pendiente' ? 'text-ink-muted' : 'text-ink')} title={p.nombre}>{p.corto}</p>
            </li>
          ))}
        </ol>

        {(['revision', 'ficha', 'aprobacion'] as const).some((t) => disponible(hito, t)) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="eyebrow mr-1">Documentos</span>
            {(['revision', 'ficha', 'aprobacion'] as const).map((t) => <Descargar key={t} hito={hito} tipo={t} />)}
          </div>
        )}
      </header>

      {hito.estado === 'activo' && (
        <section className="mt-4 rounded-card border border-line bg-surface p-5" aria-labelledby="compuerta">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Etapa {etapa.orden + 1} de 8 · {etapa.nombre}</p>
              <h2 id="compuerta" className="text-lg">
                {faltantes.length === 0 ? (hito.etapa_id === 0 ? 'La solicitud está lista para enviar' : 'Esta etapa está lista para aprobar') : `Falta${faltantes.length > 1 ? 'n' : ''} ${faltantes.length} cosa${faltantes.length > 1 ? 's' : ''} para pasar a la siguiente etapa`}
              </h2>
            </div>
            {hitoEtapaActual?.vence_en && <p className="text-[13px] text-ink-muted">Plazo: {fechaPlazo(hitoEtapaActual.vence_en)}</p>}
          </div>
          {etapa.descripcion && <p className="mt-1 text-[13px] text-ink-muted">{etapa.descripcion}</p>}
          {faltantes.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {faltantes.map((f) => (
                <li key={f} className="flex items-start gap-2 text-[14px]">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-sem-amber" />
                  <Link href={`/hitos/${id}?tab=${TAB_DE_ETAPA[hito.etapa_id]}`} className="inline-flex min-h-[44px] items-center underline decoration-line-strong underline-offset-2 hover:decoration-brand md:min-h-0">{f}</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <AprobarCompuerta id={id} etapa={NOMBRE_ETAPA[hito.etapa_id]!} etiqueta={ETIQUETA_APROBAR[hito.etapa_id]} puedeAprobar={puedeAprobar || esAdmin} esAdmin={esAdmin} hayFaltantes={faltantes.length > 0} />
            {!puedeAprobar && !esAdmin && <p className="text-[13px] text-ink-muted">Esta etapa la aprueba: {etapa.roles_aprobadores.map((r) => ROL_LABEL[r]).join(', ')}.</p>}
          </div>
        </section>
      )}

      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Secciones del hito">
        {tabs.map((t) => (
          <Link key={t.k} href={`/hitos/${id}?tab=${t.k}`} aria-current={tab === t.k ? 'page' : undefined}
            className={cn('min-h-[44px] shrink-0 border-b-2 px-4 py-3 text-[14px] font-medium', tab === t.k ? 'border-brand text-ink' : 'border-transparent text-ink-muted hover:text-ink')}>
            {t.t}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === 'resumen' && <Resumen {...props} />}
        {tab === 'revision' && <Revision {...props} />}
        {tab === 'ficha' && <Ficha {...props} />}
        {tab === 'socializacion' && <Socializacion {...props} />}
        {tab === 'operacion' && <Operacion {...props} />}
        {tab === 'captura' && <Captura {...props} />}
        {tab === 'social' && <Social {...props} />}
        {tab === 'realizacion' && <Realizacion {...props} />}
        {tab === 'informe' && <Informe {...props} />}
        {tab === 'actividad' && <Actividad {...props} />}
      </div>
    </div>
  )
}
