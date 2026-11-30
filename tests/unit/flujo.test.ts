import { describe, expect, it } from 'vitest'
import { fechaMinimaEvento, proximaRevision, roi, sumarDiasHabiles, hoyBogota, fechaLarga } from '@/lib/flujo'
import { avance, pasosFlujo } from '@/lib/progreso'
import { puedeEscribir, puedeLeer, NAV_POR_ROL } from '@/lib/permisos'

describe('revisión de los miércoles (2026-11-30 es lunes)', () => {
  it.each([
    ['2026-11-30', '2026-12-02'], ['2026-12-01', '2026-12-02'], ['2026-12-02', '2026-12-09'],
    ['2026-12-03', '2026-12-09'], ['2026-12-05', '2026-12-09'], ['2026-12-06', '2026-12-09'],
  ])('%s → %s', (d, esperado) => expect(proximaRevision(d)).toBe(esperado))
  it('siempre cae en miércoles', () => {
    for (let i = 0; i < 60; i++) expect(new Date(proximaRevision(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)) + 'T00:00:00Z').getUTCDay()).toBe(3)
  })
})

describe('días hábiles y regla de 1 mes', () => {
  it('miércoles + 3 días hábiles = lunes', () => expect(sumarDiasHabiles('2026-12-02', 3)).toBe('2026-12-07'))
  it('viernes + 1 = lunes; un festivo no cuenta', () => {
    expect(sumarDiasHabiles('2026-12-04', 1)).toBe('2026-12-07')
    expect(sumarDiasHabiles('2026-12-04', 1, ['2026-12-07'])).toBe('2026-12-08')
  })
  it.each([['2026-12-15', '2027-01-15'], ['2026-01-31', '2026-02-28'], ['2026-11-30', '2026-12-30'], ['2027-12-31', '2028-01-31']])('mínimo desde %s = %s', (d, e) => expect(fechaMinimaEvento(d)).toBe(e))
  it('hoy en Bogotá no salta de día antes de las 19:00 UTC-5… ni después', () => {
    expect(hoyBogota(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11-30')
    expect(hoyBogota(new Date('2026-12-01T06:00:00Z'))).toBe('2026-12-01')
  })
  it('fecha larga en español', () => expect(fechaLarga('2026-12-02')).toBe('miércoles 2 de diciembre'))
})

describe('ROI', () => {
  it('(54.000.000 − 17.000.000) / 17.000.000 = 218%', () => expect(Math.round(roi(54_000_000, 17_000_000)! * 100)).toBe(218))
  it('sin costo no hay ROI; retorno 0 da −100%', () => { expect(roi(10, 0)).toBeNull(); expect(roi(null, 5)).toBeNull(); expect(roi(0, 100)).toBe(-1) })
})

describe('progreso y permisos por rol', () => {
  it('8 etapas con estado', () => {
    const p = pasosFlujo([{ etapa_id: 0, estado: 'aprobada', vence_en: null }, { etapa_id: 1, estado: 'abierta', vence_en: null }])
    expect(p).toHaveLength(8); expect(p.map((x) => x.estado).slice(0, 3)).toEqual(['hecho', 'actual', 'pendiente'])
    expect(avance([{ etapa_id: 0, estado: 'aprobada', vence_en: null }, { etapa_id: 1, estado: 'aprobada', vence_en: null }])).toBe(25)
  })
  it('el solicitante externo solo escribe su solicitud en la etapa Solicitud', () => {
    expect(puedeEscribir('comercial', 'ficha', 0)).toBe(true)
    expect(puedeEscribir('comercial', 'ficha', 1)).toBe(false)
    expect(puedeEscribir('posicionamiento', 'cocreacion')).toBe(false)
    expect(puedeEscribir('comercial', 'socializacion', 3)).toBe(true)
    expect(puedeEscribir('comercial', 'socializacion', 5)).toBe(false)
    expect(puedeLeer('comercial', 'presupuesto')).toBe(true)
  })
  it('Financiero lee presupuesto pero no escribe la ficha; la revisión es solo de Eventos', () => {
    expect(puedeLeer('financiero', 'presupuesto')).toBe(true)
    expect(puedeEscribir('financiero', 'cocreacion')).toBe(false)
    expect(puedeEscribir('lider_eventos', 'revision')).toBe(true)
    expect(puedeEscribir('marcom', 'revision')).toBe(false)
  })
  it('navegación por rol', () => {
    expect(NAV_POR_ROL('comercial').map((n) => n.href)).toEqual(['/inicio', '/hitos', '/hitos/nuevo'])
    expect(NAV_POR_ROL('consulta')).toHaveLength(1)
    expect(NAV_POR_ROL('admin').map((n) => n.href)).toContain('/admin')
    expect(NAV_POR_ROL('financiero').map((n) => n.href)).not.toContain('/admin')
  })
})
