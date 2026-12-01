// src/components/Cuentas/SeccionCuenta.jsx
//
// v2.953.0: una sección plegable del detalle de la cuenta. El encabezado
// entero se toca (no solo la flecha), dice qué hay adentro aunque esté
// cerrada (`resumen`) y cada sección tiene su tinte para que se vea dónde
// empieza y dónde termina. Plegada solo se ESCONDE: lo de adentro sigue
// montado, así un filtro o un número no se pierden al cerrarla.
// v2.954.0: es una tarjeta (borde redondeado): apiladas con border-b no se
// veía dónde terminaba una y empezaba la otra.
const TONOS = {
  blue:    { caja: 'bg-sky-50/70 border-sky-200',        titulo: 'text-sky-900',     sub: 'text-sky-800',     hover: 'hover:bg-sky-100/70' },
  orange:  { caja: 'bg-orange-50/70 border-orange-200',  titulo: 'text-orange-900',  sub: 'text-orange-800',  hover: 'hover:bg-orange-100/70' },
  emerald: { caja: 'bg-emerald-50/70 border-emerald-200', titulo: 'text-emerald-900', sub: 'text-emerald-800', hover: 'hover:bg-emerald-100/70' },
  gray:    { caja: 'bg-gray-50 border-gray-200',         titulo: 'text-gray-800',    sub: 'text-gray-600',    hover: 'hover:bg-gray-100' },
}

export default function SeccionCuenta({ id, icono, titulo, resumen = null, derecha = null, tono = 'gray',
                                        abierta, onAlternar, children, className = '' }) {
  const t = TONOS[tono] || TONOS.gray
  return (
    <section className={`rounded-xl border overflow-hidden ${t.caja} ${className}`} data-seccion-cuenta={id} data-abierta={abierta ? 'si' : 'no'}>
      <button type="button" onClick={() => onAlternar(!abierta)} aria-expanded={abierta}
              className={`w-full px-4 py-2.5 text-left transition-colors ${t.hover}`} data-alternar-seccion={id}>
        <span className="flex items-center justify-between gap-2">
          <span className={`text-aux font-semibold min-w-0 truncate ${t.titulo}`}>{icono} {titulo}</span>
          <span className="flex items-center gap-2 flex-shrink-0">
            {derecha}
            <span className={`text-nota ${t.sub}`}>{abierta ? 'Ocultar' : 'Ver'}</span>
            <span aria-hidden className={`text-aux ${t.sub} inline-block transition-transform ${abierta ? 'rotate-180' : ''}`}>▾</span>
          </span>
        </span>
        {resumen && <span className={`block text-nota mt-0.5 ${t.sub} break-words`}>{resumen}</span>}
      </button>
      <div className={abierta ? 'px-4 pb-3' : 'hidden'}>{children}</div>
    </section>
  )
}
