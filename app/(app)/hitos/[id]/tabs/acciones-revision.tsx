'use client'
import { ActionForm } from '@/components/forms/action-form'
import { cambiarEstado, devolverSolicitud } from '../../actions'

/** Las dos salidas distintas a "aprobar" de la revisión semanal: devolver al solicitante o rechazar */
export function AccionesRevision({ id }: { id: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-box border border-line p-4">
        <h3 className="mb-1 font-semibold">Devolver al solicitante</h3>
        <p className="mb-3 text-[13px] text-ink-muted">Pide ajustes o información. La solicitud vuelve a la etapa Solicitud y, al reenviarla, entra a la revisión del próximo miércoles.</p>
        <ActionForm action={(fd) => devolverSolicitud(id, fd)} submit="Devolver solicitud" outline>
          <label className="label" htmlFor="dev-motivo">Qué debe ajustar (obligatorio)</label>
          <textarea id="dev-motivo" name="motivo" rows={2} required className="field" />
        </ActionForm>
      </div>
      <div className="rounded-box border border-sem-red/30 p-4">
        <h3 className="mb-1 font-semibold text-sem-red">Rechazar</h3>
        <p className="mb-3 text-[13px] text-ink-muted">No es viable o no es prioridad. El evento queda descartado y el solicitante recibe el motivo.</p>
        <ActionForm action={(fd) => { fd.set('estado', 'descartado'); return cambiarEstado(id, fd) }} submit="Rechazar solicitud" className="[&_button]:btn-danger">
          <label className="label" htmlFor="rech-motivo">Motivo (obligatorio)</label>
          <textarea id="rech-motivo" name="motivo" rows={2} required className="field" />
        </ActionForm>
      </div>
    </div>
  )
}
