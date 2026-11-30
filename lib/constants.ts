import type { Rol, TipoHito } from './types'

export const ROL_LABEL: Record<Rol, string> = {
  admin: 'Administrador',
  lider_eventos: 'Líder de eventos',
  doer_eventos: 'Doer de eventos',
  lider_impacto: 'Líder de impacto',
  marcom: 'Marketing y comunicaciones',
  datos: 'Datos',
  consulta: 'Consulta',
  comercial: 'Comercial',
  posicionamiento: 'Posicionamiento',
  financiero: 'Financiero',
}

export const ROLES_EXTERNOS: Rol[] = ['comercial', 'posicionamiento']
export const ROLES_INTERNOS: Rol[] = ['admin', 'lider_eventos', 'doer_eventos', 'lider_impacto', 'marcom', 'datos', 'financiero']

export const TIPO_LABEL: Record<TipoHito, string> = {
  evento_externo: 'Evento externo',
  evento_propio: 'Evento propio',
  medios: 'Aparición en medios',
  ranking_premio: 'Ranking o premio',
  gremio_gobierno: 'Gremio o mesa de gobierno',
  accion_social: 'Acción social',
  campana: 'Campaña',
}
export const TIPOS_EVENTO: TipoHito[] = ['evento_externo', 'evento_propio']

export const PRIORIDAD_LABEL = {
  alta: 'Alta', media_alta: 'Media-alta', media: 'Media', media_baja: 'Media-baja', baja: 'Baja',
} as const

export const TIPO_PARTICIPACION: Record<string, string> = {
  asistente: 'Asistir', patrocinador: 'Patrocinar', speaker: 'Speaker / charla', stand: 'Stand propio', organizador: 'Organizar', otro: 'Otra',
}

/** Las 8 etapas del flujo de solicitud de eventos */
export const ETAPAS_FLUJO = [
  { id: 0, nombre: 'Solicitud', corto: 'Solicitud' },
  { id: 1, nombre: 'Revisión semanal', corto: 'Revisión' },
  { id: 2, nombre: 'Co-creación y ficha', corto: 'Ficha' },
  { id: 3, nombre: 'Socialización', corto: 'Socializ.' },
  { id: 4, nombre: 'Aprobación', corto: 'Aprobación' },
  { id: 5, nombre: 'Operación y seguimiento', corto: 'Operación' },
  { id: 6, nombre: 'Realización', corto: 'Realización' },
  { id: 7, nombre: 'Informe y ROI', corto: 'ROI' },
] as const

export const NOMBRE_ETAPA: Record<number, string> = Object.fromEntries(ETAPAS_FLUJO.map((e) => [e.id, e.nombre]))

export const MONEDAS_ORDEN = ['COP', 'USD', 'EUR', 'MXN']
