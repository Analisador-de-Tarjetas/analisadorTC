import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Pie from '../componentes/Pie';

export default function Login() {
  const { loginWithGoogle } = useAuth();
  const [error, setError] = useState('');
  const entrar = async () => {
    setError('');
    try { await loginWithGoogle(); }
    catch (e) { if (e.code !== 'auth/popup-closed-by-user') setError('No se pudo entrar. Probá de nuevo.'); }
  };
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-4">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <img src="/icono.svg" alt="" className="h-16 w-16" />
        <h1 className="mt-4 text-titulo font-semibold">Analisador de Tarjetas</h1>
        <p className="mt-2 text-aux text-gray-600">
          Llevá tus tarjetas de crédito: cuotas, resúmenes y cuánto vas a pagar cada mes.
        </p>
        <button onClick={entrar}
          className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-3 text-cuerpo font-medium text-white active:bg-brand-700">
          Entrar con Google
        </button>
        {error && <p className="mt-3 text-aux text-red-600">{error}</p>}
      </div>
      <Pie />
    </main>
  );
}
