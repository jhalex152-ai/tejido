'use client'
import { useEffect } from 'react'

// Cualquier error inesperado muestra un mensaje claro en español, con la opción de reintentar.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <main className="grid min-h-dvh place-items-center bg-bg-deep px-4">
      <div role="alert" className="card-raised w-full max-w-md p-8 text-center">
        <p className="eyebrow">Algo salió mal</p>
        <h1 className="mt-1 text-2xl">No pudimos cargar esta pantalla</h1>
        <p className="mt-2 text-ink-muted">Inténtalo de nuevo. Si sigue pasando, avísale al administrador{error.digest ? ` con este código: ${error.digest}` : ''}.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button onClick={reset} className="btn-primary">Reintentar</button>
          <a href="/inicio" className="btn-outline">Ir al inicio</a>
        </div>
      </div>
    </main>
  )
}
