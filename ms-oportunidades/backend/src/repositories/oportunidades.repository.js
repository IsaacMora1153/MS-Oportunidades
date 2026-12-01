const pool = require('../config/db');

// Las fechas DATE se devuelven como texto (YYYY-MM-DD) para evitar
// problemas de zona horaria con el objeto Date de JavaScript.
const COLUMNAS = `
  id,
  nombre,
  descripcion,
  numero_proceso,
  institucion_id,
  valor_estimado::float8 AS valor_estimado,
  fecha_limite_oferta::text AS fecha_limite_oferta,
  responsable_id,
  etapa,
  valor_adjudicado::float8 AS valor_adjudicado,
  fecha_cierre::text AS fecha_cierre,
  motivo_perdida,
  created_at,
  updated_at
`;

// Campos editables con PUT (la etapa NO: eso es del pipeline)
const CAMPOS_EDITABLES = [
  'nombre',
  'descripcion',
  'numero_proceso',
  'institucion_id',
  'valor_estimado',
  'fecha_limite_oferta',
];

async function crear(datos) {
  const sql = `
    INSERT INTO oportunidades
      (nombre, descripcion, numero_proceso, institucion_id,
       valor_estimado, fecha_limite_oferta, responsable_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING ${COLUMNAS}
  `;
  const valores = [
    datos.nombre,
    datos.descripcion ?? null,
    datos.numero_proceso ?? null,
    datos.institucion_id,
    datos.valor_estimado,
    datos.fecha_limite_oferta,
    datos.responsable_id,
  ];
  const { rows } = await pool.query(sql, valores);
  return rows[0];
}

async function obtenerPorId(id) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNAS} FROM oportunidades WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  } catch (err) {
    // 22P02 = el id no tiene formato UUID: lo tratamos como "no existe"
    if (err.code === '22P02') return null;
    throw err;
  }
}

async function listar(filtros = {}) {
  const {
    etapa,
    institucionId,
    responsableId,
    fechaLimiteDesde,
    fechaLimiteHasta,
  } = filtros;

  const page = Math.max(parseInt(filtros.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(filtros.limit, 10) || 10, 1), 100);
  const offset = (page - 1) * limit;

  const condiciones = [];
  const valores = [];

  if (etapa) {
    valores.push(etapa);
    condiciones.push(`etapa = $${valores.length}`);
  }
  if (institucionId) {
    valores.push(institucionId);
    condiciones.push(`institucion_id = $${valores.length}`);
  }
  if (responsableId) {
    valores.push(responsableId);
    condiciones.push(`responsable_id = $${valores.length}`);
  }
  if (fechaLimiteDesde) {
    valores.push(fechaLimiteDesde);
    condiciones.push(`fecha_limite_oferta >= $${valores.length}`);
  }
  if (fechaLimiteHasta) {
    valores.push(fechaLimiteHasta);
    condiciones.push(`fecha_limite_oferta <= $${valores.length}`);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const totalRes = await pool.query(
    `SELECT COUNT(*)::int AS total FROM oportunidades ${where}`,
    valores
  );

  const datosRes = await pool.query(
    `SELECT ${COLUMNAS}
       FROM oportunidades
       ${where}
      ORDER BY fecha_limite_oferta ASC, created_at DESC
      LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
    [...valores, limit, offset]
  );

  return {
    data: datosRes.rows,
    total: totalRes.rows[0].total,
    page,
    limit,
  };
}

async function actualizar(id, cambios) {
  const sets = [];
  const valores = [];

  for (const campo of CAMPOS_EDITABLES) {
    if (cambios[campo] !== undefined) {
      valores.push(cambios[campo]);
      sets.push(`${campo} = $${valores.length}`);
    }
  }

  // Si no mandaron nada que editar, devolvemos la oportunidad tal cual
  if (sets.length === 0) return obtenerPorId(id);

  sets.push('updated_at = NOW()');
  valores.push(id);

  try {
    const { rows } = await pool.query(
      `UPDATE oportunidades
          SET ${sets.join(', ')}
        WHERE id = $${valores.length}
        RETURNING ${COLUMNAS}`,
      valores
    );
    return rows[0] || null;
  } catch (err) {
    if (err.code === '22P02') return null;
    throw err;
  }
}

module.exports = { crear, obtenerPorId, listar, actualizar };