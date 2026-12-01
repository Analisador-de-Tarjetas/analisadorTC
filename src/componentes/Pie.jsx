import { Enlace } from '../navegar';

export default function Pie() {
  return (
    <footer className="mt-8 flex justify-center gap-4 pb-6 text-nota text-slate-500">
      <Enlace a="/privacidad" className="underline">Privacidad</Enlace>
      <Enlace a="/condiciones" className="underline">Condiciones</Enlace>
    </footer>
  );
}
