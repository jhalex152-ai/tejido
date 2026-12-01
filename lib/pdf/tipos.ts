import type { Hito } from '@/lib/types'

export type TipoDocumento = 'revision' | 'ficha' | 'aprobacion'

export const DOCUMENTOS: Record<TipoDocumento, { etiqueta: string; titulo: string; archivo: string }> = {
  revision: { etiqueta: 'Documento de revisión', titulo: 'Documento de revisión', archivo: 'Revision' },
  ficha: { etiqueta: 'Ficha del evento', titulo: 'Ficha del evento', archivo: 'Ficha' },
  aprobacion: { etiqueta: 'Ficha aprobada', titulo: 'Ficha aprobada del evento', archivo: 'Ficha-aprobada' },
}

/** Cada documento existe desde la etapa que lo produce: revisión (etapa 2+), ficha (etapa 3+) y ficha aprobada (cuando el evento se aprobó) */
export function disponible(h: Pick<Hito, 'etapa_id' | 'aprobado_en'>, tipo: TipoDocumento): boolean {
  if (tipo === 'revision') return h.etapa_id >= 1
  if (tipo === 'ficha') return h.etapa_id >= 2
  return h.aprobado_en != null
}
