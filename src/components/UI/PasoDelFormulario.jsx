// src/components/UI/PasoDelFormulario.jsx
//
// v2.587.0: UNA DECISIÓN, UN PASO.
//
// "Que si podés poner una cierta malla que esté en el mismo tile grande, que
// esté separadito — que le hagamos una pequeña separación entre las diferentes
// cosas que vamos eligiendo."
//
// La tarjeta de "Con quién y qué" tiene cinco preguntas seguidas (a quién,
// categoría, concepto, para qué, cómo se comporta) y todas se veían como una
// sola masa de campos. Con una línea fina entre cada una se lee dónde termina
// una decisión y empieza la otra, sin partir la tarjeta en cinco tarjetas.
//
// ⚠️ Es SOLO separación: no es una tarjeta adentro de otra. Un borde completo
// acá dentro competiría con el de la tarjeta grande y el formulario pasaría a
// parecer una lista de cajas.
export default function PasoDelFormulario({ children, className = '' }) {
  return (
    <div className={`pt-3 border-t border-brand-100 space-y-2 ${className}`}>
      {children}
    </div>
  )
}
