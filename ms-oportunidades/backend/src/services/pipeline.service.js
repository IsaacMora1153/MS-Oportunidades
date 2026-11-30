const pipelineRepository = require("../repositories/pipeline.repository");
const {
  ETAPAS_VALIDAS,
  esTransicionValida,
  esEstadoFinal,
} = require("./transiciones");

// Carga segura del publicador de Jose Luis (J-04); permite inyectar stub en pruebas (Y-05/Y-09)
let publicadorEventos = null;
try {
  publicadorEventos = require("../events/publicador");
} catch {
  publicadorEventos = null;
}

function crearErrorHttp(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function esFechaValidaYYYYMMDD(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

async function obtenerPipeline() {
  return pipelineRepository.listarAgrupadasPorEtapa();
}

async function cambiarEtapa(
  oportunidadId,
  nuevaEtapa,
  datosCierre = {},
  opciones = {},
) {
  if (!nuevaEtapa || !ETAPAS_VALIDAS.includes(nuevaEtapa)) {
    throw crearErrorHttp(
      422,
      `La etapa '${nuevaEtapa}' no es válida. Etapas permitidas: ${ETAPAS_VALIDAS.join(", ")}`,
    );
  }

  const oportunidad = await pipelineRepository.obtenerPorId(oportunidadId);
  if (!oportunidad) {
    throw crearErrorHttp(
      404,
      `No existe una oportunidad con id ${oportunidadId}`,
    );
  }

  const etapaActual = oportunidad.etapa;

  if (esEstadoFinal(etapaActual)) {
    throw crearErrorHttp(
      422,
      `La oportunidad ya está cerrada en etapa '${etapaActual}' y no puede reabrirse ni cambiar de etapa`,
    );
  }

  if (!esTransicionValida(etapaActual, nuevaEtapa)) {
    throw crearErrorHttp(
      422,
      `Transición inválida: no se puede pasar de '${etapaActual}' a '${nuevaEtapa}'`,
    );
  }

  const cierre = datosCierre || {};
  const opts = opciones || {};

  let valorAdjudicado = null;
  let fechaCierre = null;
  let motivoPerdida = null;

  if (nuevaEtapa === "adjudicada") {
    const valor = cierre.valor_adjudicado;
    const fecha = cierre.fecha_cierre;
    const valorNumerico = Number(valor);
    const fechaLimpia = typeof fecha === "string" ? fecha.trim() : "";

    if (
      valor === undefined ||
      valor === null ||
      valor === "" ||
      !Number.isFinite(valorNumerico) ||
      valorNumerico <= 0 ||
      !esFechaValidaYYYYMMDD(fechaLimpia)
    ) {
      throw crearErrorHttp(
        422,
        "Para marcar una oportunidad como adjudicada son obligatorios valor_adjudicado (> 0) y fecha_cierre válida (YYYY-MM-DD)",
      );
    }

    valorAdjudicado = valorNumerico;
    fechaCierre = fechaLimpia;
  }

  if (nuevaEtapa === "perdida") {
    const motivo = cierre.motivo_perdida;

    if (!motivo || String(motivo).trim().length === 0) {
      throw crearErrorHttp(
        422,
        "Para marcar una oportunidad como perdida es obligatorio indicar motivo_perdida",
      );
    }

    motivoPerdida = String(motivo).trim();
  }

  const actualizada = await pipelineRepository.actualizarEtapa(oportunidadId, {
    etapa: nuevaEtapa,
    valorAdjudicado,
    fechaCierre,
    motivoPerdida,
  });

  // Y-05: Al adjudicar, guardar el cambio y luego llamar a publicarAdjudicada(...)
  if (nuevaEtapa === "adjudicada") {
    const publicar =
      opts.publicarAdjudicada ||
      (typeof publicadorEventos === "function"
        ? publicadorEventos
        : publicadorEventos && publicadorEventos.publicarAdjudicada);

    if (typeof publicar === "function") {
      await publicar({
        oportunidadId: actualizada.id,
        institucionId: actualizada.institucion_id,
        valorAdjudicado: Number(actualizada.valor_adjudicado ?? valorAdjudicado),
        fechaCierre: actualizada.fecha_cierre,
      });
    }
  }

  return actualizada;
}

module.exports = {
  obtenerPipeline,
  cambiarEtapa,
};
