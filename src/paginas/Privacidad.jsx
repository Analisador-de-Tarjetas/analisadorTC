import { Enlace } from '../navegar'
import { LEGAL } from '../data/legal'

const H = ({ children }) => <h2 className="mt-5 text-cuerpo font-semibold text-gray-900">{children}</h2>

export default function Privacidad() {
  const L = LEGAL
  return (
    <main className="mx-auto max-w-2xl px-4 py-6 text-aux leading-relaxed text-gray-700">
      <Enlace a="/" className="text-brand-700 py-2 inline-block">← Volver</Enlace>
      <h1 className="mt-2 text-titulo font-semibold text-gray-900">Política de privacidad</h1>
      <p className="mt-1 text-nota text-gray-500">Última actualización: {L.actualizado}</p>

      <H>Quién es el responsable</H>
      <p>
        {L.responsable ? <>El responsable de la base de datos es <strong>{L.responsable}</strong>{L.cuit ? <> (CUIT {L.cuit})</> : null}
          {L.domicilio ? <>, con domicilio en {L.domicilio}</> : null}. </> : 'El responsable de la base de datos es el titular de Analisador de Tarjetas. '}
        {L.contacto ? <>Para cualquier consulta sobre tus datos escribí a <strong>{L.contacto}</strong>.</> : null}
        {L.registroAAIP ? <> La base está inscripta en el Registro Nacional de Bases de Datos con el número {L.registroAAIP}.</> : null}
      </p>

      <H>Qué datos guardamos y para qué</H>
      <p>Tu nombre, tu correo y tu foto de la cuenta de Google con la que entrás, y lo que cargás o importás vos:
        tarjetas (nombre, banco, últimos 4 dígitos, día de cierre y vencimiento, límite), compras, cuotas, categorías y resúmenes.
        Los usamos <strong>solo</strong> para mostrarte tus gastos, cuotas y estadísticas. No pedimos ni guardamos el número completo
        de tu tarjeta, el código de seguridad ni claves bancarias.</p>

      <H>Tus resúmenes en PDF</H>
      <p>Cuando importás un resumen, el PDF se lee <strong>en tu propio teléfono o computadora</strong>. El archivo no se sube a ningún
        servidor: solo se guardan los movimientos que vos confirmás.</p>

      <H>Dónde se guardan y quién los ve</H>
      <p>En los servidores de Google Firebase (San Pablo, Brasil). Cada dato queda asociado a tu cuenta y las reglas de seguridad
        hacen que <strong>solo vos</strong> puedas leerlo o modificarlo. No vendemos ni compartimos tus datos, no hay publicidad y no
        usamos inteligencia artificial de terceros con tu información.</p>

      <H>Servicios de terceros</H>
      <p>Google (inicio de sesión y base de datos), Vercel (alojamiento de la app) y ArgentinaDatos, una API pública de la que la
        app trae el índice de inflación del INDEC. A ArgentinaDatos no se le envía ningún dato tuyo.</p>

      <H>Cuánto tiempo y cómo los borrás</H>
      <p>Tus datos se guardan mientras tengas la cuenta. Podés borrarlos cuando quieras desde <strong>⚙️ Ajustes → Borrar mi cuenta
        y todos mis datos</strong>: se eliminan de nuestros servidores para siempre. En tu dispositivo queda una copia para usar la app
        sin conexión, que se borra al cerrar sesión.</p>

      <H>Tus derechos</H>
      <p>Tenés derecho a acceder, rectificar, actualizar y suprimir tus datos personales, según la Ley 25.326 de Protección de Datos
        Personales.{L.contacto ? <> Podés pedirlo escribiendo a {L.contacto}.</> : null}</p>
      <p className="mt-2 text-nota text-gray-600">
        El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a
        intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el
        artículo 14, inciso 3 de la Ley Nº 25.326. La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de
        Control de la Ley Nº 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten
        afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.
      </p>

      <H>Menores</H>
      <p>La app es para mayores de 18 años.</p>

      <H>Cambios</H>
      <p>Si cambia esta política, lo vas a ver en la app y acá, con la fecha de actualización.</p>
    </main>
  )
}
