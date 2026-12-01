import { lazy, Suspense } from 'react';
import { useRuta } from './navegar';
import { useSesion } from './servicios/sesion';

const Login = lazy(() => import('./paginas/Login'));
const Inicio = lazy(() => import('./paginas/Inicio'));
const Privacidad = lazy(() => import('./paginas/Privacidad'));
const Condiciones = lazy(() => import('./paginas/Condiciones'));

const Cargando = () => <p className="p-6 text-aux text-slate-500">Cargando…</p>;

export default function App() {
  const ruta = useRuta();
  const { cargando, usuario } = useSesion();

  let pagina;
  if (ruta === '/privacidad') pagina = <Privacidad />;
  else if (ruta === '/condiciones') pagina = <Condiciones />;
  else if (cargando) pagina = <Cargando />;
  else pagina = usuario ? <Inicio usuario={usuario} /> : <Login />;

  return <Suspense fallback={<Cargando />}>{pagina}</Suspense>;
}
