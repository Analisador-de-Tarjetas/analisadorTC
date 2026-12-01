// src/components/Analisis/PanoramaTarjetas.jsx
// v2.244.0: junta "Análisis final" y "Estadísticas" bajo un solo botón del
// menú de Tarjeta, como dos solapas — antes competían como dos botones al
// mismo nivel cuando en realidad son la misma familia (mirar los números,
// no cargar ni pagar nada), y lo único que las distingue es la ESCALA DE
// TIEMPO: una es la foto de este mes, la otra es la tendencia de varios
// meses. Por eso las solapas se llaman por eso y no por "resumen" o
// "análisis" — esos nombres ya se usan en otro lado del menú (📊 Resumen del
// hogar, 🤖 Analizar con IA) y generaban confusión.
import { useState } from 'react'
import { NOMBRES } from '../../data/nombres' // v2.896.0
import ResumenFinalTarjetas from './ResumenFinalTarjetas'
import TarjetasStats from './TarjetasStats'
import PlanAccionTarjetas from './PlanAccionTarjetas' // v2.373.0
import ProximosVencimientos from './ProximosVencimientos' // v2.377.0: era una solapa de arriba
import TableroTarjetas from './TableroTarjetas' // v2.489.0

/**
 * Las cinco vistas, en orden de escala de tiempo.
 *
 * v2.497.0: EXPORTADA a propósito. El control de anchos (`scripts/humo/
 * anchos.mjs`) necesita medir esta fila —es una fila rígida de cinco botones
 * que se reparten 412px— pero no puede renderizar la pantalla entera, que pide
 * los contextos. Tenía una COPIA de las etiquetas, y al renombrar una solapa
 * quedó midiendo un nombre que ya no existía. El markup se sigue replicando
 * allá; los nombres, que es lo que se mide, salen de acá.
 */
export const VISTAS = [
  { id: 'panorama',     label: '📊 Hoy' },
  { id: 'consumo',      label: '🛒 Consumo' },
  { id: 'evolucion',    label: '📈 Evolución' },
  { id: 'vencimientos', label: '📅 Vencim.' },
  { id: 'plan',         label: '🧠 Plan' },
]

export default function PanoramaTarjetas() {
  // v2.373.0: la tercera solapa cierra el círculo. Las dos primeras describen
  // —la foto de este mes y la tendencia—; el plan dice qué hacer con eso.
  //
  // v2.377.0: entra 📅 Vencimientos, que era una solapa suelta arriba. Acá
  // adentro las cuatro quedan ordenadas por ESCALA DE TIEMPO, que es lo que
  // Panorama siempre prometió: la foto de hoy → de dónde venís → qué te queda
  // por delante → qué hacer con todo eso.
  // v2.488.0: entra 🎯 Qué financio — las otras dicen CUÁNTO se debe, esa dice
  // DE QUÉ está hecho (cruzado con la finalidad del gasto).
  // v2.489.0: LAS CINCO VISTAS, cada una con UNA pregunta.
  //
  //   📊 Hoy         ¿cómo estoy?                   (v2.497.0: era "Panorama")
  //   🛒 Consumo     ¿qué hice con la tarjeta?      (era "📅 Este mes")
  //   📈 Evolución   ¿mejoro o empeoro?
  //   📅 Vencim.     ¿qué tengo que pagar y cuándo?
  //   🧠 Plan        ¿qué hago?                     (absorbió "🎯 Financio")
  //
  // "Este mes" se llamaba así y navegaba por cualquier mes, que era mentir en
  // el nombre. Y "Financio" desapareció como sección: mostraba números que ya
  // están en el Panorama, y lo que servía para decidir se fue a Plan.
  //
  // v2.497.0: SE LLAMABA PANORAMA ADENTRO DE PANORAMA.
  //
  // La solapa de arriba y la primera de acá tenían el mismo nombre y el mismo
  // emoji, así que "andá a Panorama" no decía a cuál de las dos, y volver a la
  // sección desde otra solapa parecía no hacer nada —el título seguía diciendo
  // Panorama— cuando en realidad habías cambiado de vista.
  //
  // Se renombra la de ADENTRO y no la de arriba: arriba "Panorama" nombra a la
  // familia entera (mirar los números, contra operar o cargar), y las cuatro
  // hermanas de acá se llaman por su escala de tiempo. `Hoy` completa esa
  // serie —hoy → el mes → los meses → lo que viene— y además es literal: el
  // tablero se calcula siempre sobre el mes en curso, no navega.
  const [tab, setTab] = useState('panorama')

  return (
    <div className="space-y-4">
      {/* v2.896.0: qué es esta sección (antes "Panorama", como el del hogar) */}
      <p className="text-aux text-gray-600 px-1" data-explica-nombre="estadoTarjetas">{NOMBRES.estadoTarjetas.que}</p>
      {/* v2.933.0: 🛒 Compras en 1 pago se mudó a su propia sección de Tarjeta */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        {/* v2.489.0: `text-nota` y no `text-aux`. Con cinco solapas y los
            nombres definitivos, "📊 Panorama" se veía al 78% en un teléfono de
            412px (medido con anchos.mjs). Es el escalón que el proyecto usa
            para la barra de navegación. */}
        {VISTAS.map(o => (
          <button key={o.id} onClick={() => setTab(o.id)}
                  className={`flex-1 min-w-0 py-2 rounded-lg text-nota font-semibold transition-all truncate ${
                    tab === o.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>{o.label}</button>
        ))}
      </div>

      {tab === 'panorama'     && <TableroTarjetas onIr={setTab} />}
      {tab === 'consumo'      && <ResumenFinalTarjetas />}
      {tab === 'evolucion'    && <TarjetasStats />}
      {tab === 'vencimientos' && <ProximosVencimientos />}
      {tab === 'plan'         && <PlanAccionTarjetas />}
    </div>
  )
}
