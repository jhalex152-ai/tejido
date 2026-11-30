import { ROLES_EXTERNOS } from './constants'
import type { Rol } from './types'

// Espejo de public.puede() solo para mostrar u ocultar controles.
// La seguridad real la aplica RLS en la base de datos.
export type Modulo =
  | 'ficha' | 'revision' | 'cocreacion' | 'evaluacion' | 'presupuesto' | 'socializacion' | 'cronograma' | 'aprobacion' | 'evento'
  | 'costos_items' | 'social' | 'captura' | 'realizacion' | 'medios' | 'resultados' | 'cierre' | 'narrativa' | 'datos' | 'requerimientos'

const I: Rol[] = ['lider_eventos', 'doer_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero']
const LECTURA: Record<Modulo, Rol[]> = {
  ficha: I,
  revision: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  cocreacion: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  evaluacion: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  presupuesto: ['lider_eventos', 'lider_impacto', 'datos', 'financiero'],
  socializacion: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  cronograma: I,
  aprobacion: I,
  evento: ['lider_eventos', 'doer_eventos', 'lider_impacto', 'marcom'],
  costos_items: ['lider_eventos', 'doer_eventos', 'lider_impacto', 'datos', 'financiero'],
  social: ['lider_eventos', 'lider_impacto', 'marcom', 'datos'],
  captura: I,
  realizacion: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  medios: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  resultados: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  cierre: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  narrativa: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
  datos: ['lider_eventos', 'lider_impacto', 'marcom', 'datos'],
  requerimientos: ['lider_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero'],
}
const ESCRITURA: Record<Modulo, Rol[]> = {
  ficha: ['admin', 'lider_eventos', 'lider_impacto', 'marcom'],
  revision: ['admin', 'lider_eventos'],
  cocreacion: ['admin', 'lider_eventos', 'lider_impacto', 'marcom', 'datos'],
  evaluacion: ['admin', 'lider_eventos', 'lider_impacto'],
  presupuesto: ['admin', 'lider_eventos', 'lider_impacto'],
  socializacion: ['admin', 'lider_eventos'],
  cronograma: ['admin', 'lider_eventos', 'doer_eventos', 'lider_impacto'],
  aprobacion: ['admin'],
  evento: ['admin', 'lider_eventos', 'doer_eventos', 'lider_impacto'],
  costos_items: ['admin', 'lider_eventos', 'doer_eventos', 'lider_impacto'],
  social: ['admin', 'lider_impacto'],
  captura: ['admin', 'lider_eventos', 'lider_impacto'],
  realizacion: ['admin', 'lider_eventos', 'marcom', 'datos'],
  medios: ['admin', 'lider_eventos', 'marcom'],
  resultados: ['admin', 'datos'],
  cierre: ['admin', 'datos'],
  narrativa: ['admin', 'marcom'],
  datos: ['admin', 'datos'],
  requerimientos: ['admin', 'lider_eventos', 'marcom', 'datos'],
}

export const esExterno = (rol: Rol) => ROLES_EXTERNOS.includes(rol)
export const esAdmin = (rol: Rol) => rol === 'admin'
export const esStaff = (rol: Rol) => rol !== 'consulta' && !esExterno(rol)
export const puedeCrearSolicitud = (rol: Rol) => ['admin', 'lider_eventos', 'marcom', 'lider_impacto', 'comercial', 'posicionamiento'].includes(rol)

/** Lectura: los externos leen todo de SUS solicitudes (la base de datos filtra cuáles) */
export const puedeLeer = (rol: Rol, m: Modulo) => rol === 'admin' || esExterno(rol) || LECTURA[m].includes(rol)

/** Escritura. Los externos solo escriben su solicitud mientras está en la etapa Solicitud, y la socialización/cronograma en las etapas que les tocan. */
export function puedeEscribir(rol: Rol, m: Modulo, etapa?: number): boolean {
  if (esExterno(rol)) {
    if (m === 'ficha') return etapa === undefined || etapa === 0
    if (m === 'socializacion') return etapa === undefined || etapa === 3
    if (m === 'cronograma') return etapa === undefined || etapa === 3 || etapa === 5
    return false
  }
  return ESCRITURA[m].includes(rol)
}

export const verAuditoria = (rol: Rol) => rol === 'admin' || rol === 'datos'
export const verTablero = (rol: Rol) => ['admin', 'lider_eventos', 'lider_impacto', 'datos', 'marcom', 'financiero'].includes(rol)

export const NAV_POR_ROL = (rol: Rol) =>
  rol === 'consulta'
    ? [{ href: '/consulta', label: 'Calendario', icon: 'calendar' }]
    : esExterno(rol)
      ? [
          { href: '/inicio', label: 'Inicio', icon: 'home' },
          { href: '/hitos', label: 'Mis solicitudes', icon: 'kanban' },
          { href: '/hitos/nuevo', label: 'Nueva solicitud', icon: 'plus' },
        ]
      : [
          { href: '/inicio', label: 'Inicio', icon: 'home' },
          { href: '/calendario', label: 'Calendario', icon: 'calendar' },
          { href: '/hitos', label: 'Eventos', icon: 'kanban' },
          { href: '/paises', label: 'Países', icon: 'globe' },
          ...(puedeLeer(rol, 'datos') ? [{ href: '/datos', label: 'Datos', icon: 'database' }] : []),
          ...(verTablero(rol) ? [{ href: '/tablero', label: 'Tablero', icon: 'chart' }] : []),
          ...(esAdmin(rol) ? [{ href: '/admin', label: 'Admin', icon: 'settings' }] : []),
        ]
