// Pruebas extremo a extremo (J-09).
// Ruta: ms-oportunidades/backend/scripts/e2e.js
//
// Requiere el stack levantado (docker compose up -d --build) y INSTITUCIONES_MOCK=true.
// Uso (desde ms-oportunidades/backend):  npm run e2e
// Variables opcionales: API_URL (por defecto http://localhost:3000)
//
// Cubre los criterios de HU-01 y HU-02 del FO-010: JWT/roles, creación, validaciones,
// MS-Instituciones (existe / no existe / caído), filtros, edición, pipeline, transiciones,
// cierre, no reapertura y evento oportunidad.adjudicada en RabbitMQ.
require('dotenv').config({
  path: require('path').resolve(__dirname, '../../.env'),
  quiet: true,
});
const jwt = require('jsonwebtoken');
const amqp = require('amqplib');

const API = process.env.API_URL || 'http://localhost:3000';
const SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  console.error('Falta JWT_SECRET en .env');
  process.exit(1);
}

const token = (rol, id = 'USR-E2E') =>
  jwt.sign({ id, rol }, SECRET, { expiresIn: '1h' });
const TOKEN_ESCRITURA = token('comercial');
const TOKEN_CONSULTA = token('consulta', 'USR-CONSULTA');

let ok = 0;
let fallos = 0;

function verificar(nombre, condicion, detalle = '') {
  if (condicion) {
    ok += 1;
    console.log(`  ✔ ${nombre}`);
  } else {
    fallos += 1;
    console.log(`  ✘ ${nombre} ${detalle}`);
  }
}

async function llamar(metodo, ruta, { cuerpo, tk = TOKEN_ESCRITURA } = {}) {
  const headers = {};
  if (tk) headers.Authorization = `Bearer ${tk}`;
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers,
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await res.json().catch(() => null);
  return { status: res.status, datos };
}

const nueva = (extra = {}) => ({
  nombre: `E2E ${Date.now()}`,
  institucion_id: 'inst-1',
  valor_estimado: 100000000,
  fecha_limite_oferta: '2027-03-15',
  ...extra,
});

async function prepararEscuchaEvento() {
  try {
    const url = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
    const exchange = process.env.RABBITMQ_EXCHANGE || 'crm.oportunidades';
    const routingKey = process.env.RABBITMQ_ROUTING_KEY || 'oportunidad.adjudicada';
    const con = await amqp.connect(url);
    const ch = await con.createChannel();
    await ch.assertExchange(exchange, 'topic', { durable: true });
    const { queue } = await ch.assertQueue('', { exclusive: true, autoDelete: true });
    await ch.bindQueue(queue, exchange, routingKey);

    const recibidos = [];
    await ch.consume(queue, (msg) => {
      if (msg) recibidos.push(JSON.parse(msg.content.toString()));
    }, { noAck: true });

    return { recibidos, cerrar: async () => { await ch.close(); await con.close(); } };
  } catch (err) {
    console.log(`  (RabbitMQ no disponible, se omite la verificación del evento: ${err.message})`);
    return null;
  }
}

async function main() {
  console.log(`\nE2E contra ${API}\n`);

  console.log('Servicio y seguridad (RNF-02)');
  let r = await llamar('GET', '/health', { tk: null });
  verificar('GET /health responde 200', r.status === 200);
  r = await llamar('GET', '/oportunidades', { tk: null });
  verificar('sin token -> 401', r.status === 401);
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva(), tk: TOKEN_CONSULTA });
  verificar('rol de solo consulta no puede crear -> 403', r.status === 403);
  r = await llamar('GET', '/oportunidades', { tk: TOKEN_CONSULTA });
  verificar('rol de solo consulta sí puede leer -> 200', r.status === 200);

  console.log('\nHU-01: crear y validar');
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ numero_proceso: 'E2E-001' }) });
  verificar('crea oportunidad válida -> 201', r.status === 201, JSON.stringify(r.datos));
  verificar('nace en etapa deteccion', r.datos?.etapa === 'deteccion');
  verificar('responsable_id viene del JWT', r.datos?.responsable_id === 'USR-E2E');
  const id = r.datos?.id;

  const sinNombre = nueva();
  delete sinNombre.nombre;
  r = await llamar('POST', '/oportunidades', { cuerpo: sinNombre });
  verificar('falta campo obligatorio -> 400 con el campo', r.status === 400 && /nombre/.test(r.datos?.error || ''));
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ valor_estimado: -5 }) });
  verificar('valor negativo -> 400', r.status === 400);
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ fecha_limite_oferta: '2027-02-30' }) });
  verificar('fecha inválida -> 400', r.status === 400);
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ institucion_id: 'inst-99' }) });
  verificar('institución inexistente -> 422', r.status === 422);
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ institucion_id: 'inst-caida' }) });
  verificar('MS-Instituciones caído -> 503', r.status === 503);

  console.log('\nHU-01: consultar, filtrar y editar');
  r = await llamar('GET', `/oportunidades/${id}`);
  verificar('GET por id -> 200', r.status === 200 && r.datos?.id === id);
  r = await llamar('GET', '/oportunidades/00000000-0000-0000-0000-000000000000');
  verificar('id inexistente -> 404', r.status === 404);
  r = await llamar('GET', '/oportunidades?etapa=deteccion&limit=5');
  verificar('listado paginado con filtro de etapa', r.status === 200 && Array.isArray(r.datos?.data) && r.datos.limit === 5);
  r = await llamar('GET', '/oportunidades?etapa=inventada');
  verificar('filtro de etapa inválido -> 400', r.status === 400);
  r = await llamar('GET', '/oportunidades?responsable_id=NO-EXISTE');
  verificar('sin resultados -> lista vacía', r.status === 200 && r.datos?.data?.length === 0);
  r = await llamar('PUT', `/oportunidades/${id}`, { cuerpo: { nombre: 'E2E editada', etapa: 'adjudicada' } });
  verificar('edita datos -> 200', r.status === 200 && r.datos?.nombre === 'E2E editada');
  verificar('PUT ignora el cambio de etapa', r.datos?.etapa === 'deteccion');

  console.log('\nHU-02: pipeline y transiciones');
  r = await llamar('GET', '/pipeline');
  const etapas = ['deteccion', 'oferta', 'presentada', 'evaluacion', 'adjudicada', 'perdida'];
  verificar('GET /pipeline trae las seis etapas', r.status === 200 && etapas.every((e) => Array.isArray(r.datos?.[e])));
  verificar('la oportunidad aparece en deteccion', r.datos?.deteccion?.some((o) => o.id === id));

  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'evaluacion' } });
  verificar('salto deteccion -> evaluacion -> 422', r.status === 422);
  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'inventada' } });
  verificar('etapa inexistente -> 422', r.status === 422);
  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'oferta' }, tk: TOKEN_CONSULTA });
  verificar('rol de solo consulta no cambia etapa -> 403', r.status === 403);

  for (const etapa of ['oferta', 'presentada', 'evaluacion']) {
    r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa } });
    verificar(`avanza a ${etapa} -> 200`, r.status === 200 && r.datos?.oportunidad?.etapa === etapa);
  }
  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'presentada' } });
  verificar('retroceso -> 422', r.status === 422);

  console.log('\nHU-02: cierre y evento oportunidad.adjudicada');
  const escucha = await prepararEscuchaEvento();

  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'adjudicada' } });
  verificar('adjudicar sin valor ni fecha -> 422', r.status === 422);
  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, {
    cuerpo: { etapa: 'adjudicada', valor_adjudicado: 95000000, fecha_cierre: '2026-12-01' },
  });
  verificar('adjudica con valor y fecha -> 200', r.status === 200 && r.datos?.oportunidad?.etapa === 'adjudicada');

  if (escucha) {
    await new Promise((res) => setTimeout(res, 1000));
    const evento = escucha.recibidos.find((e) => e.data?.oportunidad_id === id);
    verificar('RabbitMQ recibió oportunidad.adjudicada', Boolean(evento));
    verificar('el evento trae event_id y datos', Boolean(evento?.event_id) && evento?.data?.valor_adjudicado === 95000000);
    await escucha.cerrar();
  }

  r = await llamar('PATCH', `/oportunidades/${id}/etapa`, { cuerpo: { etapa: 'evaluacion' } });
  verificar('no se reabre una oportunidad cerrada -> 422', r.status === 422);
  r = await llamar('PUT', `/oportunidades/${id}`, { cuerpo: { nombre: 'intento' } });
  verificar('no se edita una oportunidad cerrada -> 422', r.status === 422);

  console.log('\nHU-02: cierre como perdida');
  r = await llamar('POST', '/oportunidades', { cuerpo: nueva({ numero_proceso: 'E2E-002' }) });
  const id2 = r.datos?.id;
  for (const etapa of ['oferta', 'presentada', 'evaluacion']) {
    await llamar('PATCH', `/oportunidades/${id2}/etapa`, { cuerpo: { etapa } });
  }
  r = await llamar('PATCH', `/oportunidades/${id2}/etapa`, { cuerpo: { etapa: 'perdida', motivo_perdida: '  ' } });
  verificar('perdida sin motivo -> 422', r.status === 422);
  r = await llamar('PATCH', `/oportunidades/${id2}/etapa`, {
    cuerpo: { etapa: 'perdida', motivo_perdida: 'Propuesta económica superada' },
  });
  verificar('perdida con motivo -> 200', r.status === 200 && r.datos?.oportunidad?.etapa === 'perdida');

  console.log(`\nResultado: ${ok} correctas, ${fallos} fallidas`);
  console.log('Nota: las oportunidades E2E-001 y E2E-002 quedan en la BD; bórralas antes de la demo si no las quieres en el tablero.\n');
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Error inesperado (¿está el stack levantado?):', err.message);
  process.exit(1);
});