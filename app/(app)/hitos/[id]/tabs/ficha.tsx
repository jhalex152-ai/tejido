import { createClient } from '@/lib/supabase/server'
import { ActionForm } from '@/components/forms/action-form'
import { Field } from '@/components/ui'
import { Descargar } from '@/components/hitos/descargar'
import { puedeEscribir, puedeLeer } from '@/lib/permisos'
import { guardarFichaEvento, guardarPresupuesto } from '../../actions'
import { MatrizVerticales } from './matriz-verticales'
import { Narrativa } from './narrativa'
import type { TabProps } from './tipos'

/** Ficha del evento: sale de la co-creación (Eventos, PR, Marketing y Datos) y lleva presupuesto y viáticos */
export async function Ficha(props: TabProps) {
  const { hito, u, tipo } = props
  const sb = await createClient()
  const verPres = puedeLeer(u.rol, 'presupuesto')
  const [{ data: fi }, { data: pr }] = await Promise.all([
    sb.from('fichas').select('*').eq('hito_id', hito.id).maybeSingle(),
    verPres ? sb.from('presupuestos').select('*').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const activo = hito.estado === 'activo'
  const puedeFicha = puedeEscribir(u.rol, 'cocreacion') && activo
  const puedePres = puedeEscribir(u.rol, 'presupuesto') && activo

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">Ficha del evento</h2>
          <div className="flex flex-wrap gap-2"><Descargar hito={hito} tipo="ficha" /><Descargar hito={hito} tipo="aprobacion" /></div>
        </div>
        <p className="mb-4 max-w-3xl text-[13px] text-ink-muted">
          Resultado de la co-creación: se completa en máximo 3 días hábiles después de la revisión. Eventos define el concepto; PR, Marketing y Datos suman su parte.
        </p>
        <fieldset disabled={!puedeFicha}>
          <ActionForm action={guardarFichaEvento.bind(null, hito.id)} autosave>
            <Field label="Concepto del evento" htmlFor="f-con" hint="Qué vamos a hacer y cómo se verá Dropi: stand, charla, patrocinio…"><textarea id="f-con" name="concepto" rows={3} defaultValue={fi?.concepto ?? ''} className="field" /></Field>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Objetivo de participación" htmlFor="f-obj" hint="Qué resultado concreto se espera (leads, marca, alianzas)."><textarea id="f-obj" name="objetivo_participacion" rows={2} defaultValue={fi?.objetivo_participacion ?? ''} className="field" /></Field>
              <Field label="Rol de Dropi" htmlFor="f-rol"><input id="f-rol" name="rol_dropi" defaultValue={fi?.rol_dropi ?? ''} className="field" placeholder="Expositor, patrocinador oficial, speaker…" /></Field>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Aporte de PR" htmlFor="f-pr"><textarea id="f-pr" name="aporte_pr" rows={3} defaultValue={fi?.aporte_pr ?? ''} className="field" /></Field>
              <Field label="Aporte de Marketing" htmlFor="f-mk"><textarea id="f-mk" name="aporte_marketing" rows={3} defaultValue={fi?.aporte_marketing ?? ''} className="field" /></Field>
              <Field label="Aporte de Datos" htmlFor="f-da"><textarea id="f-da" name="aporte_datos" rows={3} defaultValue={fi?.aporte_datos ?? ''} className="field" /></Field>
            </div>
          </ActionForm>
        </fieldset>
      </section>

      {verPres && (
        <section className="card">
          <h2 className="mb-1 text-lg">Presupuesto y viáticos</h2>
          <p className="mb-4 text-[13px] text-ink-muted">Moneda del evento: {hito.moneda}. Los viáticos por persona se detallan después, en la socialización.</p>
          <fieldset disabled={!puedePres}>
            <ActionForm action={guardarPresupuesto.bind(null, hito.id)} autosave>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Costo estimado (de la solicitud)" htmlFor="pr-e"><input id="pr-e" inputMode="decimal" name="costo_estimado" defaultValue={pr?.costo_estimado ?? ''} className="field" /></Field>
                <Field label="Presupuesto total *" htmlFor="pr-t"><input id="pr-t" inputMode="decimal" name="presupuesto_total" defaultValue={pr?.presupuesto_total ?? ''} className="field" /></Field>
                <Field label="Viáticos *" htmlFor="pr-v" hint="Hospedaje, transporte y alimentación del equipo que viaja."><input id="pr-v" inputMode="decimal" name="viaticos" defaultValue={pr?.viaticos ?? ''} className="field" /></Field>
              </div>
            </ActionForm>
          </fieldset>
        </section>
      )}

      {tipo.usa_captura && <MatrizVerticales hito={hito} u={u} cat={props.cat} />}

      <div>
        <h2 className="mb-1 text-lg">Mensaje y vocería <span className="text-[13px] font-normal text-ink-muted">(opcional)</span></h2>
        <p className="mb-3 text-[13px] text-ink-muted">Marketing puede dejar aquí el mensaje clave, el vocero y las piezas previstas.</p>
        <Narrativa {...props} />
      </div>
    </div>
  )
}
