import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import { LOGO_DROPI_PNG_BASE64 } from './logo'

// Marca Dropi: negro + naranja
const NEGRO = rgb(0.051, 0.051, 0.051)
const NARANJA = rgb(1, 0.435, 0.125)
const NARANJA_CLARO = rgb(1, 0.616, 0.22)
const TEXTO = rgb(0.13, 0.13, 0.13)
const GRIS = rgb(0.42, 0.42, 0.42)
const LINEA = rgb(0.89, 0.89, 0.89)
const FONDO = rgb(0.965, 0.965, 0.965)
const BLANCO = rgb(1, 1, 1)

const W = 595.28, H = 841.89, M = 42
const ANCHO = W - 2 * M
const PIE = 46

export interface Cabecera { titulo: string; subtitulo: string; evento: string; chips: string[] }

/** Reemplaza lo que las fuentes estándar no pueden dibujar (emojis, flechas, etc.) para que el PDF nunca falle */
const SUSTITUTOS: Record<string, string> = { '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '✓': 'OK', '✔': 'OK', '✗': 'X', '–': '-', '—': '-', '…': '...', '·': '·', ' ': ' ', '\t': ' ' }

export class Documento {
  private constructor(
    private doc: PDFDocument, private normal: PDFFont, private negrita: PDFFont, private logo: PDFImage,
    private cab: Cabecera, private permitidos: Set<number>,
  ) {}
  private pagina!: PDFPage
  private y = 0
  private paginas: PDFPage[] = []

  static async crear(cab: Cabecera, generadoPor: string, fecha: string): Promise<Documento> {
    const doc = await PDFDocument.create()
    doc.setTitle(`${cab.titulo} - ${cab.evento}`)
    doc.setAuthor('Dropi · PR, Ecosistema y Eventos')
    doc.setCreator('Tejido')
    const normal = await doc.embedFont(StandardFonts.Helvetica)
    const negrita = await doc.embedFont(StandardFonts.HelveticaBold)
    const logo = await doc.embedPng(Buffer.from(LOGO_DROPI_PNG_BASE64, 'base64'))
    const d = new Documento(doc, normal, negrita, logo, cab, new Set(normal.getCharacterSet()))
    d.generadoPor = generadoPor; d.fecha = fecha
    d.nuevaPagina(true)
    return d
  }
  private generadoPor = ''
  private fecha = ''

  private limpiar(t: string): string {
    let o = ''
    for (const ch of t.replace(/\r/g, '')) {
      const c = SUSTITUTOS[ch] ?? ch
      for (const x of c) o += x === '\n' || this.permitidos.has(x.codePointAt(0)!) ? x : '?'
    }
    return o
  }

  // ───── páginas ─────
  private nuevaPagina(primera = false) {
    const p = this.doc.addPage([W, H]); this.pagina = p; this.paginas.push(p)
    if (primera) {
      p.drawRectangle({ x: 0, y: H - 112, width: W, height: 112, color: NEGRO })
      p.drawRectangle({ x: 0, y: H - 116, width: W / 2, height: 4, color: NARANJA })
      p.drawRectangle({ x: W / 2, y: H - 116, width: W / 2, height: 4, color: NARANJA_CLARO })
      const lh = 34, lw = lh * (735 / 240)
      p.drawImage(this.logo, { x: M, y: H - 22 - lh - 8, width: lw, height: lh })
      const t = this.limpiar(this.cab.titulo.toUpperCase())
      p.drawText(t, { x: W - M - this.negrita.widthOfTextAtSize(t, 9), y: H - 36, size: 9, font: this.negrita, color: NARANJA_CLARO })
      const s = this.limpiar(this.cab.subtitulo)
      p.drawText(s, { x: W - M - this.normal.widthOfTextAtSize(s, 8.5), y: H - 50, size: 8.5, font: this.normal, color: rgb(0.78, 0.78, 0.78) })
      this.y = H - 112 - 30
      // nombre del evento
      for (const linea of this.partir(this.cab.evento, this.negrita, 20, ANCHO)) {
        p.drawText(linea, { x: M, y: this.y, size: 20, font: this.negrita, color: NEGRO }); this.y -= 25
      }
      this.y += 4
      // chips
      let x = M
      for (const c of this.cab.chips.filter(Boolean)) {
        const txt = this.limpiar(c), w = this.normal.widthOfTextAtSize(txt, 8.5) + 16
        if (x + w > W - M) { x = M; this.y -= 22 }
        p.drawRectangle({ x, y: this.y - 14, width: w, height: 19, color: FONDO, borderColor: LINEA, borderWidth: 0.6 })
        p.drawText(txt, { x: x + 8, y: this.y - 8, size: 8.5, font: this.normal, color: TEXTO })
        x += w + 6
      }
      this.y -= 34
    } else {
      p.drawRectangle({ x: 0, y: H - 38, width: W, height: 38, color: NEGRO })
      p.drawRectangle({ x: 0, y: H - 41, width: W, height: 3, color: NARANJA })
      const lh = 16
      p.drawImage(this.logo, { x: M, y: H - 27, width: lh * (735 / 240), height: lh })
      const e = this.limpiar(this.cab.evento.length > 70 ? this.cab.evento.slice(0, 67) + '...' : this.cab.evento)
      p.drawText(e, { x: W - M - this.normal.widthOfTextAtSize(e, 8), y: H - 24, size: 8, font: this.normal, color: rgb(0.78, 0.78, 0.78) })
      this.y = H - 38 - 28
    }
  }

  private asegurar(alto: number) {
    if (this.y - alto < PIE + 14) this.nuevaPagina()
  }

  private partir(texto: string, fuente: PDFFont, tam: number, ancho: number): string[] {
    const out: string[] = []
    for (const parrafo of this.limpiar(texto).split('\n')) {
      let linea = ''
      for (const palabra of parrafo.split(' ')) {
        let pal = palabra
        // palabras más largas que la línea (URLs): se parten
        while (fuente.widthOfTextAtSize(pal, tam) > ancho) {
          let n = pal.length
          while (n > 1 && fuente.widthOfTextAtSize(pal.slice(0, n), tam) > ancho) n--
          if (linea) { out.push(linea); linea = '' }
          out.push(pal.slice(0, n)); pal = pal.slice(n)
        }
        const prueba = linea ? `${linea} ${pal}` : pal
        if (fuente.widthOfTextAtSize(prueba, tam) <= ancho) linea = prueba
        else { out.push(linea); linea = pal }
      }
      out.push(linea)
    }
    return out
  }

  // ───── bloques ─────
  seccion(titulo: string) {
    this.asegurar(110) // el título nunca queda solo al final de la página
    this.y -= 6
    this.pagina.drawRectangle({ x: M, y: this.y - 3, width: 4, height: 15, color: NARANJA })
    this.pagina.drawText(this.limpiar(titulo), { x: M + 11, y: this.y, size: 12.5, font: this.negrita, color: NEGRO })
    this.y -= 9
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: W - M, y: this.y }, thickness: 0.6, color: LINEA })
    this.y -= 14
  }

  /** Rejilla de datos: etiqueta pequeña arriba y valor debajo */
  datos(items: [string, string | null | undefined][], columnas = 2) {
    const filas = items.filter(([, v]) => v != null && String(v).trim() !== '')
    const colW = ANCHO / columnas
    for (let i = 0; i < filas.length; i += columnas) {
      const grupo = filas.slice(i, i + columnas)
      const lineas = grupo.map(([, v]) => this.partir(String(v), this.normal, 10, colW - 12))
      const alto = 12 + Math.max(...lineas.map((l) => l.length)) * 13 + 6
      this.asegurar(alto)
      grupo.forEach(([k], j) => {
        const x = M + j * colW
        this.pagina.drawText(this.limpiar(k.toUpperCase()), { x, y: this.y, size: 7, font: this.negrita, color: GRIS })
        lineas[j]!.forEach((l, n) => this.pagina.drawText(l, { x, y: this.y - 12 - n * 13, size: 10, font: this.normal, color: TEXTO }))
      })
      this.y -= alto
    }
  }

  /** Texto largo con su etiqueta */
  parrafo(etiqueta: string, texto: string | null | undefined) {
    if (!texto || !texto.trim()) return
    const lineas = this.partir(texto, this.normal, 10, ANCHO)
    this.asegurar(26)
    this.pagina.drawText(this.limpiar(etiqueta.toUpperCase()), { x: M, y: this.y, size: 7, font: this.negrita, color: GRIS })
    this.y -= 13
    for (const l of lineas) {
      this.asegurar(14)
      this.pagina.drawText(l, { x: M, y: this.y, size: 10, font: this.normal, color: TEXTO }); this.y -= 13.5
    }
    this.y -= 6
  }

  nota(texto: string) {
    const lineas = this.partir(texto, this.normal, 8.5, ANCHO - 16)
    const alto = lineas.length * 11.5 + 12
    this.asegurar(alto + 4)
    this.pagina.drawRectangle({ x: M, y: this.y - alto + 9, width: ANCHO, height: alto, color: FONDO })
    this.pagina.drawRectangle({ x: M, y: this.y - alto + 9, width: 3, height: alto, color: NARANJA })
    lineas.forEach((l, n) => this.pagina.drawText(l, { x: M + 11, y: this.y - 3 - n * 11.5, size: 8.5, font: this.normal, color: GRIS }))
    this.y -= alto + 8
  }

  tabla(encabezados: string[], filas: string[][], anchos: number[]) {
    if (filas.length === 0) return
    const total = anchos.reduce((a, b) => a + b, 0)
    const cols = anchos.map((a) => (a / total) * ANCHO)
    const dibujarEncabezado = () => {
      this.asegurar(24)
      this.pagina.drawRectangle({ x: M, y: this.y - 6, width: ANCHO, height: 19, color: NEGRO })
      let x = M
      encabezados.forEach((e, i) => { this.pagina.drawText(this.limpiar(e.toUpperCase()), { x: x + 6, y: this.y - 0.5, size: 7, font: this.negrita, color: BLANCO }); x += cols[i]! })
      this.y -= 22
    }
    dibujarEncabezado()
    filas.forEach((fila, r) => {
      const lineas = fila.map((c, i) => this.partir(c ?? '', this.normal, 9, cols[i]! - 12))
      const alto = Math.max(...lineas.map((l) => l.length)) * 12 + 8
      if (this.y - alto < PIE + 14) { this.nuevaPagina(); dibujarEncabezado() }
      if (r % 2 === 0) this.pagina.drawRectangle({ x: M, y: this.y - alto + 10, width: ANCHO, height: alto, color: FONDO })
      let x = M
      lineas.forEach((ls, i) => { ls.forEach((l, n) => this.pagina.drawText(l, { x: x + 6, y: this.y - 1 - n * 12, size: 9, font: this.normal, color: TEXTO })); x += cols[i]! })
      this.y -= alto
    })
    this.y -= 8
  }

  espacio(n = 8) { this.y -= n }

  /** Pie de página y numeración; devuelve el PDF */
  async terminar(): Promise<Uint8Array> {
    const n = this.paginas.length
    this.paginas.forEach((p, i) => {
      p.drawLine({ start: { x: M, y: PIE }, end: { x: W - M, y: PIE }, thickness: 0.6, color: LINEA })
      p.drawText(this.limpiar(`Dropi · PR, Ecosistema y Eventos · Documento generado por ${this.generadoPor} el ${this.fecha}`), { x: M, y: PIE - 14, size: 7.5, font: this.normal, color: GRIS })
      const num = `${i + 1} / ${n}`
      p.drawText(num, { x: W - M - this.normal.widthOfTextAtSize(num, 8), y: PIE - 14, size: 8, font: this.negrita, color: NARANJA })
      p.drawText('Documento confidencial', { x: M, y: PIE - 25, size: 7, font: this.normal, color: rgb(0.6, 0.6, 0.6) })
    })
    return this.doc.save()
  }
}
