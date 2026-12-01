const pipelineRepository = require("../repositories/pipeline.repository");
const {
  ETAPAS_VALIDAS,
  esTransicionValida,
  esEstadoFinal,
} = require("./transiciones");
const publicadorEventos = require("../events/publicador");

const ADVERTENCIA_FALLO_EVENTO =
  "La oportunidad fue adjudicada y guardada, pero no se pudo publicar el evento oportunidad.adjudicada en RabbitMQ.";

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

function normalizarFechaCierreEvento(valorRepositorio, respaldoYYYYMMDD) {
  if (
    typeof valorRepositorio === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(valorRepositorio)
  ) {
    return valorRepositorio;
  }
  if (respaldoYYYYMMDD) {
    return respaldoYYYYMMDD;
  }
  if (
    valorRepositorio instanceof Date &&
    !Number.isNaN(valorRepositorio.getTime())
  ) {
    return valorRepositorio.toISOString().slice(0, 10);
  }
  return String(valorRepositorio ?? "");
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

  let advertencia = null;

  // Y-05: Al adjudicar, guardar el cambio y luego llamar a publicarAdjudicada(...)
  if (nuevaEtapa === "adjudicada") {
    const publicar =
      typeof opts.publicarAdjudicada === "function"
        ? opts.publicarAdjudicada
        : publicadorEventos.publicarAdjudicada;

    const datosEvento = {
      oportunidadId: String(actualizada.id ?? oportunidadId),
      institucionId: String(
        actualizada.institucion_id ?? oportunidad.institucion_id,
      ),
      valorAdjudicado: Number(actualizada.valor_adjudicado ?? valorAdjudicado),
      fechaCierre: normalizarFechaCierreEvento(
        actualizada.fecha_cierre,
        fechaCierre,
      ),
    };

    let publicado = false;
    try {
      publicado = (await publicar(datosEvento)) === true;
    } catch (error) {
      console.warn(
        `Error inesperado al publicar oportunidad.adjudicada (oportunidad ${datosEvento.oportunidadId}):`,
        error.message,
      );
      publicado = false;
    }

    if (!publicado) {
      advertencia = ADVERTENCIA_FALLO_EVENTO;
      console.warn(
        `Advertencia en oportunidad ${datosEvento.oportunidadId}: ${advertencia}`,
      );
    }
  }

  return {
    oportunidad: actualizada,
    advertencia,
  };
}

module.exports = {
  obtenerPipeline,
  cambiarEtapa,
  ADVERTENCIA_FALLO_EVENTO,
};
