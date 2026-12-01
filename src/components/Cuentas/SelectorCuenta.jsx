// src/components/Cuentas/SelectorCuenta.jsx
// Selector reutilizable de cuenta del hogar.
// Puede filtrar por tipos compatibles con un tipo de comprobante.

import { useEffect, useState } from 'react'
import { useMemo } from 'react'
import { useCuentas } from '../../context/CuentasContext'
import { useHogar }   from '../../context/HogarContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { usoDeCuentas, ordenarPorUso } from '../../utils/usoCuentas'   // v2.327.0
import { formatMonto } from '../../utils/dinero'
import { puedePagar } from '../../utils/saldos' // v2.486.0
import { manejaMoneda } from '../../utils/bimonetaria' // v2.883.0
import { useRecordado } from '../../hooks/useRecordado' // v3.6.0

// v3.6.0: cómo se elige la cuenta donde va `porPersona`. Del teléfono.
export const CLAVE_VISTA_SELECTOR_CUENTA = 'gf_selector_cuenta_vista'

/**
 * @param value - id de la cuenta seleccionada
 * @param onChange - callback(id | null)
 * @param label - texto arriba del select
 * @param placeholder - opción vacía
 * @param tiposCompatibles - array de tipos de cuenta a mostrar (opcional).
 *                          Si es null/undefined, muestra todas.
 * @param autoSeleccionar - si true, y hay solo 1 cuenta compatible, la elige sola
 * @param soloConSaldo - v2.486.0: esconde las cuentas en cero. Va SOLO donde la
 *                       cuenta es de dónde SALE la plata de un gasto: para un
 *                       ingreso una cuenta en cero es perfectamente válida (es
 *                       justo la que está por recibir la plata).
 */
export default function SelectorCuenta({
  value,
  onChange,
  label = 'Cuenta',
  placeholder = '— Sin cuenta —',
  tiposCompatibles = null,
  autoSeleccionar = false,
  soloConSaldo = false,
  monedaSaldo = null, // v2.744.0: con qué moneda se paga — se mira el saldo en ESA
  filtro = null, // función opcional (cuenta) => bool para restringir opciones
  moneda = null, // v2.883.0: solo las cuentas con saldo en ESA moneda (principal o extra)
  // v3.6.0: 👤 primero la PERSONA (un tile por cada una) y después su cuenta,
  // en vez de un desplegable con las veinte. Se puede volver a la lista.
  porPersona = false,
}) {
  const { cuentas: cuentasTodas } = useCuentas()
  const cuentasBase = filtro ? cuentasTodas.filter(filtro) : cuentasTodas
  const dir = useDirectorio()
  // v2.327.0: las que más usás, arriba. Se calcula una vez por lista de
  // movimientos, no en cada render del select.
  const uso = useMemo(() => usoDeCuentas(dir?.comprobantes || []), [dir?.comprobantes])
  const cuentas = useMemo(() => ordenarPorUso(cuentasBase, uso), [cuentasBase, uso])
  const { hogar }   = useHogar()
  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  const [mostrarTodas, setMostrarTodas] = useState(false)
  const [vista, setVista] = useRecordado(CLAVE_VISTA_SELECTOR_CUENTA, 'personas')
  const enTiles = porPersona && vista !== 'lista'
  const [persona, setPersona] = useState(null)   // el tile abierto
  const [cambiando, setCambiando] = useState(false)

  // Filtrar por tipos compatibles si aplica y no está el toggle "ver todas".
  //
  // v2.486.0: y también las cuentas EN CERO cuando la plata sale de acá. Una
  // lista de doce cuentas donde la mitad están en $0 hace buscar entre
  // opciones que no se pueden elegir.
  //
  // ⚠️ Es un filtro, NO una prohibición, y por dos razones concretas:
  //   · el saldo es el de HOY, y un gasto del mes pasado bien puede salir de
  //     una cuenta que hoy quedó en cero;
  //   · la cuenta YA ELEGIDA nunca se esconde — si no, editar un movimiento
  //     viejo le borraría la cuenta sin avisar.
  // Para todo lo demás está "ver todas las cuentas", que ya existía.
  const cuentasFiltradas = mostrarTodas ? cuentas : cuentas.filter(c => {
    if (c.id === value) return true
    if (tiposCompatibles && !tiposCompatibles.includes(c.tipo)) return false
    if (soloConSaldo && !puedePagar(c, monedaSaldo)) return false
    if (moneda && !manejaMoneda(c, moneda)) return false
    return true
  })

  const hayFiltroActivo = (tiposCompatibles || soloConSaldo || moneda) && !mostrarTodas
  const hayOcultas = hayFiltroActivo && cuentas.length > cuentasFiltradas.length
  // Qué se filtró, para poder decirlo. "Filtrado por tipo compatible" arriba de
  // una lista a la que además le faltan las cuentas vacías es una explicación
  // incompleta, y el que la lee busca su cuenta donde no está.
  const porQue = tiposCompatibles && soloConSaldo ? 'por tipo de cuenta y saldo'
    : soloConSaldo ? 'las cuentas sin saldo'
    : moneda && moneda !== 'ARS' ? `por tipo y cuentas con ${moneda}`
    : 'por tipo compatible'

  // Auto-selección: si hay solo una cuenta compatible y no hay valor elegido, elegirla
  useEffect(() => {
    if (!autoSeleccionar) return
    if (value) return
    if (cuentasFiltradas.length === 1) {
      onChange(cuentasFiltradas[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiposCompatibles, moneda, cuentasFiltradas.length, autoSeleccionar])

  // ─── v3.6.0: los grupos por persona (lo sin dueño conocido, "Del hogar") ───
  const saldoDe = (c) => `${formatMonto(c.saldoActual || 0, c.moneda)}${Object.entries(c.saldosExtra || {}).map(([m, v]) => ` · ${formatMonto(v, m)}`).join('')}`
  const uids = new Set(miembros.map(m => m.uid))
  const grupos = [
    ...miembros.map(m => ({ id: m.uid, nombre: m.nombre, cuentas: cuentasFiltradas.filter(c => c.propietario === m.uid) })),
    { id: '__hogar', nombre: 'Del hogar', cuentas: cuentasFiltradas.filter(c => !uids.has(c.propietario)) },
  ].filter(g => g.cuentas.length > 0)
  const elegida = value ? cuentasTodas.find(c => c.id === value) : null
  const grupoAbierto = grupos.find(g => g.id === persona) || (grupos.length === 1 ? grupos[0] : null)
  const elegir = (id) => { onChange(id); setCambiando(false); setPersona(null) }

  return (
    <div data-selector-cuenta={enTiles ? 'personas' : 'lista'}>
      <div className="flex items-baseline justify-between gap-2">
        <label className="label">{label}</label>
        {porPersona && (
          <button type="button" data-alternar-vista-cuenta
                  onClick={() => { setVista(enTiles ? 'lista' : 'personas'); setPersona(null); setCambiando(false) }}
                  className="text-nota font-semibold text-brand-700 py-2 -my-2">
            {enTiles ? '☰ Ver como lista' : '👤 Ver por persona'}
          </button>
        )}
      </div>
      {enTiles ? (
        elegida && !cambiando ? (
          <div className="flex items-center gap-2 rounded-xl border border-brand-300 bg-brand-50 px-3 py-2" data-cuenta-elegida={elegida.id}>
            <span className="min-w-0 flex-1">
              <span className="block text-cuerpo font-semibold text-gray-900 truncate">{elegida.icono} {elegida.nombre}</span>
              <span className="block text-aux text-gray-600 truncate">
                {miembros.find(m => m.uid === elegida.propietario)?.nombre || 'Del hogar'} · {saldoDe(elegida)}
              </span>
            </span>
            <button type="button" data-cambiar-cuenta
                    onClick={() => { setCambiando(true); setPersona(uids.has(elegida.propietario) ? elegida.propietario : '__hogar') }}
                    className="flex-shrink-0 px-3 py-2 rounded-lg bg-white border border-gray-300 text-aux font-semibold text-gray-800 hover:bg-gray-50">
              Cambiar
            </button>
          </div>
        ) : grupoAbierto ? (
          <div className="rounded-xl border border-gray-200 p-2 space-y-1.5" data-cuentas-de-persona={grupoAbierto.id}>
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-aux font-semibold text-gray-800 truncate">👤 {grupoAbierto.nombre}</p>
              {grupos.length > 1 && (
                <button type="button" onClick={() => setPersona(null)} data-volver-a-personas
                        className="text-aux font-semibold text-brand-700 px-2 py-2 -my-1">‹ Otra persona</button>
              )}
            </div>
            {grupoAbierto.cuentas.map(c => (
              <button key={c.id} type="button" onClick={() => elegir(c.id)} data-cuenta-opcion={c.id}
                      aria-pressed={c.id === value}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                        c.id === value ? 'border-brand-400 bg-brand-50' : 'border-gray-200 bg-white hover:border-brand-300'}`}>
                <span className="text-aux font-semibold text-gray-900 truncate min-w-0">{c.icono} {c.nombre}</span>
                <span className="text-aux text-gray-600 tabular-nums flex-shrink-0">{saldoDe(c)}</span>
              </button>
            ))}
          </div>
        ) : grupos.length > 0 ? (
          <div className="grid grid-cols-2 gap-2" data-personas-cuenta>
            {grupos.map(g => (
              <button key={g.id} type="button" onClick={() => setPersona(g.id)} data-persona-cuenta={g.id}
                      className="rounded-xl border-2 border-gray-200 bg-white hover:border-brand-400 px-3 py-3 text-left transition-colors">
                <span className="block text-cuerpo font-semibold text-gray-900 truncate">👤 {g.nombre}</span>
                <span className="block text-aux text-gray-600">{g.cuentas.length} {g.cuentas.length === 1 ? 'cuenta' : 'cuentas'}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-aux text-gray-600">{placeholder}</p>
        )
      ) : (
      <select className="input" value={value || ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{placeholder}</option>
        {miembros.map(m => {
          const cuentasMiembro = cuentasFiltradas.filter(c => c.propietario === m.uid)
          if (cuentasMiembro.length === 0) return null
          return (
            <optgroup key={m.uid} label={m.nombre}>
              {cuentasMiembro.map(c => (
                <option key={c.id} value={c.id}>
                  {c.icono} {c.nombre} — {formatMonto(c.saldoActual || 0, c.moneda)}{Object.entries(c.saldosExtra || {}).map(([m, v]) => ` · ${formatMonto(v, m)}`).join('')}
                </option>
              ))}
            </optgroup>
          )
        })}
      </select>
      )}

      {hayFiltroActivo && cuentasFiltradas.length === 0 && (
        <p className="text-aux text-amber-600 mt-1 flex items-center gap-1">
          ⚠️ No hay cuentas para elegir (filtrado {porQue}).
          <button type="button" onClick={() => setMostrarTodas(true)} className="text-brand-600 underline">
            Ver todas
          </button>
        </p>
      )}
      {hayFiltroActivo && cuentasFiltradas.length > 0 && hayOcultas && (
        <p className="text-aux text-gray-500 mt-1 flex items-center gap-1">
          💡 {soloConSaldo && !tiposCompatibles ? 'Se esconden' : 'Filtrado'} {porQue}.
          <button type="button" onClick={() => setMostrarTodas(true)} className="text-brand-600 underline">
            Ver todas las cuentas
          </button>
        </p>
      )}
      {mostrarTodas && (tiposCompatibles || soloConSaldo || moneda) && (
        <p className="text-aux text-gray-500 mt-1">
          <button type="button" onClick={() => setMostrarTodas(false)} className="text-brand-600 underline">
            Volver al filtro
          </button>
        </p>
      )}
    </div>
  )
}
