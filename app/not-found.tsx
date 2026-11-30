import Link from 'next/link'

export default function NoEncontrada() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg-deep px-4">
      <div className="card-raised w-full max-w-md p-8 text-center">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-1 text-2xl">No encontramos esta página</h1>
        <p className="mt-2 text-ink-muted">Puede que el enlace esté mal escrito o que el hito ya no exista (o no tengas acceso a él).</p>
        <Link href="/inicio" className="btn-primary mt-6">Ir al inicio</Link>
      </div>
    </main>
  )
}
