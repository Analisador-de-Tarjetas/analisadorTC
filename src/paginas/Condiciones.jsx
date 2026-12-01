import { Enlace } from '../navegar';

export default function Condiciones() {
  return (
    <main className="mx-auto max-w-md px-4 py-6 text-aux leading-relaxed">
      <Enlace a="/" className="text-indigo-600">← Volver</Enlace>
      <h1 className="mt-4 text-titulo font-semibold">Condiciones de uso</h1>
      <p className="mt-1 text-nota text-slate-500">Última actualización: 1 de diciembre de 2026</p>
      <p className="mt-4">La app es gratuita y se ofrece tal como está, para ayudarte a ordenar tus gastos con tarjeta.</p>
      <p className="mt-2">Los números que muestra son estimaciones a partir de lo que cargás o importás. El monto que
        tenés que pagar es siempre el que figura en el resumen oficial de tu banco. No nos hacemos responsables
        por diferencias, intereses ni recargos.</p>
      <p className="mt-2">No es un servicio del banco ni de la marca de tu tarjeta, y no está asociado a ellos.</p>
      <p className="mt-2">Podemos cambiar o dar de baja funciones. Si cambian estas condiciones, lo vas a ver en la app.</p>
      <p className="mt-2">Usarla implica aceptar estas condiciones y la <Enlace a="/privacidad" className="underline">política de privacidad</Enlace>.</p>
    </main>
  );
}
