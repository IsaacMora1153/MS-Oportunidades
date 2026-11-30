const pipelineService = require("../services/pipeline.service");

async function obtenerPipeline(req, res, next) {
  try {
    const pipeline = await pipelineService.obtenerPipeline();
    return res.status(200).json(pipeline);
  } catch (error) {
    return next(error);
  }
}

async function cambiarEtapa(req, res, next) {
  try {
    const { id } = req.params;
    const { etapa, valor_adjudicado, fecha_cierre, motivo_perdida } =
      req.body || {};

    const actualizada = await pipelineService.cambiarEtapa(id, etapa, {
      valor_adjudicado,
      fecha_cierre,
      motivo_perdida,
    });

    return res.status(200).json({
      mensaje: "Etapa actualizada correctamente",
      oportunidad: actualizada,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    return next(error);
  }
}

module.exports = {
  obtenerPipeline,
  cambiarEtapa,
};
