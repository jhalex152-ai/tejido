import Link from 'next/link'
import { Plus } from 'lucide-react'
import { requireConAcceso } from '@/lib/auth'
import { getCatalogos, listarHitos } from '@/lib/data'
import { PageHeader } from '@/components/ui'
import { esExterno, puedeCrearSolicitud } from '@/lib/permisos'
import { Kanban } from './kanban'

export default async function HitosPage() {
  const u = await requireConAcceso()
  const [hitos, cat] = await Promise.all([listarHitos(), getCatalogos()])
  const externo = esExterno(u.rol)
  return (
    <>
      <PageHeader eyebrow={externo ? 'Tus solicitudes' : 'Pipeline de eventos'} title={externo ? 'Mis solicitudes' : 'Eventos'}>
        {puedeCrearSolicitud(u.rol) && <Link href="/hitos/nuevo" className="btn-primary"><Plus size={16} />Nueva solicitud</Link>}
      </PageHeader>
      <p className="mb-4 max-w-3xl text-[14px] text-ink-muted">
        {externo
          ? 'Cada solicitud pasa por 8 etapas: la revisión es cada miércoles y, si todo queda bien, el evento entra al calendario. Aquí ves en qué etapa va cada una.'
          : 'Cada evento pasa por 8 etapas. Arrastra una tarjeta a la siguiente columna para aprobar su etapa: si falta algo, la app te dice qué.'}
      </p>
      <p className="mb-4 hidden text-[13px] text-ink-faint md:block">
        Con el teclado: <kbd className="rounded border border-line-strong px-1.5">←</kbd> <kbd className="rounded border border-line-strong px-1.5">→</kbd> mueven el tablero de columna en columna y <kbd className="rounded border border-line-strong px-1.5">↑</kbd> <kbd className="rounded border border-line-strong px-1.5">↓</kbd> suben y bajan la página.
      </p>
      <Kanban hitos={hitos} etapas={cat.etapas} ejes={cat.ejes} paises={cat.paises} puedeMover={u.rol !== 'doer_eventos'} ocultarEje={externo} />
    </>
  )
}
