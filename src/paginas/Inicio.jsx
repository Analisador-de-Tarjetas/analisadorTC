import { useState } from 'react';
import { salir } from '../servicios/sesion';
import { VERSION } from '../version';
import Novedades from '../componentes/Novedades';
import Pie from '../componentes/Pie';

export default function Inicio({ usuario }) {
  const [verNovedades, setVerNovedades] = useState(false);
  return (
    <main className="mx-auto min-h-screen max-w-md px-4">
      <header className="flex items-center justify-between py-3">
        <h1 className="text-titulo font-semibold">Mis tarjetas</h1>
        <button onClick={salir} className="rounded-lg px-3 py-2 text-aux text-slate-600 dark:text-slate-400">Salir</button>
      </header>
      <p className="text-aux text-slate-600 dark:text-slate-400">Hola, {usuario.displayName || usuario.email}.</p>
      <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-6 text-center text-aux text-slate-500 dark:border-slate-700">
        Todavía no hay tarjetas. Muy pronto vas a poder cargarlas acá.
      </div>
      <button onClick={() => setVerNovedades(true)} className="mt-6 w-full py-2 text-nota text-slate-500">
        v{VERSION} · novedades
      </button>
      {verNovedades && <Novedades alCerrar={() => setVerNovedades(false)} />}
      <Pie />
    </main>
  );
}
