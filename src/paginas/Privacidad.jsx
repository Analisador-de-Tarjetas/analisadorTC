import { Enlace } from '../navegar';

export default function Privacidad() {
  return (
    <main className="mx-auto max-w-md px-4 py-6 text-aux leading-relaxed">
      <Enlace a="/" className="text-indigo-600">← Volver</Enlace>
      <h1 className="mt-4 text-titulo font-semibold">Política de privacidad</h1>
      <p className="mt-1 text-nota text-slate-500">Última actualización: 1 de diciembre de 2026</p>
      <h2 className="mt-4 text-cuerpo font-medium">Qué datos guardamos</h2>
      <p>Tu nombre, tu correo y tu foto de la cuenta de Google con la que entrás, y los datos de tarjetas,
        compras, cuotas, resúmenes y pagos que cargás vos. No guardamos números completos de tarjeta,
        códigos de seguridad ni claves bancarias, y no te los vamos a pedir.</p>
      <h2 className="mt-4 text-cuerpo font-medium">Los resúmenes en PDF</h2>
      <p>Cuando importás un resumen, el PDF se lee en tu propio teléfono o computadora. El archivo no se sube
        a ningún servidor; solo se guardan los movimientos que vos confirmás.</p>
      <h2 className="mt-4 text-cuerpo font-medium">Dónde se guardan y quién los ve</h2>
      <p>En Google Firebase (servidores en San Pablo, Brasil). Cada dato queda asociado a tu cuenta y solo vos
        podés leerlo o modificarlo. No vendemos ni compartimos tus datos con nadie, no usamos publicidad
        ni servicios de inteligencia artificial de terceros.</p>
      <h2 className="mt-4 text-cuerpo font-medium">Borrar tus datos</h2>
      <p>Podés borrar lo que cargaste desde la app o pedir que borremos tu cuenta entera escribiendo al
        correo de contacto de la app.</p>
      <h2 className="mt-4 text-cuerpo font-medium">Ley aplicable</h2>
      <p>Tratamos tus datos según la Ley 25.326 de Protección de Datos Personales de la República Argentina.</p>
    </main>
  );
}
