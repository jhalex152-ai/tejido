import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireStaff } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { getCatalogos } from '@/lib/data'
import { PageHeader, cn } from '@/components/ui'
import { EmbudoChart } from '@/components/charts/embudo'
import { verTablero } from '@/lib/permisos'
import { limitesTrimestre, trimestreActual } from '@/lib/fechas'
import { convertir, cumplimientoMeta, fmtMoneda, fmtNum, fmtPct, semaforoMeta, tasaCalificacion, tasaCaptura, activacion } from '@/lib/kpis'
import type { HitoEtapa, HitoVertical, ResultadoLeads, TipoHito } from '@/lib/types'

const SEM = { verde: 'text-sem-green', ambar: 'text-sem-amber', rojo: 'text-sem-red' } as const
const SEMBG = { verde: 'bg-sem-green', ambar: 'bg-sem-amber', rojo: 'bg-sem-red' } as const

interface HitoT { id: string; nombre: string; tipo: TipoHito; eje_id: number; fecha_inicio: string; fecha_fin: string; estado: string; moneda: string; asistentes_reales: number | null
  etapa_id: number; solicitado_en: string | null; aprobado_en: string | null; devuelta_motivo: string | null
  hito_etapas: HitoEtapa[]; hito_paises: { pais_codigo: string }[] }

function Tile({ k, v, nota, color }: { k: string; v: string; nota?: string; color?: keyof typeof SEM | null }) {
  return (
    <div className="card-raised">
      <p className="eyebrow">{k}</p>
      <p className={cn('mt-1 text-3xl font-bold tracking-tight', color && SEM[color])}>{v}</p>
      {nota && <p className="mt-1 text-[12px] text-ink-muted">{nota}</p>}
    </div>
  )
}

export default async function Tablero({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireStaff()
  if (!verTablero(u.rol)) redirect('/inicio')
  const { q: qp } = await searchParams
  const q = qp && /^\d{4}-Q[1-4]$/.test(qp) ? qp : trimestreActual()
  const { ini, fin } = limitesTrimestre(q)
  const sb = await createClient()
  const cat = await getCatalogos()

  const { data: h } = await sb.from('hitos').select('id,nombre,tipo,eje_id,fecha_inicio,fecha_fin,estado,moneda,asistentes_reales,etapa_id,solicitado_en,aprobado_en,devuelta_motivo,hito_etapas(etapa_id,estado,forzada,vence_en,aprobada_en),hito_paises(pais_codigo)')
    .lte('fecha_inicio', fin).gte('fecha_fin', ini).neq('estado', 'descartado')
  const hitos = (h ?? []) as unknown as HitoT[]
  const ids = hitos.map((x) => x.id)
  const [{ data: hv }, { data: rl }, { data: pr }, { data: pub }, { data: pl }, { data: metas }, { data: soc }, { data: ci }] = await Promise.all([
    sb.from('hito_verticales').select('*').in('hito_id', ids).neq('rol', 'no_va'),
    sb.from('resultados_leads').select('*').in('hito_id', ids),
    sb.from('presupuestos').select('hito_id,costo_estimado,viaticos,costo_real').in('hito_id', ids),
    sb.from('publicaciones').select('hito_id,tipo,fecha,competidores').in('hito_id', ids).order('fecha'),
    sb.from('planes_captura').select('hito_id,vertical_id,aprobado').in('hito_id', ids),
    sb.from('kpi_metas').select('*').eq('trimestre', q),
    sb.from('acciones_sociales').select('hito_id,aliado_id,beneficiarios').in('hito_id', ids),
    sb.from('cierres').select('hito_id,retorno_valor,cerrado_en').in('hito_id', ids),
  ])
  const matriz = (hv ?? []) as HitoVertical[]
  const resultados = (rl ?? []) as ResultadoLeads[]
  const costoDe = new Map((pr ?? []).map((p) => [p.hito_id, p.costo_real as number | null]))
  const tasas = Object.fromEntries(cat.monedas.map((m) => [m.codigo, { cop: Number(m.cop_por_unidad), usd: Number(m.usd_por_unidad) }]))

  // Por vertical: meta, calificados, tasas y costo por lead calificado (costo real repartido por participación)
  const verticales = cat.verticales.map((v) => {
    const filas = matriz.filter((m) => m.vertical_id === v.id)
    if (filas.length === 0) return null
    let aud = 0, meta = 0, cap = 0, cal = 0, reg = 0, act = 0, costo = 0, conCosto = false
    for (const m of filas) {
      aud += m.audiencia_objetivo ?? 0; meta += m.meta_leads ?? 0
      const r = resultados.find((x) => x.hito_id === m.hito_id && x.vertical_id === v.id)
      if (!r) continue
      cap += r.capturados; cal += r.calif_a + r.calif_b; reg += r.registros; act += r.activados_30d
      const hito = hitos.find((x) => x.id === m.hito_id)
      const real = costoDe.get(m.hito_id)
      if (hito && real != null) {
        const n = matriz.filter((x) => x.hito_id === m.hito_id).length
        const copReal = convertir(Number(real), hito.moneda, 'COP', tasas)
        if (copReal != null) { costo += copReal * (m.participacion_costo ?? 1 / n); conCosto = true }
      }
    }
    const emb = { audienciaObjetivo: aud || null, metaLeads: meta || null, capturados: cap, calificados: cal, registros: reg, activados: act }
    return { v, emb, meta, cpl: conCosto && cal > 0 ? costo / cal : null, cumpl: cumplimientoMeta(emb) }
  }).filter((x): x is NonNullable<typeof x> => x !== null)

  const metaTotal = verticales.reduce((a, x) => a + x.meta, 0)
  const calTotal = verticales.reduce((a, x) => a + x.emb.calificados, 0)
  const cumplTotal = metaTotal > 0 ? calTotal / metaTotal : null
  const semGlobal = semaforoMeta(cumplTotal, cat.umbrales)
  const costoTotalCOP = verticales.reduce((a, x) => a + (x.cpl ?? 0) * x.emb.calificados, 0)

  // KPIs del flujo de solicitudes
  const aprobadas = hitos.filter((x) => x.aprobado_en)
  const solicitudes = hitos.filter((x) => x.solicitado_en)
  const devueltas = hitos.filter((x) => x.devuelta_motivo).length
  const porEtapa = cat.etapas.map((e) => ({ e, n: hitos.filter((x) => x.estado === 'activo' && x.etapa_id === e.id).length }))
  const diasMedio = (() => {
    const d = aprobadas.filter((x) => x.solicitado_en).map((x) => (new Date(x.aprobado_en!).getTime() - new Date(x.solicitado_en!).getTime()) / 86400000)
    return d.length ? d.reduce((a, b) => a + b, 0) / d.length : null
  })()
  // Cumplimiento de plazos: de las etapas aprobadas con fecha límite, cuántas se aprobaron a tiempo
  const conPlazo = hitos.flatMap((x) => x.hito_etapas.filter((e) => e.estado === 'aprobada' && e.vence_en && e.aprobada_en))
  const aTiempo = conPlazo.filter((e) => new Date(e.aprobada_en!).getTime() <= new Date(e.vence_en!).getTime())
  const vencidas = hitos.filter((x) => x.estado === 'activo' && x.hito_etapas.some((e) => e.estado === 'abierta' && e.vence_en && new Date(e.vence_en).getTime() < Date.now())).length

  // ROI = (retorno − costo real) / costo real, en la moneda de cada evento convertida a COP
  const filasRoi = hitos.map((x) => {
    const c = (ci ?? []).find((y) => y.hito_id === x.id)
    const costo = costoDe.get(x.id)
    if (!c || c.retorno_valor == null || costo == null || Number(costo) <= 0) return null
    const costoCop = convertir(Number(costo), x.moneda, 'COP', tasas)
    const retCop = convertir(Number(c.retorno_valor), x.moneda, 'COP', tasas)
    if (costoCop == null || retCop == null) return null
    return { x, costoCop, retCop, roi: (retCop - costoCop) / costoCop }
  }).filter((r): r is NonNullable<typeof r> => r !== null)
  const costoRoi = filasRoi.reduce((a, r) => a + r.costoCop, 0)
  const retornoRoi = filasRoi.reduce((a, r) => a + r.retCop, 0)
  const roiGlobal = costoRoi > 0 ? (retornoRoi - costoRoi) / costoRoi : null
  const presupuestado = (pr ?? []).reduce((a, p) => {
    const h = hitos.find((x) => x.id === p.hito_id); if (!h) return a
    return a + (convertir(Number(p.costo_estimado ?? 0) + Number(p.viaticos ?? 0), h.moneda, 'COP', tasas) ?? 0)
  }, 0)

  const terminados = hitos.filter((x) => x.fecha_fin < new Date().toISOString().slice(0, 10))
  const en48 = terminados.filter((x) => { const p = (pub ?? []).find((y) => y.hito_id === x.id); return p && new Date(p.fecha).getTime() <= new Date(`${x.fecha_fin}T00:00:00-05:00`).getTime() + 3 * 86400000 })
  const eventosConVertical = hitos.filter((x) => matriz.some((m) => m.hito_id === x.id))
  const planCompleto = eventosConVertical.filter((x) => matriz.filter((m) => m.hito_id === x.id).every((m) => (pl ?? []).some((p) => p.hito_id === x.id && p.vertical_id === m.vertical_id && p.aprobado)))
  const ganadas = (pub ?? []).filter((p) => p.tipo === 'ganado').length

  const porEje = cat.ejes.map((e) => ({ e, n: hitos.filter((x) => x.eje_id === e.id).length }))
  const activaciones = resultados.filter((r) => hitos.find((x) => x.id === r.hito_id)?.eje_id === 1).reduce((a, r) => a + r.activados_30d, 0)
  const alianzas = (soc ?? []).filter((s) => s.aliado_id).length
  const beneficiarios = (soc ?? []).reduce((a, s) => a + (s.beneficiarios ?? 0), 0)
  const porPais = cat.paises.map((p) => ({ p, n: hitos.filter((x) => x.hito_paises.some((y) => y.pais_codigo === p.codigo)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)

  const [y, n] = q.split('-Q').map(Number) as [number, number]
  const prev = n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`, next = n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`

  return (
    <>
      <PageHeader eyebrow="Tablero del área" title="Eventos, leads y ROI">
        <Link href={`/tablero?q=${prev}`} className="btn-outline" aria-label="Trimestre anterior">←</Link>
        <span className="min-w-20 text-center font-semibold">{q.replace('-', ' ')}</span>
        <Link href={`/tablero?q=${next}`} className="btn-outline" aria-label="Trimestre siguiente">→</Link>
      </PageHeader>

      <section className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-5">
        <div className="card-raised col-span-2 xl:col-span-1">
          <p className="eyebrow">Semáforo trimestral</p>
          <div className="mt-2 flex items-center gap-3"><span className={cn('h-5 w-5 rounded-full', semGlobal ? SEMBG[semGlobal] : 'bg-ink-off')} /><p className={cn('text-3xl font-bold tracking-tight', semGlobal && SEM[semGlobal])}>{fmtPct(cumplTotal)}</p></div>
          <p className="mt-1 text-[12px] text-ink-muted">de la meta de leads calificados · verde ≥ {cat.umbrales.verde}%, ámbar ≥ {cat.umbrales.ambar}%</p>
        </div>
        <Tile k="Leads calificados" v={fmtNum(calTotal)} nota={`meta ${fmtNum(metaTotal)}`} />
        <Tile k="Costo / lead calificado" v={calTotal > 0 && costoTotalCOP > 0 ? fmtMoneda(costoTotalCOP / calTotal, 'COP') : '—'} nota="costo real repartido por vertical" />
        <Tile k="Solicitudes del trimestre" v={String(hitos.length)} nota={`${aprobadas.length} aprobadas · ${devueltas} devueltas`} />
        <Tile k="Amplificación ≤ 48 h" v={terminados.length ? fmtPct(en48.length / terminados.length) : '—'} nota={`meta ≥ 90% · ${en48.length}/${terminados.length} eventos terminados`} />
      </section>

      <section className="mb-8 grid gap-6 2xl:grid-cols-2">
        <div className="card">
          <h2 className="mb-1 text-lg">Embudo por vertical</h2>
          <p className="mb-3 text-[13px] text-ink-muted">Capturados → calificados (A+B) → registros en Dropi → activos a 30 días.</p>
          <EmbudoChart data={verticales.filter((x) => x.emb.capturados > 0).map((x) => ({ vertical: x.v.nombre, Capturados: x.emb.capturados, Calificados: x.emb.calificados, Registros: x.emb.registros, 'Activos a 30 d': x.emb.activados }))} />
        </div>
        <div className="card overflow-x-auto">
          <h2 className="mb-3 text-lg">Cumplimiento por vertical</h2>
          <table className="w-full min-w-[520px] text-left">
            <thead><tr><th className="th">Vertical</th><th className="th">Meta</th><th className="th">Calif.</th><th className="th">Meta %</th><th className="th">Captura</th><th className="th">Calificación</th><th className="th">Activación</th><th className="th">Costo/lead</th></tr></thead>
            <tbody className="divide-y divide-line">
              {verticales.map(({ v, emb, meta, cpl, cumpl }) => {
                const s = semaforoMeta(cumpl, cat.umbrales)
                return (<tr key={v.id}><td className="td font-medium">{v.nombre}</td><td className="td">{fmtNum(meta)}</td><td className="td">{fmtNum(emb.calificados)}</td>
                  <td className={cn('td font-semibold', s && SEM[s])}>{fmtPct(cumpl)}</td><td className="td">{fmtPct(tasaCaptura(emb))}</td><td className="td">{fmtPct(tasaCalificacion(emb))}</td><td className="td">{fmtPct(activacion(emb))}</td><td className="td">{cpl != null ? fmtMoneda(cpl, 'COP') : '—'}</td></tr>)
              })}
              {verticales.length === 0 && <tr><td colSpan={8} className="td text-ink-muted">Aún no hay verticales presentes en los eventos de este trimestre.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <h2 className="mb-3 text-lg">Flujo de solicitudes</h2>
      <section className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile k="Aprobadas" v={solicitudes.length ? fmtPct(aprobadas.length / solicitudes.length) : '—'} nota={`${aprobadas.length} de ${solicitudes.length} solicitudes enviadas`} />
        <Tile k="Días de solicitud a aprobación" v={diasMedio != null ? diasMedio.toFixed(1) : '—'} nota="promedio de las aprobadas" />
        <Tile k="Etapas a tiempo" v={conPlazo.length ? fmtPct(aTiempo.length / conPlazo.length) : '—'} nota={`${aTiempo.length}/${conPlazo.length} aprobadas dentro del plazo · ${vencidas} vencidas hoy`} color={conPlazo.length ? semaforoMeta(aTiempo.length / conPlazo.length, cat.umbrales) : null} />
        <Tile k="ROI del trimestre" v={roiGlobal != null ? fmtPct(roiGlobal) : '—'} nota={filasRoi.length ? `${filasRoi.length} informes con retorno · costo ${fmtMoneda(costoRoi, 'COP')}` : 'aún sin informes con retorno y costo real'} color={roiGlobal == null ? null : roiGlobal >= 0 ? 'verde' : 'rojo'} />
      </section>
      <section className="card mb-8">
        <h3 className="mb-3 text-[15px] font-semibold">Solicitudes activas por etapa</h3>
        <ul className="grid gap-2 md:grid-cols-4">
          {porEtapa.map(({ e, n: c }) => <li key={e.id} className="flex justify-between rounded-field border border-line px-3 py-2 text-[14px]"><span className="text-ink-muted">{e.orden}. {e.nombre}</span><b>{c}</b></li>)}
        </ul>
        {filasRoi.length > 0 && (
          <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[480px] text-left">
            <thead><tr><th className="th">Evento</th><th className="th">Costo real</th><th className="th">Retorno</th><th className="th">ROI</th></tr></thead>
            <tbody className="divide-y divide-line">{filasRoi.map((r) => (
              <tr key={r.x.id}><td className="td font-medium"><Link href={`/hitos/${r.x.id}`} className="hover:text-brand-light">{r.x.nombre}</Link></td><td className="td">{fmtMoneda(r.costoCop, 'COP')}</td><td className="td">{fmtMoneda(r.retCop, 'COP')}</td>
                <td className={cn('td font-semibold', r.roi >= 0 ? SEM.verde : SEM.rojo)}>{fmtPct(r.roi)}</td></tr>))}</tbody></table></div>
        )}
        <p className="mt-3 text-[12px] text-ink-faint">Presupuestado (ficha + viáticos): {fmtMoneda(presupuestado, 'COP')}. ROI = (retorno − costo real) ÷ costo real.</p>
      </section>

      <h2 className="mb-3 text-lg">Resultados</h2>
      <section className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile k="Captura planeada" v={eventosConVertical.length ? fmtPct(planCompleto.length / eventosConVertical.length) : '—'} nota="eventos con plan de captura completo" />
        <Tile k="Activaciones desde eventos" v={fmtNum(activaciones)} nota="eje e-commerce, a 30 días" />
        <Tile k="Menciones ganadas" v={String(ganadas)} nota="publicaciones tipo ganado" />
        <Tile k="Social" v={`${alianzas} · ${fmtNum(beneficiarios)}`} nota="alianzas RSE · beneficiarios" />
      </section>

      <section className="mb-8 grid gap-6 xl:grid-cols-2">
        <div className="card"><h2 className="mb-3 text-lg">Solicitudes por eje</h2>
          <ul className="space-y-2">{porEje.map(({ e, n: c }) => (
            <li key={e.id} className="flex items-center gap-3 text-[14px]"><span className="w-40 shrink-0">{e.nombre}</span>
              <span className="h-2.5 rounded-full" style={{ width: `${Math.max(c * 14, c ? 14 : 0)}px`, background: e.color }} /><b>{c}</b></li>))}</ul></div>
        <div className="card"><h2 className="mb-3 text-lg">Solicitudes por país</h2>
          {porPais.length === 0 ? <p className="text-ink-muted">Sin solicitudes en el trimestre.</p> : <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[14px]">{porPais.map(({ p, n: c }) => <li key={p.codigo} className="flex justify-between"><span>{p.nombre}</span><b>{c}</b></li>)}</ul>}
          <Link href={`/paises?q=${q}`} className="mt-3 inline-block text-[13px] text-brand-light underline">Ver presencia frente a la prioridad</Link></div>
      </section>

      {(metas ?? []).length > 0 && (
        <section className="card mb-8"><h2 className="mb-3 text-lg">Metas del trimestre {q}</h2>
          <ul className="grid gap-2 md:grid-cols-2">{metas!.map((m) => <li key={m.id} className="flex justify-between rounded-field border border-line px-3 py-2 text-[14px]"><span className="text-ink-muted">{m.nivel} · {m.clave}</span><b>{fmtNum(m.meta)}</b></li>)}</ul></section>
      )}
      <p className="text-[12px] text-ink-faint">Costos convertidos con las tasas de Admin → Monedas (referenciales). Las verticales sin resultados cargados no entran en las tasas.</p>
    </>
  )
}
