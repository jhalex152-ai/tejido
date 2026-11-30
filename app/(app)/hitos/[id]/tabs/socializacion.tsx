import { Check, Clock } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { ActionForm, ActionButton } from '@/components/forms/action-form'
import { Field } from '@/components/ui'
import { fechaCorta } from '@/lib/fechas'
import { fmtMoneda } from '@/lib/kpis'
import { esExterno, puedeEscribir, puedeLeer } from '@/lib/permisos'
import { agregarAsistente, borrarAsistente, darVistoBueno, guardarSocializacion } from '../../actions'
import { Cronograma } from './cronograma'
import type { TabProps } from './tipos'

const VISTOS = [
  ['financiero', 'Financiero', 'Presupuesto y viáticos'],
  ['solicitante', 'Solicitante', 'Personas, fechas y alcance'],
  ['pr', 'PR (Eventos)', 'Concepto y cronograma'],
] as const

export async function Socializacion({ hito, u, cat }: TabProps) {
  const sb = await createClient()
  const verPres = puedeLeer(u.rol, 'presupuesto')
  const [{ data: so }, { data: personas }, { data: pres }] = await Promise.all([
    sb.from('socializaciones').select('*').eq('hito_id', hito.id).maybeSingle(),
    sb.from('asistentes_evento').select('*').eq('hito_id', hito.id).order('nombre'),
    verPres ? sb.from('presupuestos').select('viaticos,presupuesto_total').eq('hito_id', hito.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const enSoc = hito.etapa_id === 3 && hito.estado === 'activo'
  const puedeReunion = puedeEscribir(u.rol, 'socializacion', hito.etapa_id) && hito.estado === 'activo'
  const puedeVisto = (a: string) => enSoc && (u.rol === 'admin' || (a === 'financiero' && u.rol === 'financiero') || (a === 'solicitante' && esExterno(u.rol)) || (a === 'pr' && u.rol === 'lider_eventos'))
  const totalViaticos = (personas ?? []).reduce((a, p) => a + Number(p.viaticos), 0)

  return (
    <div className="space-y-6">
      <section className="card">
        <h2 className="mb-1 text-lg">Reunión de socialización</h2>
        <p className="mb-4 max-w-3xl text-[13px] text-ink-muted">Financiero, el solicitante y PR revisan la ficha un día hábil después de tenerla. De aquí salen las personas que van, sus viáticos y el cronograma.</p>
        <fieldset disabled={!(puedeEscribir(u.rol, 'socializacion') && enSoc)}>
          <ActionForm action={guardarSocializacion.bind(null, hito.id)} autosave>
            <div className="grid gap-4 md:grid-cols-[220px_1fr]">
              <Field label="Fecha de la reunión" htmlFor="so-f"><input id="so-f" type="date" name="fecha_reunion" defaultValue={so?.fecha_reunion ?? ''} className="field" /></Field>
              <Field label="Acta o acuerdos" htmlFor="so-a"><textarea id="so-a" name="acta" rows={2} defaultValue={so?.acta ?? ''} className="field" /></Field>
            </div>
          </ActionForm>
        </fieldset>
        <h3 className="eyebrow mb-3 mt-6">Vistos buenos</h3>
        <ul className="grid gap-3 md:grid-cols-3">
          {VISTOS.map(([k, nombre, detalle]) => {
            const ok = so?.[`ok_${k}`] as boolean | undefined
            const cuando = so?.[`ok_${k}_en`] as string | null | undefined
            return (
              <li key={k} className={`rounded-box border p-4 ${ok ? 'border-sem-green/50 bg-sem-green/5' : 'border-line'}`}>
                <p className="flex items-center gap-2 font-semibold">{ok ? <Check size={16} className="text-sem-green" /> : <Clock size={16} className="text-ink-muted" />}{nombre}</p>
                <p className="text-[12px] text-ink-muted">{detalle}</p>
                <p className="mt-1 text-[12px]">{ok ? <span className="text-sem-green">Listo{cuando ? ` · ${fechaCorta(cuando)}` : ''}</span> : 'Pendiente'}</p>
                {puedeVisto(k) && (
                  <div className="mt-2"><ActionButton action={darVistoBueno.bind(null, hito.id, k, !ok)} className={ok ? 'btn-outline !min-h-[40px] text-[13px]' : 'btn-primary !min-h-[40px] text-[13px]'}>{ok ? 'Retirar visto bueno' : 'Dar visto bueno'}</ActionButton></div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg">Personas que van al evento</h2>
          <p className="text-[13px] text-ink-muted">
            {(personas ?? []).length} personas · viáticos {fmtMoneda(totalViaticos, hito.moneda)}
            {verPres && pres?.viaticos != null && <> de {fmtMoneda(Number(pres.viaticos), hito.moneda)} presupuestados{totalViaticos > Number(pres.viaticos) && <b className="ml-1 text-sem-amber">(se pasa del presupuesto)</b>}</>}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead><tr><th className="th">Nombre</th><th className="th">Cargo</th><th className="th">Área</th><th className="th">Función</th><th className="th">Viáticos</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">
              {(personas ?? []).map((p) => (
                <tr key={p.id}><td className="td font-medium">{p.nombre}</td><td className="td">{p.cargo}</td><td className="td">{p.area}</td><td className="td">{p.funcion}</td><td className="td">{fmtMoneda(Number(p.viaticos), p.moneda)}</td>
                  <td className="td">{puedeReunion && <ActionButton action={borrarAsistente.bind(null, hito.id, p.id)} className="text-[12px] text-ink-muted underline">Quitar</ActionButton>}</td></tr>
              ))}
              {(personas ?? []).length === 0 && <tr><td colSpan={6} className="td text-ink-muted">Aún no hay personas. Agrega a quienes viajan o atienden el evento.</td></tr>}
            </tbody>
          </table>
        </div>
        {puedeReunion && (
          <ActionForm action={agregarAsistente.bind(null, hito.id)} submit="Agregar persona" outline reset className="mt-4">
            <div className="grid gap-2 md:grid-cols-[1.4fr_1fr_1fr_1fr_130px_90px]">
              <input name="nombre" required aria-label="Nombre" placeholder="Nombre" className="field" />
              <input name="cargo" aria-label="Cargo" placeholder="Cargo" className="field" />
              <input name="area" aria-label="Área" placeholder="Área" className="field" />
              <input name="funcion" aria-label="Función en el evento" placeholder="Función" className="field" />
              <input name="viaticos" inputMode="decimal" aria-label="Viáticos" placeholder="Viáticos" className="field" />
              <select name="moneda" aria-label="Moneda" defaultValue={hito.moneda} className="field">{cat.monedas.map((m) => <option key={m.codigo}>{m.codigo}</option>)}</select>
            </div>
          </ActionForm>
        )}
      </section>

      <Cronograma hito={hito} u={u} />
    </div>
  )
}
