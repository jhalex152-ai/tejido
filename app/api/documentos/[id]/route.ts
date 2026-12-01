import { getUsuario } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { HITO_SELECT } from '@/lib/data'
import { construirDocumento } from '@/lib/pdf/documentos'
import { DOCUMENTOS, disponible, type TipoDocumento } from '@/lib/pdf/tipos'
import type { Hito } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const texto = (msg: string, status: number) => new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } })

/** Descarga el documento PDF de una fase: /api/documentos/{id}?tipo=revision|ficha|aprobacion */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await getUsuario()
  if (!u) return texto('Inicia sesión para descargar el documento.', 401)
  if (u.rol === 'consulta') return texto('Tu rol no tiene acceso a este documento.', 403)
  const { id } = await params
  const tipo = new URL(req.url).searchParams.get('tipo') as TipoDocumento | null
  if (!tipo || !(tipo in DOCUMENTOS)) return texto('Tipo de documento no válido.', 400)
  if (!/^[0-9a-f-]{36}$/.test(id)) return texto('No encontramos la solicitud.', 404)

  const sb = await createClient()
  const { data } = await sb.from('hitos').select(HITO_SELECT).eq('id', id).maybeSingle()
  if (!data) return texto('No encontramos la solicitud.', 404) // la base de datos solo devuelve las que este usuario puede ver
  const hito = data as unknown as Hito
  if (!disponible(hito, tipo)) return texto('Este documento todavía no está disponible: la solicitud no ha llegado a esa fase.', 409)

  const pdf = await construirDocumento(tipo, hito, u)
  const archivo = `Dropi-${DOCUMENTOS[tipo].archivo}-${hito.slug}.pdf`
  return new Response(Buffer.from(pdf), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${archivo}"`, 'cache-control': 'private, no-store' },
  })
}
