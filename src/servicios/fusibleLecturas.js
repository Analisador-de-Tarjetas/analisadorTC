// Fusible de lecturas: cuenta los documentos que llegan del servidor por día
// y, si se pasa del tope, corta todas las escuchas. Evita repetir lo del
// Gestor (1,7 M de lecturas en un día por relecturas en bucle).
// Lo que viene de la caché local no cuenta (no se cobra).

export const TOPE_DIARIO = 20000;
const CLAVE = 'fusibleLecturas';
const escuchas = new Set();
let quemado = false;

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function leerContador() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (g && g.dia === hoy()) return g;
  } catch { /* sin storage: arranca de cero */ }
  return { dia: hoy(), lecturas: 0 };
}

export function sumarLecturas(n) {
  const c = leerContador();
  c.lecturas += n;
  try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* nada */ }
  if (c.lecturas > TOPE_DIARIO && !quemado) {
    quemado = true;
    escuchas.forEach((cortar) => cortar());
    escuchas.clear();
    console.error(`Fusible de lecturas: se pasaron ${TOPE_DIARIO} lecturas hoy, se cortaron las escuchas.`);
  }
  return c.lecturas;
}

export const fusibleQuemado = () => quemado || leerContador().lecturas > TOPE_DIARIO;

/** Registra una escucha para poder cortarla. Devuelve la función para darla de baja. */
export function registrarEscucha(cortar) {
  escuchas.add(cortar);
  return () => { escuchas.delete(cortar); cortar(); };
}
