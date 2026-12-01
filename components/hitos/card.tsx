import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { EjeChip, SemaforoDot, cn } from '@/components/ui'
import { rangoFechas } from '@/lib/fechas'
import { pasosFlujo } from '@/lib/progreso'
import { NOMBRE_ETAPA } from '@/lib/constants'
import type { Eje, Hito } from '@/lib/types'

export function Progreso({ hito }: { hito: Pick<Hito, 'hito_etapas' | 'etapa_id'> }) {
  const pasos = pasosFlujo(hito.hito_etapas, hito.etapa_id)
  return (
    <ol className="flex items-center gap-1" aria-label={`Progreso: etapa ${hito.etapa_id + 1} de 8`}>
      {pasos.map((p) => (
        <li key={p.id} title={`${p.nombre}: ${p.estado === 'hecho' ? 'aprobada' : p.estado === 'actual' ? 'en curso' : 'pendiente'}`}
          className={cn('h-1.5 w-4 rounded-full', p.estado === 'hecho' && 'bg-brand-gradient', p.estado === 'actual' && 'bg-brand shadow-glow', p.estado === 'pendiente' && 'bg-line-strong')}>
          <span className="sr-only">{p.nombre}: {p.estado}</span>
        </li>
      ))}
    </ol>
  )
}

export function HitoCard({ hito, ejes, compacto = false, ocultarEje = false }: { hito: Hito; ejes: Eje[]; compacto?: boolean; ocultarEje?: boolean }) {
  const eje = ejes.find((e) => e.id === hito.eje_id)
  const paises = [...(hito.hito_paises ?? [])].sort((a, b) => Number(b.principal) - Number(a.principal))
  return (
    <Link href={`/hitos/${hito.id}`}
      className="block rounded-box border border-line bg-surface p-4 transition hover:border-brand focus-visible:border-brand">
      <div className="mb-2 flex items-start justify-between gap-2">
        <h3 className="text-[15px] font-semibold leading-snug tracking-tight">{hito.nombre}</h3>
        <SemaforoDot valor={hito.semaforo} />
      </div>
      <p className="text-[13px] text-ink-muted">
        {rangoFechas(hito.fecha_inicio, hito.fecha_fin)}{hito.fecha_por_confirmar && ' · por confirmar'}
      </p>
      {!compacto && (hito.ciudad || hito.venue) && (
        <p className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-muted"><MapPin size={12} />{[hito.ciudad, hito.venue].filter(Boolean).join(' · ')}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {paises.map((p) => <span key={p.pais_codigo} className={cn('chip', p.principal && 'border-brand/60 text-ink')}>{p.pais_codigo}</span>)}
        {eje && !ocultarEje && <EjeChip nombre={eje.nombre} color={eje.color} />}
        {hito.estado !== 'activo' && <span className="chip">{hito.estado === 'en_pausa' ? 'En pausa' : hito.estado === 'cerrado' ? 'Cerrado' : 'Descartado'}</span>}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[12px] font-medium text-brand-light">{NOMBRE_ETAPA[hito.etapa_id]}</span>
        <Progreso hito={hito} />
      </div>
    </Link>
  )
}
