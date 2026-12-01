import { useEffect, useState } from 'react';

// Ruteo mínimo por pathname (Vercel reescribe todo a index.html).
export function navegar(ruta) {
  window.history.pushState({}, '', ruta);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function useRuta() {
  const [ruta, setRuta] = useState(window.location.pathname);
  useEffect(() => {
    const f = () => setRuta(window.location.pathname);
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);
  return ruta;
}

export function Enlace({ a, children, className }) {
  return (
    <a href={a} className={className} onClick={(e) => { e.preventDefault(); navegar(a); }}>
      {children}
    </a>
  );
}
