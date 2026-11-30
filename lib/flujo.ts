// Reglas de tiempo del flujo de solicitud (espejo de las funciones SQL: proxima_revision, sumar_dias_habiles, fecha_minima_evento)

const iso = (d: Date) => d.toISOString().slice(0, 10)
const utc = (s: string) => new Date(s.slice(0, 10) + 'T00:00:00Z')
const dia = (d: Date, n: number) => new Date(d.getTime() + n * 86400000)

/** Fecha de hoy en Colombia (UTC-5) como AAAA-MM-DD */
export function hoyBogota(ahora = new Date()): string {
  return iso(new Date(ahora.getTime() - 5 * 3600_000))
}

/** Un evento debe empezar al menos un mes después de la solicitud (31 ene + 1 mes = 28 feb) */
export function fechaMinimaEvento(desde: string = hoyBogota()): string {
  const d = utc(desde)
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, dd = d.getUTCDate()
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return iso(new Date(Date.UTC(y, m, Math.min(dd, ultimo))))
}

/** Revisión de los miércoles: hasta el martes entra al miércoles de esa semana; desde el miércoles, al siguiente */
export function proximaRevision(desde: string = hoyBogota()): string {
  const d = utc(desde)
  const dow = d.getUTCDay() === 0 ? 7 : d.getUTCDay() // lunes=1 … domingo=7
  return iso(dia(d, dow <= 2 ? 3 - dow : 10 - dow))
}

export const esHabil = (d: Date, festivos: string[] = []) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !festivos.includes(iso(d))

/** Suma n días hábiles (lunes a viernes, sin festivos) */
export function sumarDiasHabiles(desde: string, n: number, festivos: string[] = []): string {
  let d = utc(desde), k = 0
  while (k < n) { d = dia(d, 1); if (esHabil(d, festivos)) k++ }
  return iso(d)
}

export const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export function fechaLarga(f: string): string {
  const d = utc(f)
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return `${NOMBRE_DIA[d.getUTCDay()]} ${d.getUTCDate()} de ${meses[d.getUTCMonth()]}`
}

/** ROI = (retorno − costo) / costo; null si no hay costo */
export function roi(retorno: number | null, costo: number | null): number | null {
  if (retorno == null || costo == null || costo <= 0) return null
  return (retorno - costo) / costo
}
