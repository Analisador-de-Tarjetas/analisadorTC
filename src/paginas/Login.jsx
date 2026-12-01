import { useState } from 'react';
import { entrarConGoogle } from '../servicios/sesion';
import Pie from '../componentes/Pie';

export default function Login() {
  const [error, setError] = useState('');
  const entrar = async () => {
    setError('');
    try { await entrarConGoogle(); }
    catch (e) { if (e.code !== 'auth/popup-closed-by-user') setError('No se pudo entrar. Probá de nuevo.'); }
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-4">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <img src="/icono.svg" alt="" className="h-16 w-16" />
        <h1 className="mt-4 text-titulo font-semibold">Analisador de Tarjetas</h1>
        <p className="mt-2 text-aux text-slate-600 dark:text-slate-400">
          Llevá tus tarjetas de crédito: cuotas, resúmenes y cuánto vas a pagar cada mes.
        </p>
        <button onClick={entrar}
          className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 text-cuerpo font-medium text-white active:bg-indigo-700">
          Entrar con Google
        </button>
        {error && <p className="mt-3 text-aux text-red-600">{error}</p>}
      </div>
      <Pie />
    </main>
  );
}
