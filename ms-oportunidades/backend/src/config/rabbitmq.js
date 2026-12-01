const amqp = require('amqplib');

const INTENTOS = 3;
const ESPERA_MS = 1000;

let conexion = null;
let canal = null;
let conectando = null;

function obtenerConfig() {
  return {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
    exchange: process.env.RABBITMQ_EXCHANGE || 'crm.oportunidades',
    routingKey: process.env.RABBITMQ_ROUTING_KEY || 'oportunidad.adjudicada',
  };
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function abrir() {
  const { url, exchange } = obtenerConfig();
  let ultimoError;

  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      const con = await amqp.connect(url);
      con.on('error', (err) =>
        console.error('RabbitMQ: error de conexión:', err.message),
      );
      con.on('close', () => {
        conexion = null;
        canal = null;
      });

      // Canal con confirmaciones: sabemos si el broker recibió el mensaje
      const ch = await con.createConfirmChannel();
      ch.on('error', (err) =>
        console.error('RabbitMQ: error de canal:', err.message),
      );
      ch.on('close', () => {
        canal = null;
      });

      await ch.assertExchange(exchange, 'topic', { durable: true });

      conexion = con;
      canal = ch;
      return ch;
    } catch (err) {
      ultimoError = err;
      console.warn(
        `RabbitMQ: intento ${intento}/${INTENTOS} fallido: ${err.message}`,
      );
      if (intento < INTENTOS) await esperar(ESPERA_MS * intento);
    }
  }
  throw ultimoError;
}

// Devuelve el canal abierto; si no hay, conecta (con reintentos).
async function obtenerCanal() {
  if (canal) return canal;
  if (!conectando) {
    conectando = abrir().finally(() => {
      conectando = null;
    });
  }
  return conectando;
}

async function cerrar() {
  try {
    if (canal) await canal.close();
    if (conexion) await conexion.close();
  } catch {
    // ya estaba cerrada
  } finally {
    canal = null;
    conexion = null;
  }
}

module.exports = { obtenerConfig, obtenerCanal, cerrar };