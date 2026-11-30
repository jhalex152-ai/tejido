import { createClient } from '@/lib/supabase/server'
import { ActionForm } from '@/components/forms/action-form'
import { Field, cn } from '@/components/ui'
import { puedeEscribir, puedeLeer } from '@/lib/permisos'
import { convertir, costoPorLead, fmtMoneda, fmtNum, fmtPct, tasaCalificacion } from '@/lib/kpis'
import { roi } from '@/lib/flujo'
import { guardarCierre } from '../../actions-captura'
import { registrarCostoReal } from '../../actions'
import type { HitoVertical, ResultadoLeads } from '@/lib/types'
import type { TabProps } from './tipos'

/** Informe del evento y su ROI = (retorno − costo real) / costo real */
export async function Informe({ hito, u, cat, tipo }: TabProps) {
  const sb = await createClient()
  const verCostos = puedeLeer(u.rol, 'presupuesto')
  const activo = hito.estado === 'activo'
  const [{ data: c }, { data: pres }, { data: res }, { data: hv }] = await Promise.all([
    sb.from('cierres').select('*').eq('hito_id', hito.id).maybeSingle(),
    verCostos ? sb.from('presupuestos').select('*').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
    puedeLeer(u.rol, 'resultados') ? sb.from('resultados_leads').select('*').eq('hito_id', hito.id) : Promise.resolve({ data: [] }),
    sb.from('hito_verticales').select('*').eq('hito_id', hito.id).neq('rol', 'no_va'),
  ])
  const escribeInforme = puedeEscribir(u.rol, 'cierre') && activo
  const puedeCosto = ['admin', 'lider_eventos', 'datos', 'financiero'].includes(u.rol) && activo
  const aprend = (c?.aprendizajes ?? []) as string[]
  const resultados = (res ?? []) as ResultadoLeads[]
  const matriz = (hv ?? []) as HitoVertical[]
  const tasas = Object.fromEntries(cat.monedas.map((m) => [m.codigo, { cop: Number(m.cop_por_unidad), usd: Number(m.usd_por_unidad) }]))
  const costoReal = pres?.costo_real != null ? Number(pres.costo_real) : null
  const retorno = c?.retorno_valor != null ? Number(c.retorno_valor) : null
  const valorRoi = roi(retorno, costoReal)
  const costoRealCOP = costoReal != null ? convertir(costoReal, hito.moneda, 'COP', tasas) : null
  const calificadosTotal = resultados.reduce((a, r) => a + r.calif_a + r.calif_b, 0)
  const capturadosTotal = resultados.reduce((a, r) => a + r.capturados, 0)

  return (
    <div className="space-y-6">
      <section className="card-raised">
        <p className="eyebrow">Retorno de la inversión</p>
        <div className="mt-3 grid gap-4 md:grid-cols-4">
          <div><p className="text-[12px] uppercase tracking-wider text-ink-muted">ROI</p>
            <p className={cn('text-4xl font-bold tracking-tight', valorRoi == null ? 'text-ink-muted' : valorRoi >= 0 ? 'text-sem-green' : 'text-sem-red')}>{valorRoi == null ? '—' : `${valorRoi >= 0 ? '+' : ''}${Math.round(valorRoi * 100)}%`}</p></div>
          {verCostos && <div><p className="text-[12px] uppercase tracking-wider text-ink-muted">Costo real</p><p className="text-2xl font-bold tracking-tight">{costoReal != null ? fmtMoneda(costoReal, hito.moneda) : '—'}</p></div>}
          <div><p className="text-[12px] uppercase tracking-wider text-ink-muted">Retorno atribuido</p><p className="text-2xl font-bold tracking-tight">{retorno != null ? fmtMoneda(retorno, hito.moneda) : '—'}</p></div>
          <div><p className="text-[12px] uppercase tracking-wider text-ink-muted">Asistencia real</p><p className="text-2xl font-bold tracking-tight">{hito.asistentes_reales != null ? fmtNum(hito.asistentes_reales) : '—'}</p>
            {hito.capacidad && <p className="text-[12px] text-ink-muted">de {fmtNum(hito.capacidad)} de capacidad</p>}</div>
        </div>
        <p className="mt-3 text-[12px] text-ink-faint">ROI = (retorno atribuido − costo real) ÷ costo real. El retorno es el valor de negocio que se atribuye al evento (contratos, ventas, alianzas).</p>
      </section>

      {tipo.usa_captura && (
        <section className="card overflow-x-auto">
          <h2 className="mb-1 text-lg">Leads reales por vertical</h2>
          <p className="mb-4 text-[13px] text-ink-muted">Se mide por leads, no por aforo: {capturadosTotal > 0 ? `${fmtNum(capturadosTotal)} capturados, ${fmtNum(calificadosTotal)} calificados.` : 'Datos carga las cifras del CRM desde la pestaña Captura.'}</p>
          <table className="w-full min-w-[640px] text-left">
            <thead><tr><th className="th">Vertical</th><th className="th">Meta</th><th className="th">Capturados</th><th className="th">Calificados</th><th className="th">Calificación</th><th className="th">Registros</th><th className="th">Activos 30 d</th><th className="th">Costo / lead calif.</th></tr></thead>
            <tbody className="divide-y divide-line">
              {matriz.map((m) => {
                const v = cat.verticales.find((x) => x.id === m.vertical_id)
                const r = resultados.find((x) => x.vertical_id === m.vertical_id)
                const cal = r ? r.calif_a + r.calif_b : 0
                const cpl = costoPorLead(costoRealCOP, cal, m.participacion_costo, matriz.length)
                return (
                  <tr key={m.vertical_id}>
                    <td className="td font-medium">{v?.nombre}</td><td className="td">{fmtNum(m.meta_leads)}</td>
                    <td className="td">{r ? fmtNum(r.capturados) : '—'}</td><td className="td">{r ? fmtNum(cal) : '—'}</td>
                    <td className="td">{r ? fmtPct(tasaCalificacion({ audienciaObjetivo: m.audiencia_objetivo, metaLeads: m.meta_leads, capturados: r.capturados, calificados: cal, registros: r.registros, activados: r.activados_30d })) : '—'}</td>
                    <td className="td">{r ? fmtNum(r.registros) : '—'}</td><td className="td">{r ? fmtNum(r.activados_30d) : '—'}</td>
                    <td className="td">{cpl != null ? fmtMoneda(cpl, 'COP') : '—'}</td>
                  </tr>
                )
              })}
              {matriz.length === 0 && <tr><td colSpan={8} className="td text-ink-muted">Sin verticales presentes.</td></tr>}
            </tbody>
          </table>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-6">
          {verCostos && (
            <div>
              <h2 className="mb-1 text-lg">Costo real</h2>
              <p className="mb-3 text-[13px] text-ink-muted">Lo registran Financiero o Datos con el cierre de cuentas del evento.</p>
              <fieldset disabled={!puedeCosto}>
                <ActionForm action={registrarCostoReal.bind(null, hito.id)} submit={puedeCosto ? 'Guardar costo real' : null} outline>
                  <Field label={`Costo real del evento (${hito.moneda})`} htmlFor="cr-real"><input id="cr-real" inputMode="decimal" name="costo_real" defaultValue={pres?.costo_real ?? ''} className="field" /></Field>
                </ActionForm>
              </fieldset>
            </div>
          )}
          <div>
            <h2 className="mb-1 text-lg">Retorno y aprendizajes</h2>
            <p className="mb-3 text-[13px] text-ink-muted">Obligatorios para cerrar: el retorno atribuido (puede ser 0) y 3 aprendizajes.</p>
            <fieldset disabled={!escribeInforme}>
              <ActionForm action={guardarCierre.bind(null, hito.id)} autosave>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label={`Retorno atribuido (${hito.moneda})`} htmlFor="ret-v"><input id="ret-v" inputMode="decimal" name="retorno_valor" defaultValue={c?.retorno_valor ?? ''} className="field" /></Field>
                  <Field label="De dónde sale ese valor" htmlFor="ret-n"><input id="ret-n" name="retorno_notas" defaultValue={c?.retorno_notas ?? ''} className="field" placeholder="Contratos, ventas, alianzas…" /></Field>
                </div>
                {[1, 2, 3].map((n) => <Field key={n} label={`Aprendizaje ${n}`} htmlFor={`ap-${n}`}><textarea id={`ap-${n}`} name={`aprendizaje_${n}`} rows={2} defaultValue={aprend[n - 1] ?? ''} className="field" /></Field>)}
                <Field label="Notas del informe" htmlFor="ap-notas"><textarea id="ap-notas" name="notas" rows={2} defaultValue={c?.notas ?? ''} className="field" /></Field>
              </ActionForm>
            </fieldset>
          </div>
        </section>
        <section className="card h-fit">
          <h2 className="mb-2 text-lg">Qué falta para cerrar</h2>
          <ul className="space-y-1.5 text-[14px] text-ink-soft">
            <li>{hito.asistentes_reales != null ? '✓' : '○'} Asistencia real (pestaña Solicitud)</li>
            <li>{costoReal != null ? '✓' : '○'} Costo real</li>
            <li>{retorno != null ? '✓' : '○'} Retorno atribuido</li>
            {tipo.usa_captura && <li>{matriz.every((m) => resultados.some((r) => r.vertical_id === m.vertical_id)) && matriz.length > 0 ? '✓' : '○'} Resultados del CRM por vertical (pestaña Captura)</li>}
            <li>{aprend.filter((a) => a.trim()).length >= 3 ? '✓' : '○'} Tres aprendizajes</li>
          </ul>
        </section>
      </div>
    </div>
  )
}
