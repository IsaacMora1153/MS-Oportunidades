const repo = require('../repositories/oportunidades.repository');
const { ETAPAS_VALIDAS } = require('./transiciones');

const ESTADOS_FINALES = ['adjudicada', 'perdida'];

function crearErrorHttp(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function esFechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }
  const fecha = new Date(`${valor}T00:00:00Z`);
  return (
    !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor
  );
}

function textoVacio(valor) {
  return typeof valor !== 'string' || valor.trim().length === 0;
}

function validarValor(valor) {
  const numero = Number(valor);
  if (valor === '' || valor === null || !Number.isFinite(numero) || numero < 0) {
    throw crearErrorHttp(
      400,
      "El campo 'valor_estimado' debe ser un número mayor o igual a 0"
    );
  }
}

function validarFecha(valor) {
  if (!esFechaValida(valor)) {
    throw crearErrorHttp(
      400,
      "El campo 'fecha_limite_oferta' debe tener formato AAAA-MM-DD"
    );
  }
}

async function crearOportunidad(datos = {}, usuario = {}) {
  const obligatorios = [
    'nombre',
    'institucion_id',
    'valor_estimado',
    'fecha_limite_oferta',
  ];
  for (const campo of obligatorios) {
    const valor = datos[campo];
    if (valor === undefined || valor === null || String(valor).trim() === '') {
      throw crearErrorHttp(400, `Falta el campo obligatorio '${campo}'`);
    }
  }

  validarValor(datos.valor_estimado);
  validarFecha(datos.fecha_limite_oferta);

  if (!usuario || !usuario.id) {
    throw crearErrorHttp(401, 'No se pudo identificar al usuario autenticado');
  }

  // La etapa NO se recibe: la tabla la pone en 'deteccion' por defecto.
  return repo.crear({
    nombre: String(datos.nombre).trim(),
    descripcion: datos.descripcion,
    numero_proceso: datos.numero_proceso,
    institucion_id: String(datos.institucion_id).trim(),
    valor_estimado: Number(datos.valor_estimado),
    fecha_limite_oferta: datos.fecha_limite_oferta,
    responsable_id: String(usuario.id),
  });
}

async function obtenerOportunidad(id) {
  const oportunidad = await repo.obtenerPorId(id);
  if (!oportunidad) {
    throw crearErrorHttp(404, `No existe una oportunidad con id ${id}`);
  }
  return oportunidad;
}

async function listarOportunidades(filtros = {}) {
  const { etapa, fechaLimiteDesde, fechaLimiteHasta } = filtros;

  if (etapa && !ETAPAS_VALIDAS.includes(etapa)) {
    throw crearErrorHttp(
      400,
      `El filtro 'etapa' no es válido. Etapas permitidas: ${ETAPAS_VALIDAS.join(', ')}`
    );
  }
  if (fechaLimiteDesde && !esFechaValida(fechaLimiteDesde)) {
    throw crearErrorHttp(
      400,
      "El filtro 'fecha_limite_desde' debe tener formato AAAA-MM-DD"
    );
  }
  if (fechaLimiteHasta && !esFechaValida(fechaLimiteHasta)) {
    throw crearErrorHttp(
      400,
      "El filtro 'fecha_limite_hasta' debe tener formato AAAA-MM-DD"
    );
  }
  if (fechaLimiteDesde && fechaLimiteHasta && fechaLimiteDesde > fechaLimiteHasta) {
    throw crearErrorHttp(
      400,
      "'fecha_limite_desde' no puede ser posterior a 'fecha_limite_hasta'"
    );
  }

  return repo.listar(filtros);
}

async function actualizarOportunidad(id, cambios = {}) {
  const actual = await obtenerOportunidad(id);

  if (ESTADOS_FINALES.includes(actual.etapa)) {
    throw crearErrorHttp(
      422,
      `La oportunidad está cerrada en etapa '${actual.etapa}' y no se puede editar`
    );
  }

  if (cambios.nombre !== undefined && textoVacio(cambios.nombre)) {
    throw crearErrorHttp(400, "El campo 'nombre' no puede estar vacío");
  }
  if (cambios.institucion_id !== undefined && textoVacio(cambios.institucion_id)) {
    throw crearErrorHttp(400, "El campo 'institucion_id' no puede estar vacío");
  }
  if (cambios.valor_estimado !== undefined) validarValor(cambios.valor_estimado);
  if (cambios.fecha_limite_oferta !== undefined) {
    validarFecha(cambios.fecha_limite_oferta);
  }

  return repo.actualizar(id, cambios);
}

module.exports = {
  crearOportunidad,
  obtenerOportunidad,
  listarOportunidades,
  actualizarOportunidad,
};