import { createClient } from '@/lib/supabase/server'
import { ActionForm, ActionButton } from '@/components/forms/action-form'
import { puedeEscribir } from '@/lib/permisos'
import { guardarVertical, quitarVertical } from '../../actions'
import type { HitoVertical } from '@/lib/types'
import type { TabProps } from './tipos'

const ROL = { protagonista: 'Protagonista', presente: 'Presente', no_va: 'No va' } as const

/** Matriz de verticales de Dropi para el evento: pertinencia + importancia → rol sugerido, que el líder confirma */
export async function MatrizVerticales({ hito, u, cat }: Pick<TabProps, 'hito' | 'u' | 'cat'>) {
  const sb = await createClient()
  const puede = puedeEscribir(u.rol, 'evaluacion') && hito.estado === 'activo'
  const { data: hv } = await sb.from('hito_verticales').select('*').eq('hito_id', hito.id)
  const matriz = (hv ?? []) as HitoVertical[]

  return (
    <section className="card">
      <h2 className="text-lg">Verticales de Dropi en este evento</h2>
      <p className="mb-4 max-w-3xl text-[13px] text-ink-muted">
        Pertinencia (¿está su público ahí?) + importancia (¿qué tanto le sirve hoy?): <b>≥ 8 Protagonista</b>, <b>5–7 Presente</b>, <b>≤ 4 No va</b>. Es una sugerencia: el líder de eventos confirma.
        Las verticales Protagonista o Presente necesitan audiencia objetivo, meta de leads y, después, su plan de captura.
      </p>
      <div className="space-y-3">
        {cat.verticales.map((v) => {
          const fila = matriz.find((m) => m.vertical_id === v.id)
          return (
            <fieldset key={v.id} disabled={!puede} className="rounded-field border border-line p-3">
              <ActionForm action={guardarVertical.bind(null, hito.id)} submit={puede ? (fila ? 'Actualizar' : 'Incluir en la matriz') : null} outline>
                <input type="hidden" name="vertical_id" value={v.id} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{v.nombre}</h3>
                  {fila && <span className={`chip${fila.rol === 'protagonista' ? '-brand' : ''}`}>{ROL[fila.rol]}{fila.rol_confirmado ? ' · confirmado' : ' · sugerido'}</span>}
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
                  <div><label className="label" htmlFor={`p-${v.id}`}>Pertinencia</label><select id={`p-${v.id}`} name="pertinencia" defaultValue={fila?.pertinencia ?? 3} className="field">{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></div>
                  <div><label className="label" htmlFor={`i-${v.id}`}>Importancia</label><select id={`i-${v.id}`} name="importancia" defaultValue={fila?.importancia ?? 3} className="field">{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></div>
                  <div><label className="label" htmlFor={`a-${v.id}`}>Audiencia objetivo</label><input id={`a-${v.id}`} inputMode="numeric" name="audiencia_objetivo" defaultValue={fila?.audiencia_objetivo ?? ''} className="field" placeholder="2.000" /></div>
                  <div><label className="label" htmlFor={`m-${v.id}`}>Meta de leads calif.</label><input id={`m-${v.id}`} inputMode="numeric" name="meta_leads" defaultValue={fila?.meta_leads ?? ''} className="field" placeholder="150" /></div>
                  <div><label className="label" htmlFor={`c-${v.id}`}>% del costo</label><input id={`c-${v.id}`} inputMode="decimal" name="participacion_costo" defaultValue={fila?.participacion_costo != null ? fila.participacion_costo * 100 : ''} className="field" placeholder="auto" /></div>
                  <div className="flex flex-col justify-end gap-1">
                    <label className="flex min-h-[44px] items-center gap-2 text-[13px]"><input type="checkbox" name="rol_confirmado" defaultChecked={fila?.rol_confirmado} className="h-5 w-5 accent-[#FF6F20]" />Confirmo el rol</label>
                  </div>
                </div>
                <div className="max-w-xs"><label className="label" htmlFor={`r-${v.id}`}>Rol (si lo confirmas, puedes ajustarlo)</label>
                  <select id={`r-${v.id}`} name="rol" defaultValue={fila?.rol ?? ''} className="field"><option value="">Usar el sugerido</option>{Object.entries(ROL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              </ActionForm>
              {fila && puede && <div className="mt-2"><ActionButton action={quitarVertical.bind(null, hito.id, v.id)} confirmar={`¿Quitar ${v.nombre} de la matriz?`} className="text-[12px] text-ink-muted underline">Quitar de la matriz</ActionButton></div>}
            </fieldset>
          )
        })}
      </div>
    </section>
  )
}
