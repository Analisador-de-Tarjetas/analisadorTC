import { Enlace } from '../navegar'
import { LEGAL } from '../data/legal'

const H = ({ children }) => <h2 className="mt-5 text-cuerpo font-semibold text-gray-900">{children}</h2>

export default function Condiciones() {
  const L = LEGAL
  return (
    <main className="mx-auto max-w-2xl px-4 py-6 text-aux leading-relaxed text-gray-700">
      <Enlace a="/" className="text-brand-700 py-2 inline-block">← Volver</Enlace>
      <h1 className="mt-2 text-titulo font-semibold text-gray-900">Condiciones de uso</h1>
      <p className="mt-1 text-nota text-gray-500">Última actualización: {L.actualizado}</p>

      <H>Qué es la app</H>
      <p>Analisador de Tarjetas es una herramienta para ordenar y analizar tus gastos con tarjeta de crédito a partir de lo que
        cargás o importás. No es un banco, no es una entidad financiera, no procesa pagos y no está asociada a ningún banco ni
        marca de tarjeta.</p>

      <H>Los números son estimaciones</H>
      <p>Los montos, fechas, cuotas y análisis se calculan con la información que cargás o que se lee de tus resúmenes, y pueden
        tener diferencias con los del banco. <strong>Lo que tenés que pagar es siempre lo que dice el resumen oficial de tu
        banco.</strong> Las comparaciones con la inflación usan el índice del INDEC y, para los meses futuros, una proyección: son
        orientativas. Nada de lo que muestra la app es asesoramiento financiero.</p>

      <H>Tu cuenta</H>
      <p>Entrás con tu cuenta de Google y sos responsable de lo que cargás. Podés borrar tu cuenta y tus datos cuando quieras desde
        ⚙️ Ajustes.</p>

      <H>Disponibilidad</H>
      <p>Hacemos lo posible para que la app funcione siempre, pero puede tener interrupciones o errores. Podemos cambiar o dar de
        baja funciones; si cambian estas condiciones, lo vas a ver en la app.</p>

      <H>Responsabilidad</H>
      <p>No nos hacemos responsables por decisiones tomadas en base a la información de la app, ni por intereses, recargos o
        diferencias con tu banco.</p>

      <H>Ley aplicable</H>
      <p>Estas condiciones se rigen por las leyes de la República Argentina.{L.contacto ? <> Consultas: {L.contacto}.</> : null}</p>

      <p className="mt-5">Usar la app implica aceptar estas condiciones y la <Enlace a="/privacidad" className="underline">política de privacidad</Enlace>.</p>
    </main>
  )
}
