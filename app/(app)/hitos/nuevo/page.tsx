import { redirect } from 'next/navigation'
import { requireConAcceso } from '@/lib/auth'
import { getCatalogos } from '@/lib/data'
import { PageHeader } from '@/components/ui'
import { puedeCrearSolicitud } from '@/lib/permisos'
import { fechaMinimaEvento, hoyBogota, proximaRevision } from '@/lib/flujo'
import { NuevoHitoForm } from './form'

export default async function NuevaSolicitud() {
  const u = await requireConAcceso()
  if (!puedeCrearSolicitud(u.rol)) redirect('/hitos')
  const cat = await getCatalogos()
  return (
    <>
      <PageHeader eyebrow="Etapa 1 · Solicitud" title="Nueva solicitud de evento" />
      <NuevoHitoForm ejes={cat.ejes} paises={cat.paises} monedas={cat.monedas.map((m) => ({ codigo: m.codigo }))} rol={u.rol}
        hoy={hoyBogota()} minimo={fechaMinimaEvento()} revision={proximaRevision()} />
    </>
  )
}
