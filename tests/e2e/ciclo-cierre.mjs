// Segunda mitad del ciclo: realización (datos + material) e informe con ROI.
// Uso: ID=<solicitud en Realización> NOMBRE=<nombre> TEST_PW=... node tests/e2e/ciclo-cierre.mjs
import fs from 'node:fs'
import { abrir, entrar, BASE } from './lib.mjs'

const OUT = process.env.OUT ?? '/tmp/e2e-shots'
fs.mkdirSync(OUT, { recursive: true })
const id = process.env.ID, NOMBRE = process.env.NOMBRE
if (!id) throw new Error('Falta ID')
const S = {}
let ok = 0, mal = 0
async function paso(nombre, fn) {
  try { await fn(); ok++; console.log(`  ✓ ${nombre}`) }
  catch (e) {
    for (const [r, x] of Object.entries(S)) await x.page.screenshot({ path: `${OUT}/cierre_fallo_${mal}_${r}.png`, fullPage: true }).catch(() => {})
    mal++; console.log(`  ✗ ${nombre}\n      ${String(e.message).split('\n')[0].slice(0, 400)}`) }
}
const verTexto = async (p, re, t = 8000) => { await p.getByText(re).first().waitFor({ timeout: t }) }
const ir = (p, ruta) => p.goto(BASE + ruta, { waitUntil: 'networkidle' })
const enviar = async (p, nombre) => { await p.getByRole('button', { name: nombre }).first().click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500) }
const guardado = (p) => p.waitForTimeout(2800)
const compuerta = async (p) => { await p.reload({ waitUntil: 'networkidle' }); return (await p.locator('section[aria-labelledby="compuerta"]').innerText().catch(() => '')).replace(/\s+/g, ' ') }
const hoy = new Date().toISOString().slice(0, 10)

const browser = await abrir()
for (const r of ['admin', 'eventos', 'datos', 'marcom', 'financiero', 'comercial']) S[r] = await entrar(browser, r)
const A = S.admin.page, E = S.eventos.page, D = S.datos.page, M = S.marcom.page, F = S.financiero.page, C = S.comercial.page

console.log('\n── 8. Realización: datos y material audiovisual ──')
await paso('Marketing marca su requerimiento como entregado', async () => {
  await ir(M, `/hitos/${id}?tab=realizacion`)
  await M.getByLabel(/Estado de Plan de comunicación/).selectOption('entregado'); await guardado(M)
})
await paso('Marketing registra una publicación para redes', async () => {
  await ir(M, `/hitos/${id}?tab=realizacion`)
  await M.fill('input[aria-label="Medio"]', 'Instagram Dropi'); await M.fill('input[aria-label="URL"]', 'https://instagram.com/p/e2e')
  await M.fill('input[aria-label="Fecha y hora"]', `${hoy}T10:00`).catch(() => {})
  await enviar(M, 'Registrar publicación'); await verTexto(M, 'Instagram Dropi')
})
await paso('Datos y Eventos registran la asistencia real y los entregables', async () => {
  await ir(E, `/hitos/${id}`)
  await E.fill('#r-ar', '95000'); await E.getByRole('button', { name: /Guardar/ }).first().click().catch(() => {}); await guardado(E)
  await ir(E, `/hitos/${id}`)
  for (const n of ['Vocería ejecutada', 'Fotos y video cargados']) await E.getByRole('checkbox', { name: new RegExp(n) }).check()
  await guardado(E)
})
await paso('el solicitante ve el avance pero no puede cerrar etapas', async () => {
  await ir(C, `/hitos/${id}`); await verTexto(C, /Realización/)
  if (await C.getByRole('button', { name: 'Cerrar la realización' }).count()) throw new Error('el comercial no debería cerrar la realización')
})
await paso('la compuerta de realización solo reclama que el evento termine; el administrador la fuerza con motivo', async () => {
  await ir(A, `/hitos/${id}`); const t = await compuerta(A)
  console.log('      · ' + t.replace(/Comentario.*/, '').replace(/^.*?Evento ejecutado[^.]*?material audiovisual publicado/, '').slice(0, 350))
  await A.locator('summary', { hasText: 'Forzar avance' }).click()
  await A.fill('#motivo-forzar', 'Prueba E2E: el evento es a futuro'); await enviar(A, 'Forzar avance')
  await A.reload({ waitUntil: 'networkidle' }); await verTexto(A, /Etapa 8 de 8/i)
})

console.log('\n── 9. Informe del evento y ROI ──')
await paso('Financiero registra el costo real', async () => {
  await ir(F, `/hitos/${id}?tab=informe`); await F.fill('#cr-real', '10.000.000'); await enviar(F, 'Guardar costo real')
})
await paso('Datos carga resultados del CRM de Proveedores', async () => {
  await ir(D, `/hitos/${id}?tab=captura`)
  const f = D.locator('form', { has: D.locator('input[name="capturados"]') }).first()
  await f.locator('input[name="capturados"]').fill('400'); await f.locator('input[name="calif_a"]').fill('100'); await f.locator('input[name="calif_b"]').fill('80')
  await f.locator('input[name="registros"]').fill('120'); await f.locator('input[name="activados_30d"]').fill('45')
  await f.getByRole('button', { name: 'Guardar resultados' }).click(); await D.waitForTimeout(1800)
})
await paso('Datos escribe el retorno y los aprendizajes (autoguardado)', async () => {
  await ir(D, `/hitos/${id}?tab=informe`)
  await D.fill('#ret-v', '25.000.000'); await D.fill('#ret-n', 'Contratos con 3 proveedores.')
  await D.fill('#ap-1', 'El QR en tablet captó más leads que el formulario.'); await D.fill('#ap-2', 'Llegar un día antes ahorra montaje.'); await D.fill('#ap-3', 'Las charlas de la tarde tuvieron más audiencia.')
  await D.fill('#ap-notas', 'Informe E2E.'); await guardado(D)
})
await paso('el informe muestra el ROI = (25 M − 10 M) / 10 M = 150 %', async () => {
  await ir(A, `/hitos/${id}?tab=informe`); await verTexto(A, /150\s?%/)
})
await paso('el administrador cierra el informe y el evento queda cerrado', async () => {
  await ir(A, `/hitos/${id}`); const t = await compuerta(A)
  if (/Falta/.test(t)) throw new Error('aún falta: ' + t.slice(0, 400))
  await enviar(A, 'Cerrar el informe'); await A.reload({ waitUntil: 'networkidle' }); await verTexto(A, /Cerrado/)
})
await paso('el tablero muestra el ROI del trimestre', async () => {
  await ir(A, '/tablero?q=2027-Q1'); await verTexto(A, /ROI del trimestre/); await verTexto(A, /150\s?%/)
})

console.log(`\n${ok} pasos correctos, ${mal} con problemas`)
await browser.close()
process.exit(mal ? 1 : 0)
