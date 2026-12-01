import { NOVEDADES, VERSION } from '../version';

export default function Novedades({ alCerrar }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={alCerrar}>
      <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}>
        <h2 className="text-titulo font-semibold">Novedades · v{VERSION}</h2>
        {NOVEDADES.map((n) => (
          <section key={n.version} className="mt-4">
            <h3 className="text-cuerpo font-medium">v{n.version} <span className="text-nota text-slate-500">{n.fecha}</span></h3>
            <ul className="mt-1 list-disc pl-5 text-aux">
              {n.cambios.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </section>
        ))}
        <button className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 text-cuerpo text-white" onClick={alCerrar}>Listo</button>
      </div>
    </div>
  );
}
