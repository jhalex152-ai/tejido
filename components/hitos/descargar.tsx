import { FileDown } from 'lucide-react'
import { DOCUMENTOS, disponible, type TipoDocumento } from '@/lib/pdf/tipos'
import type { Hito } from '@/lib/types'

/** Botón de descarga del documento PDF (con la marca de Dropi) de una fase */
export function Descargar({ hito, tipo, className = 'btn-outline !min-h-[40px] text-[13px]' }: { hito: Pick<Hito, 'id' | 'etapa_id' | 'aprobado_en'>; tipo: TipoDocumento; className?: string }) {
  if (!disponible(hito, tipo)) return null
  return (
    <a href={`/api/documentos/${hito.id}?tipo=${tipo}`} download className={className}>
      <FileDown size={16} aria-hidden />Descargar {DOCUMENTOS[tipo].etiqueta.toLowerCase()} (PDF)
    </a>
  )
}
