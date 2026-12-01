const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const { verificarToken } = require('../src/middlewares/auth');
const { permitirRoles } = require('../src/middlewares/roles');

const SECRET = 'secreto_de_prueba';

// Mini aplicación que usa los middlewares reales, igual que las rutas del servicio
function crearApp() {
  const app = express();
  app.use(express.json());

  app.get('/consulta', verificarToken, (req, res) => res.json(req.user));

  app.post(
    '/escritura',
    verificarToken,
    permitirRoles('comercial', 'ejecutivo', 'gerente', 'admin'),
    (req, res) => res.status(201).json({ ok: true }),
  );

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.message });
  });

  return app;
}

const firmar = (payload, opciones = {}, secreto = SECRET) =>
  jwt.sign(payload, secreto, { expiresIn: '1h', ...opciones });

describe('J-01: middleware JWT (verificarToken)', () => {
  let secretoOriginal;
  let app;

  beforeAll(() => {
    secretoOriginal = process.env.JWT_SECRET;
    process.env.JWT_SECRET = SECRET;
    app = crearApp();
  });

  afterAll(() => {
    if (secretoOriginal === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secretoOriginal;
  });

  test('responde 401 si falta el encabezado Authorization', async () => {
    const res = await request(app).get('/consulta');
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/token JWT/i);
  });

  test('responde 401 si el esquema no es Bearer', async () => {
    const token = firmar({ id: 'USR-001', rol: 'comercial' });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Basic ${token}`);
    expect(res.status).toBe(401);
  });

  test('responde 401 si el token está mal formado', async () => {
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', 'Bearer esto.no.es-un-jwt');
    expect(res.status).toBe(401);
  });

  test('responde 401 si el token fue firmado con otro secreto', async () => {
    const token = firmar({ id: 'USR-001', rol: 'comercial' }, {}, 'otro_secreto');
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  test('responde 401 si el token está vencido', async () => {
    const token = firmar({ id: 'USR-001', rol: 'comercial' }, { expiresIn: -10 });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  test('responde 401 si el token no trae identificador de usuario', async () => {
    const token = firmar({ rol: 'comercial' });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  test('con un token válido deja req.user = { id, rol }', async () => {
    const token = firmar({ id: 'USR-001', rol: 'comercial' });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'USR-001', rol: 'comercial' });
  });

  test('acepta los campos alternativos sub y role', async () => {
    const token = firmar({ sub: 'USR-009', role: 'gerente' });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 'USR-009', rol: 'gerente' });
  });

  test('responde 500 si JWT_SECRET no está configurada', async () => {
    const token = firmar({ id: 'USR-001', rol: 'comercial' });
    delete process.env.JWT_SECRET;
    try {
      const res = await request(app)
        .get('/consulta')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(500);
    } finally {
      process.env.JWT_SECRET = SECRET;
    }
  });
});

describe('J-02: middleware de roles (permitirRoles)', () => {
  let secretoOriginal;
  let app;

  beforeAll(() => {
    secretoOriginal = process.env.JWT_SECRET;
    process.env.JWT_SECRET = SECRET;
    app = crearApp();
  });

  afterAll(() => {
    if (secretoOriginal === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secretoOriginal;
  });

  test.each(['comercial', 'ejecutivo', 'gerente', 'admin'])(
    'el rol %s puede escribir (201)',
    async (rol) => {
      const token = firmar({ id: 'USR-001', rol });
      const res = await request(app)
        .post('/escritura')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(201);
    },
  );

  test('un rol de solo consulta recibe 403 al escribir', async () => {
    const token = firmar({ id: 'USR-002', rol: 'consulta' });
    const res = await request(app)
      .post('/escritura')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Rol insuficiente/i);
  });

  test('un token sin rol recibe 403 al escribir', async () => {
    const token = firmar({ id: 'USR-003' });
    const res = await request(app)
      .post('/escritura')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('el rol de solo consulta sí puede leer (200)', async () => {
    const token = firmar({ id: 'USR-002', rol: 'consulta' });
    const res = await request(app)
      .get('/consulta')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
  });

  test('sin token se rechaza con 401 antes de revisar el rol', async () => {
    const res = await request(app).post('/escritura');
    expect(res.status).toBe(401);
  });
});