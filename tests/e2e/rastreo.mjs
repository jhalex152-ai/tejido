// Rastreo de solo lectura: abre TODAS las pantallas y pestañas de todos los hitos y reporta errores de servidor y de consola.
import fs from 'node:fs'
import { abrir, BASE } from './lib.mjs'
const OUT = process.env.OUT ?? '/tmp/e2e-shots'; fs.mkdirSync(OUT, { recursive: true })
const browser = await abrir(); let mal = 0, n = 0
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-CO' }); const page = await ctx.newPage()
const errores = []
page.on('console', (m) => m.type() === 'error' && errores.push(m.text())); page.on('pageerror', (e) => errores.push('pageerror: ' + e.message))
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/_next/')) errores.push(`HTTP ${r.status()} ${r.url().replace(BASE, '')}`) })
await page.goto(BASE + '/login'); await page.fill('#pw-email', process.env.EMAIL); await page.fill('#pw-pass', process.env.PASSWORD)
await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 }), page.click('button:has-text("Entrar")')])
// La raíz (el enlace que se comparte) debe llevar al inicio y una ruta inexistente a una página clara
{ const r = await page.goto(BASE + '/', { waitUntil: 'networkidle' }); n++
  if (r.status() >= 400 || !page.url().endsWith('/inicio')) { mal++; console.log(`  ✗ la raíz "/" con sesión → ${r.status()} ${page.url()}`) }
  const r2 = await page.goto(BASE + '/hitos/00000000-0000-0000-0000-000000000000', { waitUntil: 'networkidle' }); n++
  if (!/No encontramos esta página/.test(await page.locator('body').innerText())) { mal++; console.log(`  ✗ hito inexistente (${r2.status()}) sin página de error en español`) } }
async function visitar(ruta) {
  errores.length = 0; n++
  const r = await page.goto(BASE + ruta, { waitUntil: 'networkidle' })
  const txt = (await page.locator('body').innerText()).slice(0, 5000)
  const visible = /Application error|Unhandled Runtime Error|Internal Server Error|This page could not be found|Something went wrong|digest/i.test(txt)
  if (r.status() >= 400 || visible || errores.length) { mal++; console.log(`  ✗ ${ruta.replace(/[0-9a-f-]{36}/, '[id]')} → ${r.status()}${visible ? ' TEXTO-DE-ERROR: ' + txt.slice(0, 120).replace(/\s+/g, ' ') : ''} ${errores.slice(0, 2).join(' | ').slice(0, 220)}`) }
}
for (const r of ['/inicio', '/calendario', '/hitos', '/hitos/nuevo', '/paises', '/paises?q=2026-Q3', '/paises?q=2027-Q1', '/datos', '/tablero', '/tablero?q=2026-Q3', '/tablero?q=2027-Q1', '/notificaciones', ...['usuarios', 'paises', 'verticales', 'voceros', 'monedas', 'umbrales', 'plantillas', 'auditoria'].map((s) => `/admin?s=${s}`)]) await visitar(r)
await page.goto(BASE + '/hitos', { waitUntil: 'networkidle' })
const ids = [...new Set(await page.$$eval('a[href^="/hitos/"]', (as) => as.map((a) => a.getAttribute('href')).filter((h) => /^\/hitos\/[0-9a-f-]{36}$/.test(h))))]
await page.check('text=Incluir pausados y cerrados').catch(() => {})
console.log(`  ${ids.length} hitos en el tablero`)
for (const id of ids) {
  await visitar(id)
  const tabs = await page.$$eval('nav[aria-label="Secciones del hito"] a', (as) => as.map((a) => a.getAttribute('href')))
  for (const t of tabs) await visitar(t)
}
await ctx.close(); await browser.close()
console.log(mal ? `\n${mal} de ${n} pantallas con problemas` : `\n✓ ${n} pantallas revisadas, sin errores`); process.exit(mal ? 1 : 0)
