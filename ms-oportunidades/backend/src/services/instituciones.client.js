// Cliente de MS-Instituciones.
// Casos: existe -> devuelve la institución | no existe -> devuelve null
//        servicio caído o sin respuesta -> lanza error 503
//
// Modo simulado: con INSTITUCIONES_MOCK=true no se llama al servicio real.

const TIMEOUT_MS = 5000;

// Instituciones falsas para desarrollo. 'inst-caida' simula un servicio caído.
const INSTITUCIONES_MOCK = {
  'inst-1': { id: 'inst-1', nombre: 'Ministerio de Educación Nacional' },
  'inst-2': { id: 'inst-2', nombre: 'Alcaldía Mayor de Bogotá' },
  'inst-3': { id: 'inst-3', nombre: 'Gobernación de Antioquia' },
};

function crearErrorHttp(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function modoSimulado() {
  return String(process.env.INSTITUCIONES_MOCK).toLowerCase() === 'true';
}

async function obtenerInstitucion(id) {
  if (modoSimulado()) {
    if (id === 'inst-caida') {
      throw crearErrorHttp(503, 'MS-Instituciones no está disponible');
    }
    return INSTITUCIONES_MOCK[id] || null;
  }

  const baseUrl = process.env.MS_INSTITUCIONES_URL;
  if (!baseUrl) {
    throw crearErrorHttp(503, 'MS_INSTITUCIONES_URL no está configurada');
  }

  let respuesta;
  try {
    respuesta = await fetch(
      `${baseUrl}/instituciones/${encodeURIComponent(id)}`,
      { signal: AbortSignal.timeout(TIMEOUT_MS) }
    );
  } catch {
    // Sin conexión, rechazada o tiempo agotado
    throw crearErrorHttp(503, 'MS-Instituciones no está disponible');
  }

  if (respuesta.status === 404) return null;

  if (!respuesta.ok) {
    throw crearErrorHttp(
      503,
      `MS-Instituciones respondió con error (HTTP ${respuesta.status})`
    );
  }

  return respuesta.json();
}

module.exports = { obtenerInstitucion };