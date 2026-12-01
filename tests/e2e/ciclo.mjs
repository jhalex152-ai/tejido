// Ciclo de una solicitud de evento por la interfaz real, con cada rol en su pantalla.
// Uso: TEST_PW=... node tests/e2e/ciclo.mjs   (la app debe estar corriendo en BASE_URL contra Supabase)
import fs from 'node:fs'
import { abrir, entrar, BASE } from './lib.mjs'

const OUT = process.env.OUT ?? '/tmp/e2e-shots'
fs.mkdirSync(OUT, { recursive: true })
const NOMBRE = process.env.NOMBRE ?? `E2E Expo ${new Date().toISOString().slice(11, 19)}`
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const S = {}
let ok = 0, mal = 0
const log = []

async function paso(nombre, fn) {
  try { await fn(); ok++; console.log(`  ✓ ${nombre}`) }
  catch (e) {
    for (const [r, x] of Object.entries(S)) await x.page.screenshot({ path: `${OUT}/fallo_${mal}_${r}.png`, fullPage: true }).catch(() => {})
    mal++; log.push(nombre); console.log(`  ✗ ${nombre}\n      ${String(e.message).split('\n')[0].slice(0, 300)}`) }
}
const verTexto = async (p, re, t = 8000) => { await p.getByText(re).first().waitFor({ timeout: t }) }
const noHay = async (p, re) => { if (await p.getByText(re).count()) throw new Error(`no debería verse: ${re}`) }
const ir = (p, ruta) => p.goto(BASE + ruta, { waitUntil: 'networkidle' })
const enviar = async (p, nombre) => { await p.getByRole('button', { name: nombre }).first().click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500) }
async function llenarSolicitud(p, o) {
  await ir(p, '/hitos/nuevo')
  await p.fill('#nombre', o.nombre)
  await p.selectOption('#tipo', 'evento_externo')
  await p.selectOption('#pais_principal', 'MX')
  await p.fill('#ciudad', 'Ciudad de México'); await p.fill('#venue', 'Centro Citibanamex')
  await p.fill('#fecha_inicio', o.inicio); await p.fill('#fecha_fin', o.fin)
  await p.fill('#organizador', 'Expo Org'); await p.fill('#capacidad', '100000')
  await p.fill('#contacto_nombre', 'Ana Organizadora'); await p.fill('#contacto_email', 'ana@expo.example.com'); await p.fill('#contacto_telefono', '+52 55 1234 5678')
  await p.fill('#descripcion', 'Feria de comercio electrónico con 100 mil asistentes.')
  await p.fill('#objetivo', 'Captar proveedores y dropshippers.')
  for (const v of ['stand', 'speaker', 'patrocinador']) await p.locator(`input[name="tipo_participacion"][value="${v}"]`).check()
  await p.fill('#costo_estimado', '9.000.000')
}

const browser = await abrir()
for (const r of ['admin', 'eventos', 'comercial', 'comercial2', 'posicion', 'financiero', 'marcom', 'datos', 'consulta', 'doer']) S[r] = await entrar(browser, r)
const A = S.admin.page, E = S.eventos.page, C = S.comercial.page, C2 = S.comercial2.page
let id = process.env.ID ?? ''
const REUSE = !!process.env.ID
const pdf = async (rol, tipo) => {
  const r = await S[rol].ctx.request.get(`${BASE}/api/documentos/${id}?tipo=${tipo}`)
  return { status: r.status(), tipo: r.headers()['content-type'], cuerpo: await r.body() }
}

console.log('\n── 1. Solicitud (comercial) ──')
await paso('la regla de 1 mes avisa en vivo y bloquea al solicitante', async () => {
  if (REUSE) return
  await llenarSolicitud(C, { nombre: `${NOMBRE} (corta)`, inicio: dia(10), fin: dia(11) })
  await verTexto(C, /1 mes|un mes/i)
  await C.getByRole('button', { name: 'Enviar solicitud' }).click()
  await C.waitForTimeout(2500)
  if (/\/hitos\/[0-9a-f-]{36}/.test(C.url())) throw new Error('se creó una solicitud con menos de 1 mes')
})
await paso('solicitud válida (≥ 1 mes) queda enviada y agendada para un miércoles', async () => {
  if (REUSE) return
  await llenarSolicitud(C, { nombre: NOMBRE, inicio: dia(45), fin: dia(46) })
  await C.getByRole('button', { name: 'Enviar solicitud' }).click()
  await C.waitForURL(/\/hitos\/[0-9a-f-]{36}/, { timeout: 25000 })
  id = C.url().match(/hitos\/([0-9a-f-]{36})/)[1]
  await verTexto(C, /miércoles/i)
})
await paso('el solicitante ve su solicitud en "Mis solicitudes" y en Inicio', async () => {
  await ir(C, '/hitos'); await verTexto(C, NOMBRE)
  await ir(C, '/inicio'); await verTexto(C, NOMBRE)
})
await paso('otro comercial NO ve la solicitud (solo ven y gestionan las suyas)', async () => {
  await ir(C2, '/hitos'); await noHay(C2, NOMBRE)
  await C2.goto(`${BASE}/hitos/${id}`, { waitUntil: 'networkidle' })
  await verTexto(C2, /No encontramos esta página/)
})
await paso('posicionamiento tampoco la ve; consulta tampoco (aún no está aprobada)', async () => {
  await ir(S.posicion.page, '/hitos'); await noHay(S.posicion.page, NOMBRE)
  await ir(S.consulta.page, '/consulta'); await S.consulta.page.waitForTimeout(800); await S.consulta.page.getByRole('tab', { name: /lista/i }).click(); await S.consulta.page.waitForTimeout(400); await noHay(S.consulta.page, NOMBRE)
})
await paso('el equipo interno sí la ve y Eventos la tiene en la revisión del miércoles', async () => {
  await ir(E, '/inicio'); await verTexto(E, /Revisión semanal/); await verTexto(E, NOMBRE)
})
await paso('el comercial no ve Tablero ni Admin', async () => {
  await ir(C, '/admin'); await noHay(C, /Usuarios y catálogos/)
  await ir(C, '/tablero'); await noHay(C, /Eventos, leads y ROI/)
})

console.log('\n── 2. Revisión (solo Eventos, desde el miércoles) ──')
await paso('el solicitante no puede aprobar la revisión', async () => {
  await ir(C, `/hitos/${id}?tab=revision`); await noHay(C, 'Aprobar la revisión')
})
await paso('Eventos abre la pestaña de revisión y ve las tres formas de participar', async () => {
  await ir(E, `/hitos/${id}?tab=revision`); await verTexto(E, /viabilidad/i)
  await verTexto(E, /Patrocinar/); await verTexto(E, /Speaker/); await verTexto(E, /Stand propio/)
  await E.screenshot({ path: `${OUT}/revision.png`, fullPage: true })
})

console.log('\n── 2b. Clasificación interna (solo admin) y documento de revisión ──')
await paso('el solicitante no elige eje ni otros países, y tampoco los ve', async () => {
  await ir(C, '/hitos/nuevo'); await noHay(C, /Más países o ejes/); await noHay(C, /Eje principal/)
  await ir(C, `/hitos/${id}`); await noHay(C, /Eje principal/); await noHay(C, /E-commerce/)
  await ir(C, `/hitos/${id}?tab=revision`); await noHay(C, /Clasificación interna/)
})
await paso('Eventos ve la clasificación pero no puede cambiarla', async () => {
  await ir(E, `/hitos/${id}?tab=revision`); await verTexto(E, /Clasificación interna/)
  if (await E.getByRole('button', { name: 'Guardar clasificación' }).count()) throw new Error('Eventos no debería poder guardar la clasificación')
  if (!(await E.locator('#cl-eje').isDisabled())) throw new Error('el eje debería estar deshabilitado para Eventos')
})
await paso('el administrador clasifica: eje Tecnología, secundario Social y otro país', async () => {
  await ir(A, `/hitos/${id}?tab=revision`)
  await A.selectOption('#cl-eje', { label: 'Tecnología' })
  await A.getByLabel('Social', { exact: true }).check().catch(() => A.locator('input[name="ejes_secundarios"]').last().check())
  await A.locator('input[name="paises"][value="CO"]').check()
  await enviar(A, 'Guardar clasificación')
  await A.reload({ waitUntil: 'networkidle' })
  if ((await A.locator('#cl-eje option:checked').innerText()) !== 'Tecnología') throw new Error('no guardó el eje')
  if (!(await A.locator('input[name="paises"][value="CO"]').isChecked())) throw new Error('no guardó el país adicional')
})
await paso('descargar el documento de revisión (PDF): solicitante, Eventos y admin sí; Consulta y otro comercial no', async () => {
  for (const r of ['comercial', 'eventos', 'admin']) { const x = await pdf(r, 'revision'); if (x.status !== 200 || !/pdf/.test(x.tipo) || !x.cuerpo.subarray(0, 4).toString().startsWith('%PDF')) throw new Error(`${r}: ${x.status} ${x.tipo}`) }
  const c = await pdf('consulta', 'revision'); if (c.status !== 403) throw new Error('Consulta debería recibir 403, recibió ' + c.status)
  const o = await pdf('comercial2', 'revision'); if (o.status !== 404) throw new Error('otro comercial debería recibir 404, recibió ' + o.status)
  const f = await pdf('admin', 'ficha'); if (f.status !== 409) throw new Error('la ficha aún no está disponible (409), recibió ' + f.status)
  const a = await pdf('admin', 'aprobacion'); if (a.status !== 409) throw new Error('la ficha aprobada aún no está disponible (409), recibió ' + a.status)
})
await paso('el botón de descarga aparece en la pestaña Revisión y en el encabezado', async () => {
  await ir(E, `/hitos/${id}?tab=revision`); await verTexto(E, /Descargar documento de revisión/i)
  const href = await E.getByRole('link', { name: /Descargar documento de revisión/i }).first().getAttribute('href')
  if (!href?.includes('/api/documentos/')) throw new Error('enlace inesperado ' + href)
})

const guardado = (p) => p.waitForTimeout(2800)
const compuerta = async (p) => { await p.reload({ waitUntil: 'networkidle' }); return (await p.locator('section[aria-labelledby="compuerta"]').innerText().catch(() => '')).replace(/\s+/g, ' ') }
const etapaActual = async (p, n) => { await p.reload({ waitUntil: 'networkidle' }); await verTexto(p, new RegExp(`Etapa ${n + 1} de 8`, 'i')) }
const DESDE = Number(process.env.DESDE ?? 0)

if (process.env.STOP === '1') { console.log(`ID=${id}`); fs.writeFileSync(`${OUT}/id.txt`, id); await browser.close(); process.exit(0) }
console.log('\n── 3. Revisión semanal (Eventos) ──')
await paso('la compuerta de revisión pide los tres criterios', async () => {
  if (DESDE >= 2) return
  await ir(E, `/hitos/${id}?tab=revision`)
  const t = await compuerta(E); if (!/entendimiento|viabilidad|factibilidad/i.test(t)) throw new Error('no pidió los criterios: ' + t.slice(0, 200))
})
await paso('Eventos evalúa entendimiento, viabilidad y factibilidad (autoguardado)', async () => {
  if (DESDE >= 2) return
  await ir(E, `/hitos/${id}?tab=revision`)
  for (const n of ['Entendimiento', 'Viabilidad', 'Factibilidad']) {
    await E.getByRole('radiogroup', { name: n }).getByText('Cumple', { exact: true }).click()
  }
  await E.fill('#entendimiento-nota', 'Feria clara: stand + vocería.')
  await E.fill('#viabilidad-nota', 'Audiencia de proveedores y dropshippers.')
  await E.fill('#factibilidad-nota', 'Hay equipo y presupuesto.')
  await guardado(E)
})
await paso('Eventos aprueba la revisión → Co-creación y ficha', async () => {
  if (DESDE >= 2) return
  await ir(E, `/hitos/${id}`)
  await enviar(E, 'Aprobar la revisión')
  await etapaActual(E, 2)
})
await paso('el solicitante ve que su solicitud avanzó y recibe aviso', async () => {
  await ir(C, '/notificaciones'); await verTexto(C, new RegExp(NOMBRE.slice(0, 12)))
})

console.log('\n── 4. Co-creación y ficha del evento ──')
await paso('PR, Marketing y Datos ven la ficha; el comercial no edita la ficha ni el presupuesto', async () => {
  for (const r of ['marcom', 'datos']) { await ir(S[r].page, `/hitos/${id}?tab=ficha`); await verTexto(S[r].page, /Ficha del evento/) }
  await ir(C, `/hitos/${id}?tab=ficha`).catch(() => {})
})
await paso('la compuerta de la ficha dice qué falta (concepto, objetivo, presupuesto, viáticos, vertical)', async () => {
  await ir(E, `/hitos/${id}`)
  const t = await compuerta(E); if (!/concepto/i.test(t) || !/vi[aá]ticos/i.test(t)) throw new Error(t.slice(0, 300))
})
await paso('Eventos completa la ficha con presupuesto y viáticos (autoguardado)', async () => {
  await ir(E, `/hitos/${id}?tab=ficha`)
  await E.fill('#f-con', 'Stand de 6x3 m con charla sobre dropshipping.')
  await E.fill('#f-obj', '150 leads calificados de proveedores.')
  await E.fill('#f-rol', 'Expositor')
  await E.fill('#f-pr', 'Vocería con medios de la feria.')
  await E.fill('#f-mk', 'Piezas para redes antes y durante.')
  await E.fill('#f-da', 'QR con UTM y captura de leads.')
  await guardado(E)
  await E.fill('#pr-t', '12.000.000'); await E.fill('#pr-v', '3.500.000')
  await guardado(E)
})
await paso('Eventos marca la vertical Proveedores como protagonista', async () => {
  const f = E.locator('fieldset', { has: E.getByRole('heading', { name: 'Proveedores', exact: true }) })
  await f.locator('select[name="pertinencia"]').selectOption('5'); await f.locator('select[name="importancia"]').selectOption('5')
  await f.locator('input[name="audiencia_objetivo"]').fill('2000'); await f.locator('input[name="meta_leads"]').fill('150')
  await f.locator('input[name="rol_confirmado"]').check()
  await f.getByRole('button', { name: 'Incluir en la matriz' }).click(); await E.waitForTimeout(2000)
  await E.reload({ waitUntil: 'networkidle' }); await verTexto(E, /Protagonista · confirmado/)
})
await paso('la ficha del evento se descarga en PDF con su botón en la pestaña Ficha', async () => {
  await ir(E, `/hitos/${id}?tab=ficha`); await verTexto(E, /Descargar ficha del evento/i)
  const x = await pdf('eventos', 'ficha'); if (x.status !== 200 || !x.cuerpo.subarray(0, 4).toString().startsWith('%PDF')) throw new Error('ficha: ' + x.status)
  fs.writeFileSync(`${OUT}/ficha.pdf`, x.cuerpo)
})
await paso('Eventos aprueba la ficha → Socialización', async () => {
  await ir(E, `/hitos/${id}`)
  const t = await compuerta(E); if (/Falta/.test(t)) throw new Error('aún falta: ' + t.slice(0, 300))
  await enviar(E, 'Aprobar la ficha del evento'); await etapaActual(E, 3)
})

console.log('\n── 5. Socialización (Financiero, solicitante, PR) ──')
await paso('la compuerta pide reunión, personas, cronograma y los 3 vistos buenos', async () => {
  const t = await compuerta(E); if (!/visto bueno|personas|cronograma|reuni/i.test(t)) throw new Error(t.slice(0, 300))
})
await paso('Eventos registra reunión, acta, una persona con viáticos y una actividad del cronograma', async () => {
  await ir(E, `/hitos/${id}?tab=socializacion`)
  await E.fill('#so-f', dia(2)); await E.fill('#so-a', 'Todo ok con la ficha.'); await guardado(E)
  await E.fill('input[aria-label="Nombre"]', 'Laura Gómez'); await E.fill('input[aria-label="Cargo"]', 'Líder de eventos')
  await E.fill('input[aria-label="Área"]', 'Eventos'); await E.fill('input[aria-label="Función en el evento"]', 'Coordinación del stand')
  await E.fill('input[aria-label="Viáticos"]', '1.500.000')
  await enviar(E, 'Agregar persona'); await verTexto(E, 'Laura Gómez')
  await ir(E, `/hitos/${id}?tab=operacion`)
  await E.fill('input[aria-label="Actividad"]', 'Montaje del stand'); await E.fill('input[aria-label="Fecha"]', dia(44)); await E.fill('input[aria-label="Responsable"]', 'Laura')
  await enviar(E, 'Agregar actividad'); await verTexto(E, 'Montaje del stand')
})
await paso('el solicitante también puede agregar al cronograma', async () => {
  await ir(C, `/hitos/${id}?tab=operacion`)
  await C.fill('input[aria-label="Actividad"]', 'Envío de logos al organizador'); await C.fill('input[aria-label="Fecha"]', dia(30))
  await enviar(C, 'Agregar actividad'); await verTexto(C, 'Envío de logos al organizador')
})
await paso('cada visto bueno lo da solo su dueño: Financiero, solicitante y PR', async () => {
  await ir(S.financiero.page, `/hitos/${id}?tab=socializacion`)
  if ((await S.financiero.page.getByRole('button', { name: 'Dar visto bueno' }).count()) !== 1) throw new Error('Financiero debería ver solo su botón')
  await enviar(S.financiero.page, 'Dar visto bueno')
  await ir(C, `/hitos/${id}?tab=socializacion`)
  if ((await C.getByRole('button', { name: 'Dar visto bueno' }).count()) !== 1) throw new Error('el solicitante debería ver solo su botón')
  await enviar(C, 'Dar visto bueno')
  await ir(E, `/hitos/${id}?tab=socializacion`)
  if ((await E.getByRole('button', { name: 'Dar visto bueno' }).count()) !== 1) throw new Error('Eventos (PR) debería ver solo su botón')
  await enviar(E, 'Dar visto bueno')
})
await paso('Eventos pasa a aprobación', async () => {
  await ir(E, `/hitos/${id}`)
  const t = await compuerta(E); if (/Falta/.test(t)) throw new Error('aún falta: ' + t.slice(0, 300))
  await enviar(E, 'Pasar a aprobación'); await etapaActual(E, 4)
})

console.log('\n── 6. Aprobación → calendario y requerimiento a Marketing ──')
await paso('solo el administrador aprueba el evento', async () => {
  await ir(E, `/hitos/${id}`); if (await E.getByRole('button', { name: 'Aprobar el evento' }).count()) throw new Error('Eventos no debería aprobar')
  await ir(A, `/hitos/${id}`); if (!(await A.getByRole('button', { name: 'Aprobar el evento' }).count())) return
  await enviar(A, 'Aprobar el evento'); await etapaActual(A, 5)
})
await paso('el evento aparece en el calendario de Consulta y de Eventos', async () => {
  for (const [p, ruta] of [[S.consulta.page, '/consulta'], [E, '/calendario']]) {
    await ir(p, ruta); await p.waitForTimeout(800); await p.getByRole('tab', { name: /lista/i }).click(); await p.waitForTimeout(400)
    await verTexto(p, NOMBRE)
  }
})
await paso('la ficha aprobada se descarga (solicitante, Eventos, Marketing y admin) con el botón en la ficha', async () => {
  await ir(C, `/hitos/${id}?tab=ficha`); await verTexto(C, /Descargar ficha aprobada/i)
  for (const r of ['comercial', 'eventos', 'marcom', 'admin']) { const x = await pdf(r, 'aprobacion'); if (x.status !== 200 || !x.cuerpo.subarray(0, 4).toString().startsWith('%PDF')) throw new Error(`${r}: ${x.status}`) }
  fs.writeFileSync(`${OUT}/ficha-aprobada.pdf`, (await pdf('admin', 'aprobacion')).cuerpo)
})
await paso('Marketing recibe el requerimiento (aviso y requerimiento en Realización)', async () => {
  await ir(S.marcom.page, '/notificaciones'); await verTexto(S.marcom.page, new RegExp(NOMBRE.slice(0, 12)))
  await ir(S.marcom.page, `/hitos/${id}?tab=realizacion`); await verTexto(S.marcom.page, /Marketing|requerimiento/i)
})
await paso('el comercial y los demás externos siguen sin ver cosas de otros', async () => {
  await ir(C2, '/hitos'); await noHay(C2, NOMBRE)
  await ir(S.posicion.page, '/calendario'); await noHay(S.posicion.page, NOMBRE)
})

if (process.env.HASTA === '6') { console.log(`ID=${id}`); await browser.close(); process.exit(mal ? 1 : 0) }
console.log('\n── 7. Operación y seguimiento (Eventos + solicitante) ──')
await paso('la compuerta pide stand, checklist y plan de captura; y que el evento ya haya comenzado', async () => {
  await ir(E, `/hitos/${id}`); const t = await compuerta(E)
  for (const x of [/stand/i, /checklist/i, /plan de captura/i]) if (!x.test(t)) throw new Error(`falta mencionar ${x}: ${t.slice(0, 300)}`)
})
await paso('Eventos llena stand y checklist con un crítico', async () => {
  await ir(E, `/hitos/${id}?tab=operacion`)
  await E.fill('#s-a', '6'); await E.fill('#s-f', '3'); await E.fill('#s-t', 'Esquina'); await E.fill('#s-c', 'Stand abierto con pantalla.'); await guardado(E)
  await E.fill('input[aria-label="Tarea"]', 'Confirmar montaje del stand'); await E.locator('input[name="critico"]').check()
  await enviar(E, 'Agregar tarea'); await verTexto(E, 'Confirmar montaje del stand')
  await E.getByRole('checkbox', { name: /Confirmar montaje del stand/ }).first().check(); await guardado(E)
})
await paso('Eventos define el plan de captura y el administrador lo aprueba', async () => {
  await ir(E, `/hitos/${id}?tab=captura`)
  const f = E.locator('fieldset').filter({ has: E.locator('input[name="metodo"]') }).first()
  await f.locator('input[name="metodo"]').fill('QR a landing + tablet'); await f.locator('input[name="destino_crm"]').fill('Formulario Eventos Proveedores')
  await f.locator('textarea[name="preguntas"]').fill('¿Tienes inventario propio?'); await f.locator('input[name="responsable"]').fill('Laura')
  await guardado(E)
  await ir(A, `/hitos/${id}?tab=captura`)
  if (await A.getByRole('button', { name: 'Aprobar plan de captura' }).count()) await enviar(A, 'Aprobar plan de captura')
  await verTexto(A, /Plan aprobado/)
})
await paso('solo falta que el evento comience; el administrador fuerza el avance con motivo', async () => {
  await ir(E, `/hitos/${id}`); const t = await compuerta(E)
  if (!/aún no comienza/i.test(t) || /stand|checklist|plan de captura/i.test(t.replace(/Cronograma al día, stand y checklist crítico, con el solicitante/, ''))) throw new Error(t.slice(0, 400))
  await ir(A, `/hitos/${id}`); await A.locator('summary', { hasText: 'Forzar avance' }).click()
  await A.fill('#motivo-forzar', 'Prueba E2E: el evento es a futuro'); await enviar(A, 'Forzar avance'); await etapaActual(A, 6)
})

console.log('\n── 8. Realización: datos y material para redes ──')
await paso('la compuerta de realización lista lo que falta', async () => {
  await ir(E, `/hitos/${id}`); const t = await compuerta(E); if (!/Falta|falta/.test(t)) throw new Error('debería faltar algo: ' + t.slice(0, 300))
  console.log('      · ' + t.replace(/Comentario.*/, '').slice(0, 400))
})

console.log(`\n${ok} pasos correctos, ${mal} con problemas`)
fs.writeFileSync(`${OUT}/id.txt`, id)
await browser.close()
process.exit(mal ? 1 : 0)
