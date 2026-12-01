// src/components/UI/NombreConAlias.jsx
// Renderiza "nombre + alias" con jerarquía invertida:
//   - Si HAY alias → el alias va ARRIBA grande, el nombre técnico abajo chiquito
//   - Si NO HAY alias → solo nombre normal
//
// El alias puede venir de dos lugares:
//   1) Del propio comprobante (alias_emisor / alias_receptor)
//   2) De la agenda (contactos/comercios) si hay match por nombre

export default function NombreConAlias({
  nombre,
  aliasComprobante,     // alias guardado en el comprobante (si lo hay)
  aliasAgenda,          // alias del contacto/comercio en la agenda (si lo hay)
  size = 'normal',      // 'normal' | 'small'
}) {
  if (!nombre && !aliasComprobante && !aliasAgenda) {
    return <span className="text-gray-500">—</span>
  }

  // Prioridad: alias del comprobante > alias de la agenda
  const alias = aliasComprobante || aliasAgenda

  if (alias) {
    return (
      <div className="min-w-0">
        <p className={`font-medium text-brand-700 font-mono truncate ${size === 'small' ? 'text-aux' : 'text-cuerpo'}`}>
          @{alias}
        </p>
        {nombre && (
          <p className="text-aux text-gray-500 truncate">{nombre}</p>
        )}
      </div>
    )
  }

  // Sin alias: solo nombre
  return (
    <div className="min-w-0">
      <p className={`text-gray-900 font-medium truncate ${size === 'small' ? 'text-aux' : 'text-cuerpo'}`}>
        {nombre}
      </p>
    </div>
  )
}

/**
 * Helper para buscar el alias de un nombre en la agenda.
 * Acepta una sola lista o un array de listas (busca en todas).
 * Devuelve el primer alias encontrado.
 */
export function buscarAliasEnAgenda(nombre, listaOListas) {
  if (!nombre) return null

  // Soportar tanto una lista única como un array de listas
  const listas = Array.isArray(listaOListas) && Array.isArray(listaOListas[0])
    ? listaOListas
    : [listaOListas]

  const norm = nombre.trim().toUpperCase()
  for (const lista of listas) {
    if (!lista?.length) continue
    const match = lista.find(item =>
      item.nombre?.trim().toUpperCase() === norm
    )
    if (match?.alias?.trim()) return match.alias.trim()
  }
  return null
}
