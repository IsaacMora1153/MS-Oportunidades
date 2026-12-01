const pool = require("../config/db");
const { ETAPAS_VALIDAS } = require("../services/transiciones");

// Las fechas DATE se devuelven como texto (YYYY-MM-DD) para unificar formato
// con GET /oportunidades y evitar desplazamientos por zona horaria.
const COLUMNAS_PIPELINE = `
  id,
  nombre,
  institucion_id,
  responsable_id,
  valor_estimado,
  fecha_limite_oferta::text AS fecha_limite_oferta,
  etapa,
  valor_adjudicado,
  fecha_cierre::text AS fecha_cierre,
  motivo_perdida
`;

async function obtenerPorId(id) {
  const query = `
    SELECT ${COLUMNAS_PIPELINE}
    FROM oportunidades
    WHERE id = $1
  `;
  try {
    const { rows } = await pool.query(query, [id]);
    return rows[0] || null;
  } catch (error) {
    if (error.code === "22P02") {
      return null;
    }
    throw error;
  }
}

async function actualizarEtapa(
  id,
  { etapa, valorAdjudicado = null, fechaCierre = null, motivoPerdida = null } = {},
) {
  const query = `
    UPDATE oportunidades
    SET etapa = $1,
        valor_adjudicado = COALESCE($2, valor_adjudicado),
        fecha_cierre = COALESCE($3, fecha_cierre),
        motivo_perdida = COALESCE($4, motivo_perdida),
        updated_at = NOW()
    WHERE id = $5
    RETURNING ${COLUMNAS_PIPELINE}
  `;
  const values = [etapa, valorAdjudicado, fechaCierre, motivoPerdida, id];
  const { rows } = await pool.query(query, values);
  return rows[0] || null;
}

async function listarAgrupadasPorEtapa() {
  const query = `
    SELECT ${COLUMNAS_PIPELINE}
    FROM oportunidades
    ORDER BY oportunidades.fecha_limite_oferta ASC, oportunidades.id ASC
  `;
  const { rows } = await pool.query(query);

  // Inicializa todas las columnas del Kanban aunque no tengan tarjetas
  const agrupadas = {};
  for (const etapa of ETAPAS_VALIDAS) {
    agrupadas[etapa] = [];
  }

  for (const oportunidad of rows) {
    if (agrupadas[oportunidad.etapa]) {
      agrupadas[oportunidad.etapa].push(oportunidad);
    }
  }

  return agrupadas;
}

module.exports = {
  obtenerPorId,
  actualizarEtapa,
  listarAgrupadasPorEtapa,
};
