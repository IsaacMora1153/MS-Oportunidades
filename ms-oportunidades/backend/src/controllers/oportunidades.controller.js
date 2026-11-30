const oportunidadesService = require("../services/oportunidades.service");
const { obtenerInstitucion } = require("../services/instituciones.client");

function responderError(error, res, next) {
  if (error.status) {
    return res.status(error.status).json({ error: error.message });
  }
  return next(error);
}

// Valida que la institución exista en MS-Instituciones.
// No existe -> 422 | servicio caído -> 503 (lo lanza el cliente)
async function verificarInstitucion(institucionId) {
  const institucion = await obtenerInstitucion(String(institucionId).trim());
  if (!institucion) {
    const error = new Error(
      `La institución '${institucionId}' no existe en MS-Instituciones`,
    );
    error.status = 422;
    throw error;
  }
}

async function crear(req, res, next) {
  try {
    const datos = req.body || {};

    // Si falta institucion_id, el servicio responde 400 con el campo faltante
    if (datos.institucion_id) {
      await verificarInstitucion(datos.institucion_id);
    }

    const oportunidad = await oportunidadesService.crearOportunidad(
      datos,
      req.user,
    );
    return res.status(201).json(oportunidad);
  } catch (error) {
    return responderError(error, res, next);
  }
}

async function listar(req, res, next) {
  try {
    const q = req.query;
    const resultado = await oportunidadesService.listarOportunidades({
      etapa: q.etapa,
      institucionId: q.institucion_id,
      responsableId: q.responsable_id,
      fechaLimiteDesde: q.fecha_limite_desde,
      fechaLimiteHasta: q.fecha_limite_hasta,
      page: q.page,
      limit: q.limit,
    });
    return res.status(200).json(resultado);
  } catch (error) {
    return responderError(error, res, next);
  }
}

async function obtener(req, res, next) {
  try {
    const oportunidad = await oportunidadesService.obtenerOportunidad(
      req.params.id,
    );
    return res.status(200).json(oportunidad);
  } catch (error) {
    return responderError(error, res, next);
  }
}

async function actualizar(req, res, next) {
  try {
    // La etapa no se cambia aquí: eso es del pipeline (PATCH /oportunidades/:id/etapa)
    const { etapa: _etapa, ...cambios } = req.body || {};

    if (cambios.institucion_id !== undefined && cambios.institucion_id !== "") {
      await verificarInstitucion(cambios.institucion_id);
    }

    const oportunidad = await oportunidadesService.actualizarOportunidad(
      req.params.id,
      cambios,
    );
    return res.status(200).json(oportunidad);
  } catch (error) {
    return responderError(error, res, next);
  }
}

module.exports = { crear, listar, obtener, actualizar };