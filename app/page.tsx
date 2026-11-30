import { redirect } from 'next/navigation'

// La raíz no tiene contenido propio: el middleware manda a /login si no hay sesión; con sesión, al inicio del rol.
export default function Raiz() {
  redirect('/inicio')
}
