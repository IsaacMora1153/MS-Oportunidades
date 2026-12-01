jest.mock('../src/config/rabbitmq', () => ({
  obtenerConfig: jest.fn(),
  obtenerCanal: jest.fn(),
}));

const { obtenerConfig, obtenerCanal } = require('../src/config/rabbitmq');
const { publicarAdjudicada } = require('../src/events/publicador');

const DATOS = {
  oportunidadId: '550e8400-e29b-41d4-a716-446655440001',
  institucionId: 'inst-1',
  valorAdjudicado: 450000000,
  fechaCierre: '2026-11-30',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe('J-04: publicador del evento oportunidad.adjudicada', () => {
  let canal;
  let errorSpy;

  beforeEach(() => {
    jest.clearAllMocks();

    canal = {
      publish: jest.fn().mockReturnValue(true),
      waitForConfirms: jest.fn().mockResolvedValue(undefined),
    };
    obtenerConfig.mockReturnValue({
      exchange: 'crm.oportunidades',
      routingKey: 'oportunidad.adjudicada',
    });
    obtenerCanal.mockResolvedValue(canal);

    // Los fallos se registran con console.error; se silencia para no ensuciar la salida
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  function leerEventoPublicado() {
    const [, , contenido] = canal.publish.mock.calls[0];
    return JSON.parse(contenido.toString());
  }

  test('devuelve true cuando el broker confirma la recepción', async () => {
    await expect(publicarAdjudicada(DATOS)).resolves.toBe(true);
    expect(canal.publish).toHaveBeenCalledTimes(1);
    expect(canal.waitForConfirms).toHaveBeenCalledTimes(1);
  });

  test('publica en el exchange y la routing key configurados', async () => {
    await publicarAdjudicada(DATOS);
    const [exchange, routingKey] = canal.publish.mock.calls[0];
    expect(exchange).toBe('crm.oportunidades');
    expect(routingKey).toBe('oportunidad.adjudicada');
  });

  test('el mensaje incluye event_id (UUID), tipo y fecha de emisión', async () => {
    await publicarAdjudicada(DATOS);
    const evento = leerEventoPublicado();

    expect(evento.event_id).toMatch(UUID);
    expect(evento.event_type).toBe('oportunidad.adjudicada');
    expect(new Date(evento.emitido_en).toISOString()).toBe(evento.emitido_en);
  });

  test('el cuerpo trae oportunidad, institución, valor y fecha', async () => {
    await publicarAdjudicada(DATOS);
    expect(leerEventoPublicado().data).toEqual({
      oportunidad_id: DATOS.oportunidadId,
      institucion_id: DATOS.institucionId,
      valor_adjudicado: DATOS.valorAdjudicado,
      fecha_cierre: DATOS.fechaCierre,
    });
  });

  test('el mensaje es persistente, JSON y su messageId es el event_id', async () => {
    await publicarAdjudicada(DATOS);
    const [, , contenido, opciones] = canal.publish.mock.calls[0];

    expect(Buffer.isBuffer(contenido)).toBe(true);
    expect(opciones).toMatchObject({
      persistent: true,
      contentType: 'application/json',
    });
    expect(opciones.messageId).toBe(leerEventoPublicado().event_id);
  });

  test('cada publicación genera un event_id distinto', async () => {
    await publicarAdjudicada(DATOS);
    await publicarAdjudicada(DATOS);
    const id1 = JSON.parse(canal.publish.mock.calls[0][2].toString()).event_id;
    const id2 = JSON.parse(canal.publish.mock.calls[1][2].toString()).event_id;
    expect(id1).not.toBe(id2);
  });

  test('espera la confirmación después de publicar', async () => {
    const orden = [];
    canal.publish.mockImplementation(() => {
      orden.push('publish');
      return true;
    });
    canal.waitForConfirms.mockImplementation(async () => {
      orden.push('confirmacion');
    });

    await publicarAdjudicada(DATOS);
    expect(orden).toEqual(['publish', 'confirmacion']);
  });

  test('si no hay conexión a RabbitMQ devuelve false y no lanza error', async () => {
    obtenerCanal.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(publicarAdjudicada(DATOS)).resolves.toBe(false);
    expect(canal.publish).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0][0]).toContain(DATOS.oportunidadId);
  });

  test('si el broker no confirma devuelve false y no lanza error', async () => {
    canal.waitForConfirms.mockRejectedValue(new Error('mensaje rechazado'));

    await expect(publicarAdjudicada(DATOS)).resolves.toBe(false);
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});