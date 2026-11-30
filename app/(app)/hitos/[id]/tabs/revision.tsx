import { createClient } from '@/lib/supabase/server'
import { ActionForm } from '@/components/forms/action-form'
import { fechaLarga } from '@/lib/flujo'
import { fechaCorta } from '@/lib/fechas'
import { fmtMoneda } from '@/lib/kpis'
import { TIPO_PARTICIPACION } from '@/lib/constants'
import { puedeEscribir, puedeLeer } from '@/lib/permisos'
import { guardarRevision } from '../../actions'
import { AccionesRevision } from './acciones-revision'
import type { TabProps } from './tipos'

const CRITERIOS = [
  ['entendimiento', 'Entendimiento', '¿Entendemos bien qué es el evento y qué se espera de él?'],
  ['viabilidad', 'Viabilidad', '¿Tiene sentido para Dropi: audiencia, mercado, mensaje y costo frente a resultado?'],
  ['factibilidad', 'Factibilidad', '¿Podemos hacerlo a tiempo: equipo, presupuesto, logística y fecha?'],
] as const

export async function Revision({ hito, u }: TabProps) {
  const sb = await createClient()
  const [{ data: rv }, { data: pres }] = await Promise.all([
    sb.from('revisiones').select('*').eq('hito_id', hito.id).maybeSingle(),
    puedeLeer(u.rol, 'presupuesto') ? sb.from('presupuestos').select('costo_estimado').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const enRevision = hito.etapa_id === 1 && hito.estado === 'activo'
  const puede = puedeEscribir(u.rol, 'revision') && enRevision
  const dato = (k: string, v: React.ReactNode) => v ? <div><dt className="text-[11px] uppercase tracking-wider text-ink-muted">{k}</dt><dd className="text-[14px]">{v}</dd></div> : null

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-lg">Lo que pidió el solicitante</h2><p className="text-[13px] text-ink-muted">Resumen para la revisión. El detalle completo está en la pestaña Solicitud.</p></div>
          {hito.revision_fecha && <span className="chip-brand">Revisión: {fechaLarga(hito.revision_fecha)}</span>}
        </div>
        <dl className="grid gap-4 md:grid-cols-3">
          {dato('Descripción', hito.descripcion)}{dato('Objetivo', hito.objetivo)}{dato('Participación', hito.tipo_participacion ? TIPO_PARTICIPACION[hito.tipo_participacion] : null)}
          {dato('Organizador', hito.organizador)}{dato('Contacto', [hito.contacto_nombre, hito.contacto_email, hito.contacto_telefono].filter(Boolean).join(' · '))}
          {dato('Capacidad', hito.capacidad ? new Intl.NumberFormat('es-CO').format(hito.capacidad) + ' personas' : null)}
          {dato('Fechas', `${fechaCorta(hito.fecha_inicio)} – ${fechaCorta(hito.fecha_fin)}`)}{dato('Lugar', [hito.ciudad, hito.venue].filter(Boolean).join(' · '))}
          {dato('Costo estimado', pres?.costo_estimado != null ? fmtMoneda(Number(pres.costo_estimado), hito.moneda) : null)}
        </dl>
      </section>

      <section className="card">
        <h2 className="mb-1 text-lg">Entendimiento, viabilidad y factibilidad</h2>
        <p className="mb-4 text-[13px] text-ink-muted">
          La revisión es cada miércoles y la hace solo el área de Eventos. Para aprobar, las tres deben cumplirse y llevar su nota.
          {rv?.revisado_en && <> Última edición: {fechaCorta(rv.revisado_en)}.</>}
        </p>
        <fieldset disabled={!puede}>
          <ActionForm action={guardarRevision.bind(null, hito.id)} autosave>
            <div className="grid gap-4 lg:grid-cols-3">
              {CRITERIOS.map(([k, nombre, ayuda]) => {
                const ok = rv?.[`${k}_ok`] as boolean | null | undefined
                return (
                  <div key={k} className="rounded-box border border-line p-4">
                    <h3 className="font-semibold">{nombre}</h3>
                    <p className="mb-3 text-[12px] text-ink-faint">{ayuda}</p>
                    <div role="radiogroup" aria-label={nombre} className="mb-3 flex gap-2">
                      {[['si', 'Cumple'], ['no', 'No cumple']].map(([v, l]) => (
                        <label key={v} className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-full border border-line-strong px-3 text-[14px] has-[:checked]:border-brand has-[:checked]:bg-[rgba(255,111,32,0.12)]">
                          <input type="radio" name={`${k}_ok`} value={v} defaultChecked={ok === (v === 'si')} className="sr-only" />{l}
                        </label>
                      ))}
                    </div>
                    <label className="label" htmlFor={`${k}-nota`}>Nota</label>
                    <textarea id={`${k}-nota`} name={`${k}_nota`} rows={3} defaultValue={(rv?.[`${k}_nota`] as string) ?? ''} className="field" />
                  </div>
                )
              })}
            </div>
            <div><label className="label" htmlFor="rev-com">Comentario general para el solicitante</label><textarea id="rev-com" name="comentario" rows={2} defaultValue={rv?.comentario ?? ''} className="field" /></div>
          </ActionForm>
        </fieldset>
      </section>

      {puede && <section className="card"><h2 className="mb-3 text-lg">Otras salidas de la revisión</h2><AccionesRevision id={hito.id} /></section>}
    </div>
  )
}
