import { createClient } from '@/lib/supabase/server'
import { ActionForm, ActionButton, CheckAuto } from '@/components/forms/action-form'
import { puedeEscribir } from '@/lib/permisos'
import { fechaCorta } from '@/lib/fechas'
import { hoyBogota } from '@/lib/flujo'
import { actualizarCronograma, agregarCronograma, borrarCronograma } from '../../actions'
import type { TabProps } from './tipos'

/** Cronograma de fechas del evento: lo arma la socialización y lo siguen Eventos y el solicitante en la operación */
export async function Cronograma({ hito, u, titulo = 'Cronograma de fechas' }: Pick<TabProps, 'hito' | 'u'> & { titulo?: string }) {
  const sb = await createClient()
  const { data } = await sb.from('cronograma_items').select('*').eq('hito_id', hito.id).order('fecha')
  const items = data ?? []
  const puede = puedeEscribir(u.rol, 'cronograma', hito.etapa_id) && hito.estado === 'activo'
  const hoy = hoyBogota()
  return (
    <section className="card">
      <h2 className="mb-1 text-lg">{titulo}</h2>
      <p className="mb-3 text-[13px] text-ink-muted">Cada actividad con su fecha y responsable. Para pasar a la realización, las que ya vencieron deben estar completas.</p>
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2 py-1">
            <fieldset disabled={!puede} className="min-w-0 flex-1">
              <CheckAuto action={actualizarCronograma.bind(null, hito.id, i.id)} defecto={i.completo}
                label={<>{i.actividad}<span className={`ml-2 text-[12px] ${!i.completo && i.fecha <= hoy ? 'text-sem-amber' : 'text-ink-muted'}`}>{fechaCorta(i.fecha)}{i.responsable ? ` · ${i.responsable}` : ''}{!i.completo && i.fecha <= hoy ? ' · vencida' : ''}</span></>} />
            </fieldset>
            {puede && <ActionButton action={borrarCronograma.bind(null, hito.id, i.id)} className="px-2 text-[12px] text-ink-muted underline">Quitar</ActionButton>}
          </li>
        ))}
        {items.length === 0 && <li className="py-3 text-[14px] text-ink-muted">Aún no hay actividades. Agrega la primera.</li>}
      </ul>
      {puede && (
        <ActionForm action={agregarCronograma.bind(null, hito.id)} submit="Agregar actividad" outline reset className="mt-4">
          <div className="grid gap-2 md:grid-cols-[1fr_170px_1fr]">
            <input name="actividad" required aria-label="Actividad" placeholder="Ej: Montaje del stand" className="field" />
            <input name="fecha" type="date" required aria-label="Fecha" className="field" />
            <input name="responsable" aria-label="Responsable" placeholder="Responsable" className="field" />
          </div>
        </ActionForm>
      )}
    </section>
  )
}
