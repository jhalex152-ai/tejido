'use client'
import { useState } from 'react'
import { CalendarClock, Info } from 'lucide-react'
import { ActionForm } from '@/components/forms/action-form'
import { Field } from '@/components/ui'
import { TIPO_LABEL, TIPO_PARTICIPACION } from '@/lib/constants'
import { fechaLarga, fechaMinimaEvento } from '@/lib/flujo'
import { crearHito } from '../actions'
import type { Eje, Pais, Rol } from '@/lib/types'

export function NuevoHitoForm({ ejes, paises, monedas, rol, hoy, minimo, revision }: {
  ejes: Eje[]; paises: Pais[]; monedas: { codigo: string }[]; rol: Rol; hoy: string; minimo: string; revision: string
}) {
  const [pais, setPais] = useState('CO')
  const [moneda, setMoneda] = useState('COP')
  const [inicio, setInicio] = useState('')
  const esAdmin = rol === 'admin'
  const muyPronto = inicio !== '' && inicio < minimo
  const soloSocial = rol === 'lider_impacto'

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <ActionForm action={(fd) => crearHito(null, fd)} submit="Enviar solicitud" className="card !space-y-6">
        <section className="space-y-4">
          <h2 className="text-lg">El evento</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nombre del evento *" htmlFor="nombre"><input id="nombre" name="nombre" required className="field" /></Field>
            <Field label="Tipo de evento *" htmlFor="tipo">
              <select id="tipo" name="tipo" className="field" defaultValue={soloSocial ? 'accion_social' : 'evento_externo'}>
                {Object.entries(TIPO_LABEL).filter(([k]) => !soloSocial || k === 'accion_social').map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="País principal *" htmlFor="pais_principal">
              <select id="pais_principal" name="pais_principal" className="field" value={pais}
                onChange={(e) => { setPais(e.target.value); setMoneda(paises.find((p) => p.codigo === e.target.value)?.moneda ?? 'COP') }}>
                {paises.map((p) => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}
              </select>
            </Field>
            <Field label="Ciudad *" htmlFor="ciudad"><input id="ciudad" name="ciudad" className="field" /></Field>
            <Field label="Lugar o venue" htmlFor="venue"><input id="venue" name="venue" className="field" /></Field>
            <Field label="Link del evento" htmlFor="url"><input id="url" type="url" name="url" className="field" placeholder="https://" /></Field>
            <Field label="Fecha de inicio *" htmlFor="fecha_inicio" hint={`Debe ser desde el ${fechaLarga(minimo)} en adelante (1 mes mínimo).`}>
              <input id="fecha_inicio" type="date" name="fecha_inicio" required className="field" value={inicio} onChange={(e) => setInicio(e.target.value)} min={esAdmin ? undefined : minimo} />
            </Field>
            <Field label="Fecha de fin" htmlFor="fecha_fin"><input id="fecha_fin" type="date" name="fecha_fin" className="field" min={inicio || undefined} /></Field>
            <Field label="Hora de inicio (hora local)" htmlFor="hora_inicio"><input id="hora_inicio" type="time" name="hora_inicio" className="field" /></Field>
            <label className="flex min-h-[44px] items-center gap-2 self-end text-[14px]"><input type="checkbox" name="fecha_por_confirmar" className="h-5 w-5 accent-[#FF6F20]" />Fecha por confirmar con el organizador</label>
          </div>
          {muyPronto && !esAdmin && (
            <p role="alert" className="rounded-box border border-sem-red/40 bg-sem-red/10 p-3 text-[14px] text-sem-red">
              Con esa fecha no se puede registrar: el evento debe empezar al menos un mes después de la solicitud (desde el {fechaLarga(minimo)}).
            </p>
          )}
          {muyPronto && esAdmin && (
            <div className="rounded-box border border-sem-amber/40 bg-sem-amber/10 p-3">
              <p className="mb-2 text-[14px] text-sem-amber">Fecha con menos de un mes: como administrador puedes registrarla como excepción.</p>
              <label className="label" htmlFor="excepcion_motivo">Motivo de la excepción *</label>
              <input id="excepcion_motivo" name="excepcion_motivo" required className="field" placeholder="Queda en el registro de auditoría" />
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg">Organizador o proveedor</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Organizador *" htmlFor="organizador"><input id="organizador" name="organizador" className="field" /></Field>
            <Field label="Capacidad del evento (personas) *" htmlFor="capacidad"><input id="capacidad" inputMode="numeric" name="capacidad" className="field" /></Field>
            <Field label="Contacto: nombre *" htmlFor="contacto_nombre"><input id="contacto_nombre" name="contacto_nombre" className="field" /></Field>
            <Field label="Contacto: correo" htmlFor="contacto_email"><input id="contacto_email" type="email" name="contacto_email" className="field" /></Field>
            <Field label="Contacto: teléfono" htmlFor="contacto_telefono" hint="Pon al menos el correo o el teléfono."><input id="contacto_telefono" name="contacto_telefono" className="field" /></Field>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg">Qué esperas del evento</h2>
          <Field label="Descripción de lo que se espera *" htmlFor="descripcion" hint="Una descripción corta: qué es el evento y qué esperas lograr.">
            <textarea id="descripcion" name="descripcion" rows={3} className="field" />
          </Field>
          <Field label="Objetivo o justificación de participar *" htmlFor="objetivo"><textarea id="objetivo" name="objetivo" rows={2} className="field" placeholder="Ej: captar 150 leads calificados de proveedores" /></Field>
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Tipo de participación *" htmlFor="tipo_participacion">
              <select id="tipo_participacion" name="tipo_participacion" className="field" defaultValue="">
                <option value="" disabled>Elige una</option>
                {Object.entries(TIPO_PARTICIPACION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Costo estimado (si lo sabes)" htmlFor="costo_estimado"><input id="costo_estimado" inputMode="decimal" name="costo_estimado" className="field" /></Field>
            <Field label="Moneda" htmlFor="moneda">
              <select id="moneda" name="moneda" className="field" value={moneda} onChange={(e) => setMoneda(e.target.value)}>{monedas.map((m) => <option key={m.codigo}>{m.codigo}</option>)}</select>
            </Field>
          </div>
          <details className="rounded-field border border-line-strong p-3">
            <summary className="cursor-pointer text-[13px] text-ink-muted">Más países o ejes (opcional)</summary>
            <div className="mt-3 space-y-3">
              <Field label="Eje principal" htmlFor="eje_id">
                <select id="eje_id" name="eje_id" className="field md:w-72" defaultValue={soloSocial ? 4 : 1}>{ejes.filter((e) => !soloSocial || e.id === 4).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select>
              </Field>
              <fieldset><legend className="label">Otros países (un evento digital puede marcar varios)</legend>
                <div className="grid max-h-44 grid-cols-2 gap-x-4 overflow-y-auto rounded-field border border-line p-3 md:grid-cols-3">
                  {paises.filter((p) => p.codigo !== pais).map((p) => (
                    <label key={p.codigo} className="flex min-h-[36px] items-center gap-2 text-[14px]"><input type="checkbox" name="paises" value={p.codigo} className="h-4 w-4 accent-[#FF6F20]" />{p.nombre}</label>
                  ))}
                </div>
              </fieldset>
            </div>
          </details>
        </section>
      </ActionForm>

      <aside className="space-y-4 xl:sticky xl:top-20 xl:h-fit">
        <div className="card-raised">
          <p className="eyebrow flex items-center gap-2"><CalendarClock size={14} />Qué pasa después</p>
          <ol className="mt-3 space-y-3 text-[14px]">
            <li><b>Revisión semanal.</b> El área de Eventos revisa entendimiento, viabilidad y factibilidad el <b className="text-brand-light">{fechaLarga(revision)}</b>.</li>
            <li><b>Co-creación y ficha.</b> En máximo 3 días hábiles tras la revisión: concepto, presupuesto y viáticos.</li>
            <li><b>Socialización.</b> Al día hábil siguiente, con Financiero, tú y PR.</li>
            <li><b>Aprobación.</b> Si todo queda bien, el evento entra al calendario.</li>
          </ol>
          <p className="mt-3 text-[12px] text-ink-muted">Las solicitudes que llegan hasta el martes entran a la revisión de ese miércoles; desde el miércoles, a la del miércoles siguiente.</p>
        </div>
        <div className="rounded-box border border-line p-4 text-[13px] text-ink-muted">
          <p className="flex items-start gap-2"><Info size={15} className="mt-0.5 shrink-0 text-brand-light" />Hoy es {fechaLarga(hoy)}. Para registrar un evento, este debe empezar el {fechaLarga(fechaMinimaEvento(hoy))} o después.</p>
        </div>
      </aside>
    </div>
  )
}
