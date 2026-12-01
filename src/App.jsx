import { lazy, Suspense } from 'react'
import { useRuta } from './navegar'
import { useAuth } from './context/AuthContext'
import { useHogar } from './context/HogarContext'

const Login = lazy(() => import('./paginas/Login'))
const Inicio = lazy(() => import('./paginas/Inicio'))
const Privacidad = lazy(() => import('./paginas/Privacidad'))
const Condiciones = lazy(() => import('./paginas/Condiciones'))

const Cargando = () => <p className="p-6 text-aux text-gray-500">Cargando…</p>

export default function App() {
  const ruta = useRuta()
  const { user, loading } = useAuth()
  const { hogar, loading: cargandoHogar, error } = useHogar()

  let pagina
  if (ruta === '/privacidad') pagina = <Privacidad />
  else if (ruta === '/condiciones') pagina = <Condiciones />
  else if (loading) pagina = <Cargando />
  else if (!user) pagina = <Login />
  else if (error) pagina = <p className="p-6 text-aux text-rose-600">No pude abrir tus datos. Revisá la conexión y recargá la página.</p>
  else if (cargandoHogar || !hogar) pagina = <Cargando />
  else pagina = <Inicio />

  return <Suspense fallback={<Cargando />}>{pagina}</Suspense>
}
