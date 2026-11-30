import { ETAPAS_FLUJO } from './constants'
import type { HitoEtapa } from './types'

export type PasoEstado = 'hecho' | 'actual' | 'pendiente'

/** Las 8 etapas del flujo con su estado, para la barra de progreso */
export function pasosFlujo(etapas: HitoEtapa[] = [], etapaActual?: number): { id: number; nombre: string; corto: string; estado: PasoEstado }[] {
  return ETAPAS_FLUJO.map((e) => {
    const he = etapas.find((x) => x.etapa_id === e.id)
    const estado: PasoEstado = he?.estado === 'aprobada' ? 'hecho' : he?.estado === 'abierta' || e.id === etapaActual ? 'actual' : 'pendiente'
    return { id: e.id, nombre: e.nombre, corto: e.corto, estado }
  })
}

/** Porcentaje de avance: etapas aprobadas sobre 8 */
export const avance = (etapas: HitoEtapa[] = []) => Math.round((etapas.filter((e) => e.estado === 'aprobada').length / ETAPAS_FLUJO.length) * 100)
