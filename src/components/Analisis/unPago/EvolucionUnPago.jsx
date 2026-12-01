// src/components/Analisis/unPago/EvolucionUnPago.jsx
//
// v2.860.0: 📊 EVOLUCIÓN DE UN PAGO (Tarjeta → Panorama).
// v2.862.0: una sola pregunta — "¿cuánto comprábamos en 1 pago con las
// tarjetas cada mes, cómo fue cambiando y qué compras lo explican?".
// v2.932.0: cada solapa con UN trabajo y sin repetirse:
//
//   🛒 En qué se gastó  el período contra el anterior, por categoría, y por qué cambió
//   📈 Evolución        mes a mes por categoría (gráfico + tabla); tocar un mes lo abre
//   🎯 Topes            cuánto querés comprar en 1 pago por mes (v2.933.0)
//   🧾 Clasificar       la tarea: ponerle categoría a cada compra
//
// v2.933.0: es una SECCIÓN de Tarjeta (🛒 1 pago), no un modal adentro de
// Estado: es un análisis aparte.
// v2.934.0: arriba va la BARRA DE MESES de toda la app (un resumen contra el
// anterior; el que no terminó, al mismo punto). Los períodos largos (3, 6, 12,
// Todo, Elegir) quedan detrás de "⚖️ Comparar períodos". El mes de la barra es
// el de 🎯 Topes y el que abre 📈 Evolución.
// v2.941.0: 🧾 Clasificar también sigue a la barra (las compras de ESE
// resumen), y tocar el centro de la barra muestra todos los meses, como en
// Movimientos.
//
// ⚠️ Ya no hay filtros escondidos que viajan entre solapas (el "mes elegido" y
// las categorías tildadas de la v2.931 filtraban todo sin que se viera). Lo
// que gobierna los números es la barra de arriba: período y tarjeta.
//
// ⚠️ Las compras son las del bloque "1 pago / contado" de Movimientos de
// tarjeta, por el mes del resumen (`utils/unPago.js` → `consumosTarjeta.js`).
// La pantalla no calcula plata. Escribe solo en el hogar —la clasificación del
// análisis (`clasificacionUnPago`) y los topes (`topesUnPago`)—, nunca un movimiento.
import { useEffect, useMemo, useState } from 'react'
import ComprobanteModal from '../../History/ComprobanteModal'
import { useDirectorio } from '../../../context/DirectorioContext'
import { useCuentas } from '../../../context/CuentasContext'
import { useCategorias } from '../../../context/CategoriasContext'
import { useHogar } from '../../../context/HogarContext'
import { useOcultarSaldos, enmascarar } from '../../../hooks/useOcultarSaldos'
import { useRecordado } from '../../../hooks/useRecordado'
import { useAnotarUso } from '../../../hooks/useUsoLocal'
import { formatMonto } from '../../../utils/dinero'
import { mesCortoKey, mesLabelKey, sumarMesesKey, mesesEntreKeys } from '../../../utils/fechasMes'
import { dateAIso, isoADDMM } from '../../../utils/tarjetas'
import { nombreDeContraparte } from '../../../utils/nombreMovimiento'
import { guardarClasificacionUnPago, guardarTopesUnPago } from '../../../services/hogarService'
import { descargarCsv, tablaACsv } from '../../../utils/exportar'
import {
  ALCANCES, NOTA_NOMINAL, periodosDelAlcance, primerMesConDatos, comprasUnPago, esMesParcial, mesDeLasComprasDeHoy,
  mesesDelRango, serieMensual, opcionesDeClasificacion, controlDeConciliacion, filasCsvUnPago, CLAVE_PENDIENTE,
  enQueSeGasto, lecturaDelGasto, categoriasPorTotal, serieDeCategorias, unMesAntes, ventanasDeCompra,
} from '../../../utils/unPago'
import BarraMeses from '../../UI/BarraMeses'
import { perTexto } from './PartesUnPago'
import { EnQueSeGasto } from './EnQueSeGasto'
import { EvolucionCategorias } from './EvolucionCategorias'
import { MovimientosUnPago } from './MovimientosUnPago'
import { TopesUnPago } from './TopesUnPago'

const SOLAPAS = [
  { id: 'gasto',      label: '🛒 En qué se gastó' },
  { id: 'evolucion',  label: '📈 Evolución' },
  { id: 'topes',      label: '🎯 Topes' },
  { id: 'clasificar', label: '🧾 Clasificar' },
]

export default function EvolucionUnPago({ hoy = new Date() }) {
  const { comprobantes = [] } = useDirectorio() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { categorias = [] } = useCategorias() || {}
  const { hogar, setHogar } = useHogar() || {}
  const { oculto } = useOcultarSaldos()
  const fmt = (n) => { const t = formatMonto(Number(n) || 0); return oculto ? enmascarar(t) : t }

  const hoyIso = dateAIso(hoy)
  const mesActual = hoyIso.slice(0, 7)
  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const porValor = useMemo(() => Object.fromEntries(categorias.map(c => [c.value, c])), [categorias])
  const labelCat = (v) => (v === CLAVE_PENDIENTE ? '⏳ Sin clasificar' : porValor[v]?.label || v)
  const opciones = useMemo(() => opcionesDeClasificacion(categorias), [categorias])
  const validas = useMemo(() => new Set(opciones.map(o => o.value)), [opciones])
  const nombreDe = (c) => nombreDeContraparte(c) || c.receptor || c.concepto || 'Sin nombre'
  const tarjetaDe = (id) => tarjetas.find(t => t.id === id)?.nombre || 'Tarjeta borrada'

  const [solapaGuardada, setSolapa] = useRecordado('gf_un_pago_solapa', 'gasto')
  const solapa = SOLAPAS.some(x => x.id === solapaGuardada) ? solapaGuardada : 'gasto'
  useAnotarUso('unPago', solapa, { label: 'Evolución de Un Pago', opciones: SOLAPAS })
  // 'mes' = la barra (un resumen contra el anterior) · 'comparar' = períodos largos
  const [modo, setModo] = useRecordado('gf_un_pago_modo', 'mes')
  // v2.959.0: arranca en el resumen donde caen las compras de HOY (después del
  // cierre, el que viene); null = seguir ese mes aunque las tarjetas carguen tarde
  const mesHoy = useMemo(() => mesDeLasComprasDeHoy(tarjetas, hoyIso, mesActual), [tarjetas, hoyIso, mesActual])
  const offsetHoy = mesesEntreKeys(mesActual, mesHoy) ?? 0
  const [offsetElegido, setOffset] = useState(null)
  const offset = offsetElegido ?? offsetHoy
  const mes = sumarMesesKey(mesActual, offset)
  const [alcance, setAlcance] = useState('3m')
  const [custom, setCustom] = useState(() => periodosDelAlcance('3m', mesActual, null))
  const [tarjetaId, setTarjetaId] = useState('')
  // 🧾 Clasificar: la barra (o todos los meses) y el estado de la lista
  const [todosMeses, setTodosMeses] = useState(false)
  const [estado, setEstado] = useState('todos')
  const [viendo, setViendo] = useState(null)
  // Lo recién guardado se ve ya, aunque el hogar se lea una vez
  const [locales, setLocales] = useState({})
  const clasificacion = useMemo(() => ({ ...(hogar?.clasificacionUnPago || {}), ...locales }), [hogar?.clasificacionUnPago, locales])
  // 🎯 lo recién guardado también se ve ya (el hogar escucha, pero en el teléfono sin señal tarda)
  const [topesLocales, setTopesLocales] = useState(null)
  const topes = topesLocales || hogar?.topesUnPago || {}
  useEffect(() => { setTopesLocales(null) }, [hogar?.topesUnPago])

  const todas = useMemo(() => comprasUnPago(comprobantes, { tarjetas, clasificacion, validas }),
    [comprobantes, tarjetas, clasificacion, validas])
  const primerMes = useMemo(() => primerMesConDatos(todas), [todas])
  const items = useMemo(() => (tarjetaId ? todas.filter(x => x.tarjetaId === tarjetaId) : todas), [todas, tarjetaId])
  const enClasificar = solapa === 'clasificar'
  const verTodos = enClasificar && todosMeses
  const mesesClasificar = useMemo(() => {
    if (!verTodos) return [mes]
    const ultimo = items.reduce((m, x) => (x.mes > m ? x.mes : m), '')
    return primerMes && ultimo ? mesesDelRango(primerMes, ultimo) : []
  }, [verTodos, mes, items, primerMes])
  const moverBarra = (n) => { setOffset(n); setTodosMeses(false) }
  const porMes = modo !== 'comparar'
  const conBarra = porMes || solapa === 'topes' || enClasificar
  const periodos = porMes
    ? { act: { desde: mes, hasta: mes }, ref: { desde: sumarMesesKey(mes, -1), hasta: sumarMesesKey(mes, -1) }, meses: 1 }
    : alcance === 'custom' ? custom : periodosDelAlcance(alcance, mesActual, primerMes)
  const tarjetasDelFiltro = useMemo(() => (tarjetaId ? tarjetas.filter(t => t.id === tarjetaId) : tarjetas), [tarjetas, tarjetaId])
  const esParcial = useMemo(() => (m) => esMesParcial(m, { mesActual, hoy: hoyIso, tarjetas: tarjetasDelFiltro }),
    [mesActual, hoyIso, tarjetasDelFiltro])

  const a = useMemo(() => {
    const opts = { esParcial, primerMes }
    // El gráfico va del período anterior hasta el último mes con compras (los
    // resúmenes que todavía no cerraron también, marcados como parciales)
    const ultimo = items.reduce((m, x) => (x.mes > m ? x.mes : m), periodos.act.hasta > mesActual ? periodos.act.hasta : mesActual)
    // Con la barra: el año que termina en el mes mirado (sin meses antes de la primera compra)
    let desde = periodos.ref.desde
    if (porMes) {
      desde = sumarMesesKey(mes, -11)
      if (primerMes && primerMes > desde) desde = primerMes < mes ? primerMes : mes
    }
    const meses = mesesDelRango(desde, ultimo)
    const serie = serieMensual(items, meses, { ...opts, hoy: hoyIso })
    const enGrafico = items.filter(x => meses.includes(x.mes))
    return { meses, serie, enGrafico, control: controlDeConciliacion(enGrafico, serie) }
  }, [items, periodos.ref.desde, periodos.act.hasta, esParcial, primerMes, mesActual, hoyIso, porMes, mes])

  // Un resumen que no terminó se compara con el anterior AL MISMO PUNTO
  const corteRef = porMes && esParcial(mes) ? unMesAntes(hoyIso) : ''
  const actTexto = perTexto(periodos.act)
  const refTexto = `${perTexto(periodos.ref)}${corteRef ? ` al mismo punto (compras hasta el ${isoADDMM(corteRef)})` : ''}`
  const gasto = useMemo(() => enQueSeGasto(items, periodos.act, periodos.ref, { nombreDe, corteRef }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, periodos.act.desde, periodos.act.hasta, periodos.ref.desde, periodos.ref.hasta, corteRef])
  const ventanas = useMemo(() => ventanasDeCompra(mes, tarjetasDelFiltro), [mes, tarjetasDelFiltro])
  const lectura = useMemo(() => lecturaDelGasto(gasto, { fmt, labelCat, actTexto, refTexto }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gasto, oculto, porValor, actTexto, refTexto])

  const guardar = async (cambios) => {
    const aplicados = await guardarClasificacionUnPago(hogar.id, cambios)
    setLocales(prev => ({ ...prev, ...aplicados }))
    setHogar?.(h => ({ ...(h || {}), clasificacionUnPago: { ...(h?.clasificacionUnPago || {}), ...aplicados } }))
  }
  const guardarTopes = async (nuevo) => {
    await guardarTopesUnPago(hogar.id, nuevo, topes)
    setTopesLocales(nuevo)
    setHogar?.(h => ({ ...(h || {}), topesUnPago: nuevo }))
  }
  // Con un mes: ese resumen en la barra. Sin mes: el de la barra, o todos si
  // se venía comparando períodos largos (la barra no estaba a la vista).
  const irAClasificar = ({ mes: m = null, pendientes = true } = {}) => {
    if (m) moverBarra(mesesEntreKeys(mesActual, m) ?? 0)
    else setTodosMeses(!porMes)
    setEstado(pendientes ? 'pendientes' : 'todos'); setSolapa('clasificar')
  }

  const textoFiltros = [tarjetaId && `Tarjeta: ${tarjetaDe(tarjetaId)}`, `Período: ${actTexto} contra ${refTexto}`].filter(Boolean)
  const exportar = () => {
    const claves = categoriasPorTotal(a.enGrafico, a.meses)
    const filasCat = serieDeCategorias(a.enGrafico, a.meses, claves)
    descargarCsv(`evolucion_un_pago_${hoyIso}.csv`, tablaACsv(filasCsvUnPago({
      serie: a.serie, items: [...a.enGrafico].sort((x, y) => x.mes.localeCompare(y.mes) || x.fecha.localeCompare(y.fecha)),
      labelCat, nombreDe, tarjetaDe, generado: hoyIso, filtros: textoFiltros,
      porCategoria: { meses: a.meses, filas: claves.map(k => ({ nombre: labelCat(k), valores: filasCat.map(f => f[k]) })) },
    })))
  }

  const mesesOpc = useMemo(() => mesesDelRango(primerMes && primerMes < mesActual ? primerMes : mesActual, mesActual).reverse(),
    [primerMes, mesActual])
  const ponerCustom = (lado, campo, v) => setCustom(c => ({ ...c, [lado]: { ...c[lado], [campo]: v } }))

  return (
    <>
      <div className="space-y-3" data-evolucion-un-pago>
        <div className="px-1">
          <p className="text-titulo font-semibold text-gray-900">🛒 Compras en 1 pago</p>
          <p className="text-aux text-gray-600">Lo que comprás con las tarjetas en un pago: en qué, cómo viene mes a mes y cuánto querés gastar.</p>
        </div>
        {/* v2.959.0: la barra de meses queda FIJA debajo del encabezado (como en
            Movimientos y en cada cuenta): se baja a las compras sin perder el mes */}
        {conBarra && (
          <div className="sticky top-14 z-30 -mx-4 px-4 sm:-mx-6 sm:px-6 py-1 bg-gray-50" data-barra-un-pago-fija>
            <div data-barra-un-pago={verTodos ? 'todos' : mes}>
              <BarraMeses offset={offset} onOffset={moverBarra}
                          onCentro={enClasificar ? () => setTodosMeses(v => !v) : () => moverBarra(null)}
                          label={verTodos ? '📅 Todos los meses' : `Resumen de ${mesLabelKey(mes)}`}
                          subLabel={verTodos ? 'tocá para volver al mes'
                            : `${esParcial(mes) ? 'todavía no cerró' : 'cerrado'}${mes === mesHoy ? ' · acá caen las compras de hoy' : ''}${enClasificar ? ' · tocá para ver todos' : ''}`} />
            </div>
          </div>
        )}
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-2 space-y-2" data-contexto-un-pago>
          {!conBarra && (
            <div className="flex flex-wrap items-center gap-1.5" data-filtro-alcance>
              {ALCANCES.filter(o => o.id !== '1m').map(o => (
                <button key={o.id} type="button" onClick={() => setAlcance(o.id)} aria-pressed={alcance === o.id} data-alcance={o.id}
                        className={`px-2.5 py-2 rounded-full text-aux border ${alcance === o.id ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {o.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <select className="input w-auto" value={tarjetaId} onChange={(e) => setTarjetaId(e.target.value)} aria-label="Tarjeta" data-filtro-tarjeta>
              <option value="">💳 Todas las tarjetas</option>
              {tarjetas.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
            {solapa !== 'topes' && !enClasificar && (
              <button type="button" onClick={() => setModo(porMes ? 'comparar' : 'mes')} aria-pressed={!porMes}
                      data-modo-comparar={porMes ? 'no' : 'si'}
                      className={`px-2.5 py-2 rounded-full text-aux border ${!porMes ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-gray-700 border-gray-300'}`}>
                {porMes ? '⚖️ Comparar períodos' : '📅 Volver a un mes'}
              </button>
            )}
            <button type="button" onClick={exportar} data-exportar-csv
                    className="px-2.5 py-2 rounded-full text-aux border bg-white text-gray-600 border-gray-200">⬇️ CSV</button>
          </div>
          {!porMes && alcance === 'custom' && solapa !== 'topes' && !enClasificar && (
            <div className="grid grid-cols-2 gap-2" data-periodo-propio>
              {[['act', 'Actual'], ['ref', 'Contra']].map(([lado, nombre]) => (
                <div key={lado} className="space-y-1">
                  <p className="text-aux font-semibold text-gray-700">{nombre}</p>
                  {['desde', 'hasta'].map(campo => (
                    <select key={campo} className="input" value={custom[lado][campo]} aria-label={`${nombre} ${campo}`}
                            onChange={(e) => ponerCustom(lado, campo, e.target.value)}>
                      {mesesOpc.map(m => <option key={m} value={m}>{campo} {mesCortoKey(m, { anio: true })}</option>)}
                    </select>
                  ))}
                </div>
              ))}
            </div>
          )}
          {solapa !== 'topes' && !enClasificar && (
            <p className="text-aux text-gray-700" data-periodos>
              Mirando <strong>{actTexto}</strong> contra <strong>{refTexto}</strong>
              {tarjetaId && <> · 💳 {tarjetaDe(tarjetaId)}</>}
              {!porMes && alcance !== 'custom' && <span className="text-nota text-gray-500"> · meses completos; <span className="capitalize">{mesCortoKey(mesActual)}</span> va en 📈 Evolución (parcial)</span>}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-gray-100 rounded-xl" role="tablist" data-solapas>
          {SOLAPAS.map(x => (
            <button key={x.id} type="button" role="tab" aria-selected={solapa === x.id} onClick={() => setSolapa(x.id)} data-solapa={x.id}
                    className={`px-1 py-2 rounded-lg text-aux font-semibold leading-tight ${solapa === x.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
              {x.label}
            </button>
          ))}
        </div>

        {solapa === 'gasto' && (
          <EnQueSeGasto d={gasto} lectura={lectura} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe}
                        onVer={setViendo} onClasificar={() => irAClasificar()} actTexto={actTexto} refTexto={refTexto}
                        ventanas={porMes ? ventanas : []} />
        )}
        {solapa === 'evolucion' && (
          <EvolucionCategorias items={a.enGrafico} meses={a.meses} serie={a.serie} esParcial={esParcial} hoy={hoyIso}
                               mesInicial={porMes ? mes : null}
                               primerMes={primerMes} control={a.control} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe}
                               tarjetaDe={tarjetaDe} onVer={setViendo} onClasificarMes={(m) => irAClasificar({ mes: m })} />
        )}
        {solapa === 'topes' && (
          <TopesUnPago items={todas} tarjetas={tarjetas} hoy={hoyIso} mesActual={mesActual} topes={topes} onGuardar={guardarTopes}
                       mes={mes} onIrAMes={(m) => moverBarra(mesesEntreKeys(mesActual, m) ?? 0)}
                       opciones={opciones} labelCat={labelCat} fmt={fmt} filtroTarjeta={tarjetaId ? tarjetaDe(tarjetaId) : ''} />
        )}
        {solapa === 'clasificar' && (
          <MovimientosUnPago items={items} meses={mesesClasificar} titulo={verTodos
                               ? `Todos los meses${mesesClasificar.length ? ` (${perTexto({ desde: mesesClasificar[0], hasta: mesesClasificar[mesesClasificar.length - 1] })})` : ''}`
                               : `Resumen de ${mesLabelKey(mes)}`}
                             estado={estado} onEstado={setEstado}
                             opciones={opciones} validas={validas} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe}
                             tarjetaDe={tarjetaDe} onGuardar={guardar} onVer={setViendo}
                             bloques={hogar?.bloquesCategoria} />
        )}
        <p className="text-nota text-gray-500">
          Cada mes es el del resumen que cobra la compra, igual que en Movimientos de tarjeta (no el de la fecha de compra). {NOTA_NOMINAL}
        </p>
      </div>
      {viendo && <ComprobanteModal comprobante={viendo} onClose={() => setViendo(null)} />}
    </>
  )
}
