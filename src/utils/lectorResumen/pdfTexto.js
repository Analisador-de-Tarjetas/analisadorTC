// src/utils/lectorResumen/pdfTexto.js
// Analisador: saca el texto de un PDF EN EL NAVEGADOR (pdf.js). El archivo no sale del teléfono.
// Rearma los renglones juntando los pedazos de texto que están a la misma altura, de izquierda
// a derecha: así "05/11/26  FRAVEGA  C.02/06  20.000,00" queda en UNA línea, como se ve.
// Un PDF escaneado (una foto) no trae texto: devuelve vacío y la pantalla lo avisa.

export async function textoDelPdf(archivo) {
  const pdfjs = await import('pdfjs-dist')
  const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.js?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const datos = new Uint8Array(await archivo.arrayBuffer())
  const doc = await pdfjs.getDocument({ data: datos }).promise
  const paginas = []
  for (let n = 1; n <= doc.numPages; n++) {
    const pag = await doc.getPage(n)
    const { items } = await pag.getTextContent()
    paginas.push(armarRenglones(items))
  }
  return paginas.join('\n')
}

/** Pura (se prueba sin PDF): items de pdf.js → texto con un renglón por altura. */
export function armarRenglones(items, tolerancia = 2.5) {
  const filas = []
  for (const it of items) {
    const s = String(it.str ?? '')
    if (!s.trim()) continue
    const x = it.transform[4], y = it.transform[5]
    let fila = filas.find(f => Math.abs(f.y - y) <= tolerancia)
    if (!fila) { fila = { y, partes: [] }; filas.push(fila) }
    fila.partes.push({ x, s, ancho: it.width || 0 })
  }
  filas.sort((a, b) => b.y - a.y)   // en PDF, y crece hacia arriba
  return filas.map(f => {
    f.partes.sort((a, b) => a.x - b.x)
    let out = '', fin = null
    for (const p of f.partes) {
      if (fin != null) out += (p.x - fin > 12 ? '   ' : p.x - fin > 1 ? ' ' : '')
      out += p.s
      fin = p.x + p.ancho
    }
    return out.trim()
  }).join('\n')
}
