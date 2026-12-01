const { randomUUID } = require('crypto');
const { obtenerConfig, obtenerCanal } = require('../config/rabbitmq');

// Publica oportunidad.adjudicada directo en RabbitMQ.
// Nunca lanza error: si RabbitMQ falla, lo registra y devuelve false,
// para no perder el cambio que ya se guardó en PostgreSQL.
// Devuelve true si el broker confirmó la recepción.
async function publicarAdjudicada({
  oportunidadId,
  institucionId,
  valorAdjudicado,
  fechaCierre,
}) {
  const { exchange, routingKey } = obtenerConfig();

  const evento = {
    event_id: randomUUID(),
    event_type: 'oportunidad.adjudicada',
    emitido_en: new Date().toISOString(),
    data: {
      oportunidad_id: oportunidadId,
      institucion_id: institucionId,
      valor_adjudicado: valorAdjudicado,
      fecha_cierre: fechaCierre,
    },
  };

  try {
    const canal = await obtenerCanal();
    canal.publish(exchange, routingKey, Buffer.from(JSON.stringify(evento)), {
      persistent: true,
      contentType: 'application/json',
      messageId: evento.event_id,
    });
    await canal.waitForConfirms();
    return true;
  } catch (err) {
    console.error(
      `No se pudo publicar oportunidad.adjudicada (oportunidad ${oportunidadId}):`,
      err.message,
    );
    return false;
  }
}

module.exports = { publicarAdjudicada };