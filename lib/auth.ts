import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from './supabase/server'
import type { Usuario } from './types'

export async function getUsuario(): Promise<Usuario | null> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return null
  const { data } = await supabase.from('profiles').select('id,nombre,email,rol,activo,ambito').eq('id', auth.user.id).maybeSingle()
  if (!data || !data.activo) return null
  return { id: data.id, nombre: data.nombre, email: data.email, rol: data.rol, ambito: data.ambito }
}

export async function requireUsuario(): Promise<Usuario> {
  const u = await getUsuario()
  if (!u) redirect('/auth/signout')
  return u
}

/** Cualquier usuario con acceso a solicitudes (personal interno y solicitantes externos); Consulta va a su calendario */
export async function requireConAcceso(): Promise<Usuario> {
  const u = await requireUsuario()
  if (u.rol === 'consulta') redirect('/consulta')
  return u
}

/** Solo personal interno: los solicitantes externos van a su inicio y Consulta a su calendario */
export async function requireStaff(): Promise<Usuario> {
  const u = await requireUsuario()
  if (u.rol === 'consulta') redirect('/consulta')
  if (u.rol === 'comercial' || u.rol === 'posicionamiento') redirect('/inicio')
  return u
}

export async function requireAdmin(): Promise<Usuario> {
  const u = await requireUsuario()
  if (u.rol !== 'admin') redirect(u.rol === 'consulta' ? '/consulta' : '/inicio')
  return u
}
