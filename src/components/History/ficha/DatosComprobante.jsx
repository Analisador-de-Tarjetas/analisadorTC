// src/components/History/ficha/DatosComprobante.jsx
//
// v2.836.0: 🧾 lo técnico del comprobante (alias, banco, CBU/CVU, CUIT,
// números de operación, archivo). Se lee para auditar, no para entender el
// movimiento: por eso va al final y plegado.
export function camposDelComprobante(c = {}, { efectivo = false } = {}) {
  const f = []
  const poner = (label, value, largo = false) => { if (value) f.push({ label, value: String(value), largo }) }
  if (!efectivo) {
    poner('Alias emisor', c.alias_emisor)
    poner('Alias receptor', c.alias_receptor)
    poner('Banco origen', c.banco_origen)
    poner('Banco destino', c.banco_destino)
    poner('CBU/CVU origen', c.cbu_origen, true)
    poner('CBU/CVU destino', c.cbu_destino, true)
    poner('CUIT/CUIL origen', c.cuit_cuil_origen)
    poner('CUIT/CUIL destino', c.cuit_cuil_destino)
  }
  poner('N° de operación', c.numero_operacion)
  poner('N° de transacción', c.numero_transaccion)
  poner('COELSA ID', c.coelsa_id, true)
  poner('N° de comprobante', c.numero_comprobante)
  poner('Código de autorización', c.codigo_autorizacion)
  poner('Archivo', c.nombreArchivo, true)
  return f
}

export default function DatosComprobante({ c, efectivo }) {
  const campos = camposDelComprobante(c, { efectivo })
  if (!campos.length && !/^https?:\/\//.test(String(c.archivoURL || ''))) {
    return <p className="text-aux text-gray-500">El comprobante no trae datos técnicos.</p>
  }
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2" data-datos-comprobante>
      {campos.map(x => (
        <div key={x.label} className={x.largo ? 'col-span-2' : ''}>
          <p className="text-nota text-gray-500">{x.label}</p>
          <p className="text-aux text-gray-800 font-medium break-all">{x.value}</p>
        </div>
      ))}
      {/^https?:\/\//.test(String(c.archivoURL || '')) && (
        <a href={c.archivoURL} target="_blank" rel="noreferrer"
           className="col-span-2 text-aux font-semibold text-brand-700 py-2">📎 Ver el archivo del comprobante</a>
      )}
    </div>
  )
}
