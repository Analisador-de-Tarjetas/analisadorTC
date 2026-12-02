import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider }       from './context/AuthContext'
import { HogarProvider }      from './context/HogarContext'
import { CategoriasProvider } from './context/CategoriasContext'
import { DirectorioProvider } from './context/DirectorioContext'
import { CuentasProvider }    from './context/CuentasContext'
import { ServiciosProvider }  from './context/ServiciosContext'
import { CierresProvider }    from './context/CierresContext'
import { EventosProvider }    from './context/EventosContext'
import { DeudasProvider }     from './context/DeudasContext'
import Dialogos from './components/UI/Dialogos'
import AvisoVersion from './components/UI/AvisoVersion'
import App from './App'
import './index.css'

// Mismo árbol de proveedores que el Gestor de Hogar (Directorio ENVUELVE a Categorías).
// El "hogar" de cada usuario es él solo: hogares/{uid} (ver hogarService.obtenerHogarDelUsuario).
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <HogarProvider>
          <DirectorioProvider>
            <CategoriasProvider>
              <CuentasProvider>
                <ServiciosProvider>
                  <CierresProvider>
                    <DeudasProvider>
                    <EventosProvider>
                      <Dialogos />
                      <AvisoVersion />
                      <App />
                    </EventosProvider>
                    </DeudasProvider>
                  </CierresProvider>
                </ServiciosProvider>
              </CuentasProvider>
            </CategoriasProvider>
          </DirectorioProvider>
        </HogarProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
