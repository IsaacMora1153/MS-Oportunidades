jest.mock("../src/config/db", () => ({
  query: jest.fn(),
}));
jest.mock("../src/repositories/pipeline.repository");
jest.mock("../src/config/rabbitmq");

const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const pool = require("../src/config/db");
const pipelineRepository = require("../src/repositories/pipeline.repository");
const pipelineRepositoryReal = jest.requireActual(
  "../src/repositories/pipeline.repository",
);
const rabbitmq = require("../src/config/rabbitmq");
const publicadorEventos = require("../src/events/publicador");
const pipelineService = require("../src/services/pipeline.service");
const pipelineController = require("../src/controllers/pipeline.controller");
const pipelineRoutes = require("../src/routes/pipeline.routes");
const {
  esTransicionValida,
  esEstadoFinal,
} = require("../src/services/transiciones");

describe("HU-02: Pipeline de oportunidades", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rabbitmq.obtenerConfig.mockReturnValue({
      url: "amqp://localhost:5672",
      exchange: "crm.oportunidades",
      routingKey: "oportunidad.adjudicada",
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("Reglas de transiciones (transiciones.js)", () => {
    test("permite el flujo secuencial deteccion -> oferta -> presentada -> evaluacion -> adjudicada | perdida", () => {
      expect(esTransicionValida("deteccion", "oferta")).toBe(true);
      expect(esTransicionValida("oferta", "presentada")).toBe(true);
      expect(esTransicionValida("presentada", "evaluacion")).toBe(true);
      expect(esTransicionValida("evaluacion", "adjudicada")).toBe(true);
      expect(esTransicionValida("evaluacion", "perdida")).toBe(true);
    });

    test("rechaza saltos de etapa o retrocesos", () => {
      expect(esTransicionValida("deteccion", "presentada")).toBe(false);
      expect(esTransicionValida("deteccion", "adjudicada")).toBe(false);
      expect(esTransicionValida("presentada", "oferta")).toBe(false);
      expect(esTransicionValida("evaluacion", "deteccion")).toBe(false);
    });

    test("identifica adjudicada y perdida como estados finales", () => {
      expect(esEstadoFinal("adjudicada")).toBe(true);
      expect(esEstadoFinal("perdida")).toBe(true);
      expect(esEstadoFinal("evaluacion")).toBe(false);
    });
  });

  describe("Servicio del pipeline (pipeline.service.js)", () => {
    const UUID_1 = "550e8400-e29b-41d4-a716-446655440001";
    const UUID_2 = "550e8400-e29b-41d4-a716-446655440002";
    const UUID_3 = "550e8400-e29b-41d4-a716-446655440003";
    const UUID_4 = "550e8400-e29b-41d4-a716-446655440004";
    const UUID_5 = "550e8400-e29b-41d4-a716-446655440005";
    const UUID_6 = "550e8400-e29b-41d4-a716-446655440006";
    const UUID_7 = "550e8400-e29b-41d4-a716-446655440007";
    const UUID_8 = "550e8400-e29b-41d4-a716-446655440008";
    const UUID_INEXISTENTE = "550e8400-e29b-41d4-a716-446655440999";

    test("permite una transición válida (deteccion -> oferta)", async () => {
      const spyPublicar = jest.spyOn(publicadorEventos, "publicarAdjudicada");
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_1,
        institucion_id: "INST-001",
        etapa: "deteccion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: UUID_1,
        institucion_id: "INST-001",
        etapa: "oferta",
      });

      const resultado = await pipelineService.cambiarEtapa(UUID_1, "oferta");

      expect(resultado.oportunidad.etapa).toBe("oferta");
      expect(resultado.advertencia).toBeNull();
      expect(spyPublicar).not.toHaveBeenCalled();
      expect(pipelineRepository.actualizarEtapa).toHaveBeenCalledWith(UUID_1, {
        etapa: "oferta",
        valorAdjudicado: null,
        fechaCierre: null,
        motivoPerdida: null,
      });
    });

    test("rechaza con 422 una transición inválida (salto de etapa)", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_2,
        institucion_id: "INST-002",
        etapa: "deteccion",
      });

      await expect(
        pipelineService.cambiarEtapa(UUID_2, "evaluacion"),
      ).rejects.toMatchObject({
        status: 422,
      });
      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("rechaza con 422 una etapa inexistente", async () => {
      await expect(
        pipelineService.cambiarEtapa(UUID_1, "etapa_invalida"),
      ).rejects.toMatchObject({
        status: 422,
      });
      expect(pipelineRepository.obtenerPorId).not.toHaveBeenCalled();
      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("rechaza con 404 si la oportunidad no existe", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue(null);

      await expect(
        pipelineService.cambiarEtapa(UUID_INEXISTENTE, "oferta"),
      ).rejects.toMatchObject({
        status: 404,
      });
    });

    test("exige valor_adjudicado (> 0) y fecha_cierre válida (YYYY-MM-DD) al adjudicar", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_3,
        institucion_id: "INST-003",
        etapa: "evaluacion",
      });

      await expect(
        pipelineService.cambiarEtapa(UUID_3, "adjudicada", {
          valor_adjudicado: 0,
          fecha_cierre: "2026-11-30",
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(UUID_3, "adjudicada", {
          valor_adjudicado: "no-numerico",
          fecha_cierre: "2026-11-30",
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(UUID_3, "adjudicada", {
          valor_adjudicado: 500000000,
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(UUID_3, "adjudicada", {
          valor_adjudicado: 500000000,
          fecha_cierre: "30/11/2026",
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(UUID_3, "adjudicada", {
          valor_adjudicado: 500000000,
          fecha_cierre: "2026-02-30",
        }),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("Y-05: adjudica correctamente, guarda primero en BD y llama al publicador real con firma y tipos exactos", async () => {
      const ordenEjecucion = [];
      const canalMock = {
        publish: jest.fn(() => {
          ordenEjecucion.push("publicar_broker");
          return true;
        }),
        waitForConfirms: jest.fn().mockResolvedValue(),
      };
      rabbitmq.obtenerCanal.mockResolvedValue(canalMock);

      const spyPublicar = jest.spyOn(publicadorEventos, "publicarAdjudicada");

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_4,
        institucion_id: "INST-004",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockImplementation(async () => {
        ordenEjecucion.push("guardar_bd");
        return {
          id: UUID_4,
          institucion_id: "INST-004",
          etapa: "adjudicada",
          // Simula tipos devueltos por pg (NUMERIC como string y DATE como Date)
          valor_adjudicado: "450000000.00",
          fecha_cierre: new Date("2026-11-30T00:00:00.000Z"),
          motivo_perdida: null,
        };
      });

      const resultado = await pipelineService.cambiarEtapa(
        UUID_4,
        "adjudicada",
        { valor_adjudicado: "450000000", fecha_cierre: "2026-11-30" },
      );

      expect(resultado.oportunidad.etapa).toBe("adjudicada");
      expect(resultado.advertencia).toBeNull();
      expect(ordenEjecucion).toEqual(["guardar_bd", "publicar_broker"]);

      expect(spyPublicar).toHaveBeenCalledTimes(1);
      expect(spyPublicar).toHaveBeenCalledWith({
        oportunidadId: UUID_4,
        institucionId: "INST-004",
        valorAdjudicado: 450000000,
        fechaCierre: "2026-11-30",
      });

      const argumentoRecibido = spyPublicar.mock.calls[0][0];
      expect(typeof argumentoRecibido.oportunidadId).toBe("string");
      expect(typeof argumentoRecibido.institucionId).toBe("string");
      expect(typeof argumentoRecibido.valorAdjudicado).toBe("number");
      expect(typeof argumentoRecibido.fechaCierre).toBe("string");

      expect(canalMock.publish).toHaveBeenCalledTimes(1);
      const [exchange, routingKey, buffer] = canalMock.publish.mock.calls[0];
      expect(exchange).toBe("crm.oportunidades");
      expect(routingKey).toBe("oportunidad.adjudicada");

      const eventoPublicado = JSON.parse(buffer.toString("utf8"));
      expect(eventoPublicado).toMatchObject({
        event_type: "oportunidad.adjudicada",
        data: {
          oportunidad_id: UUID_4,
          institucion_id: "INST-004",
          valor_adjudicado: 450000000,
          fecha_cierre: "2026-11-30",
        },
      });
      expect(canalMock.waitForConfirms).toHaveBeenCalledTimes(1);
    });

    test("Y-05: si RabbitMQ falla (publicador retorna false), conserva el cambio en BD y retorna advertencia sin lanzar error", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      rabbitmq.obtenerCanal.mockRejectedValue(
        new Error("connect ECONNREFUSED 127.0.0.1:5672"),
      );

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_4,
        institucion_id: "INST-004",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: UUID_4,
        institucion_id: "INST-004",
        etapa: "adjudicada",
        valor_adjudicado: "450000000.00",
        fecha_cierre: "2026-11-30",
        motivo_perdida: null,
      });

      const resultado = await pipelineService.cambiarEtapa(
        UUID_4,
        "adjudicada",
        { valor_adjudicado: 450000000, fecha_cierre: "2026-11-30" },
      );

      expect(pipelineRepository.actualizarEtapa).toHaveBeenCalledTimes(1);
      expect(resultado.oportunidad.etapa).toBe("adjudicada");
      expect(resultado.advertencia).toBe(
        pipelineService.ADVERTENCIA_FALLO_EVENTO,
      );
      expect(warnSpy).toHaveBeenCalled();
    });

    test("Y-05: soporta stub inyectado por opciones y maneja también un rechazo inesperado sin perder el cambio", async () => {
      jest.spyOn(console, "warn").mockImplementation(() => {});

      const stubRechazado = jest
        .fn()
        .mockRejectedValue(new Error("Fallo inesperado en stub"));

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_4,
        institucion_id: "INST-004",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: UUID_4,
        institucion_id: "INST-004",
        etapa: "adjudicada",
        valor_adjudicado: "300000000.00",
        fecha_cierre: "2026-12-01",
        motivo_perdida: null,
      });

      const resultado = await pipelineService.cambiarEtapa(
        UUID_4,
        "adjudicada",
        { valor_adjudicado: 300000000, fecha_cierre: "2026-12-01" },
        { publicarAdjudicada: stubRechazado },
      );

      expect(stubRechazado).toHaveBeenCalledTimes(1);
      expect(resultado.oportunidad.etapa).toBe("adjudicada");
      expect(resultado.advertencia).toBe(
        pipelineService.ADVERTENCIA_FALLO_EVENTO,
      );
    });

    test("exige motivo_perdida al marcar como perdida", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_5,
        institucion_id: "INST-005",
        etapa: "evaluacion",
      });

      await expect(
        pipelineService.cambiarEtapa(UUID_5, "perdida", {
          motivo_perdida: "   ",
        }),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("marca como perdida correctamente sin publicar evento de adjudicación", async () => {
      const publicarAdjudicadaStub = jest.fn();

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_6,
        institucion_id: "INST-006",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: UUID_6,
        institucion_id: "INST-006",
        etapa: "perdida",
        valor_adjudicado: null,
        fecha_cierre: null,
        motivo_perdida: "Oferta económica fuera de presupuesto",
      });

      const resultado = await pipelineService.cambiarEtapa(
        UUID_6,
        "perdida",
        { motivo_perdida: "Oferta económica fuera de presupuesto" },
        { publicarAdjudicada: publicarAdjudicadaStub },
      );

      expect(resultado.oportunidad.etapa).toBe("perdida");
      expect(resultado.advertencia).toBeNull();
      expect(publicarAdjudicadaStub).not.toHaveBeenCalled();
    });

    test("rechaza con 422 la reapertura de una oportunidad adjudicada o perdida", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_7,
        institucion_id: "INST-007",
        etapa: "adjudicada",
      });

      await expect(
        pipelineService.cambiarEtapa(UUID_7, "evaluacion"),
      ).rejects.toMatchObject({ status: 422 });

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_8,
        institucion_id: "INST-008",
        etapa: "perdida",
      });

      await expect(
        pipelineService.cambiarEtapa(UUID_8, "oferta"),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("obtenerPipeline retorna las oportunidades agrupadas por etapa", async () => {
      const agrupadasMock = {
        deteccion: [{ id: UUID_1, nombre: "Licitación A", etapa: "deteccion" }],
        oferta: [],
        presentada: [],
        evaluacion: [],
        adjudicada: [],
        perdida: [],
      };
      pipelineRepository.listarAgrupadasPorEtapa.mockResolvedValue(
        agrupadasMock,
      );

      const resultado = await pipelineService.obtenerPipeline();
      expect(resultado).toEqual(agrupadasMock);
    });
  });

  describe("Controlador del pipeline (pipeline.controller.js)", () => {
    const UUID_CTRL = "550e8400-e29b-41d4-a716-446655440010";

    function crearResMock() {
      const res = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    }

    test("responde HTTP 200 sin campo advertencia cuando RabbitMQ publica correctamente", async () => {
      const canalMock = {
        publish: jest.fn().mockReturnValue(true),
        waitForConfirms: jest.fn().mockResolvedValue(),
      };
      rabbitmq.obtenerCanal.mockResolvedValue(canalMock);

      const oportunidadGuardada = {
        id: UUID_CTRL,
        institucion_id: "INST-010",
        etapa: "adjudicada",
        valor_adjudicado: "500000000.00",
        fecha_cierre: "2026-11-30",
        motivo_perdida: null,
      };

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_CTRL,
        institucion_id: "INST-010",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue(oportunidadGuardada);

      const req = {
        params: { id: UUID_CTRL },
        body: {
          etapa: "adjudicada",
          valor_adjudicado: 500000000,
          fecha_cierre: "2026-11-30",
        },
      };
      const res = crearResMock();
      const next = jest.fn();

      await pipelineController.cambiarEtapa(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        mensaje: "Etapa actualizada correctamente",
        oportunidad: oportunidadGuardada,
      });
    });

    test("responde HTTP 200 con advertencia (y no 500) cuando RabbitMQ no responde al adjudicar", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      jest.spyOn(console, "warn").mockImplementation(() => {});

      rabbitmq.obtenerCanal.mockRejectedValue(
        new Error("Broker RabbitMQ no disponible"),
      );

      const oportunidadGuardada = {
        id: UUID_CTRL,
        institucion_id: "INST-010",
        etapa: "adjudicada",
        valor_adjudicado: "500000000.00",
        fecha_cierre: "2026-11-30",
        motivo_perdida: null,
      };

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_CTRL,
        institucion_id: "INST-010",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue(oportunidadGuardada);

      const req = {
        params: { id: UUID_CTRL },
        body: {
          etapa: "adjudicada",
          valor_adjudicado: 500000000,
          fecha_cierre: "2026-11-30",
        },
      };
      const res = crearResMock();
      const next = jest.fn();

      await pipelineController.cambiarEtapa(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        mensaje: "Etapa actualizada correctamente",
        oportunidad: oportunidadGuardada,
        advertencia: pipelineService.ADVERTENCIA_FALLO_EVENTO,
      });
    });
  });

  describe("Repositorio del pipeline (pipeline.repository.js - Observación #4)", () => {
    const UUID_REPO = "550e8400-e29b-41d4-a716-446655440020";

    test("formatea fecha_limite_oferta y fecha_cierre como texto YYYY-MM-DD (::text) en las consultas SQL", async () => {
      const filaSimulada = {
        id: UUID_REPO,
        nombre: "Proceso SECOP II",
        institucion_id: "INST-020",
        responsable_id: "USR-001",
        valor_estimado: "200000000.00",
        fecha_limite_oferta: "2026-12-15",
        etapa: "adjudicada",
        valor_adjudicado: "195000000.00",
        fecha_cierre: "2026-11-30",
        motivo_perdida: null,
      };

      pool.query.mockResolvedValue({ rows: [filaSimulada] });

      const porId = await pipelineRepositoryReal.obtenerPorId(UUID_REPO);
      expect(porId.fecha_limite_oferta).toBe("2026-12-15");
      expect(porId.fecha_cierre).toBe("2026-11-30");
      expect(pool.query.mock.calls[0][0]).toContain(
        "fecha_limite_oferta::text AS fecha_limite_oferta",
      );
      expect(pool.query.mock.calls[0][0]).toContain(
        "fecha_cierre::text AS fecha_cierre",
      );

      const actualizada = await pipelineRepositoryReal.actualizarEtapa(
        UUID_REPO,
        {
          etapa: "adjudicada",
          valorAdjudicado: 195000000,
          fechaCierre: "2026-11-30",
        },
      );
      expect(actualizada.fecha_cierre).toBe("2026-11-30");
      expect(pool.query.mock.calls[1][0]).toContain(
        "fecha_limite_oferta::text AS fecha_limite_oferta",
      );
      expect(pool.query.mock.calls[1][0]).toContain(
        "fecha_cierre::text AS fecha_cierre",
      );

      const agrupadas = await pipelineRepositoryReal.listarAgrupadasPorEtapa();
      expect(agrupadas.adjudicada[0].fecha_limite_oferta).toBe("2026-12-15");
      expect(agrupadas.adjudicada[0].fecha_cierre).toBe("2026-11-30");
      expect(pool.query.mock.calls[2][0]).toContain(
        "fecha_limite_oferta::text AS fecha_limite_oferta",
      );
      expect(pool.query.mock.calls[2][0]).toContain(
        "fecha_cierre::text AS fecha_cierre",
      );
    });
  });

  describe("Rutas del pipeline (pipeline.routes.js - Observación #1)", () => {
    const SECRET_TEST = "secreto-pruebas-pipeline";
    const UUID_RUTA = "550e8400-e29b-41d4-a716-446655440030";
    let secretOriginal;
    let app;

    beforeEach(() => {
      secretOriginal = process.env.JWT_SECRET;
      process.env.JWT_SECRET = SECRET_TEST;
      app = express();
      app.use(express.json());
      app.use("/", pipelineRoutes);
    });

    afterEach(() => {
      if (secretOriginal === undefined) {
        delete process.env.JWT_SECRET;
      } else {
        process.env.JWT_SECRET = secretOriginal;
      }
    });

    test("exige token JWT válido (401) en GET /pipeline", async () => {
      const respuesta = await request(app).get("/pipeline");
      expect(respuesta.status).toBe(401);
    });

    test("bloquea con 403 roles sin permiso de escritura en PATCH /oportunidades/:id/etapa", async () => {
      const tokenSoloLectura = jwt.sign(
        { id: "USR-099", rol: "auditor" },
        SECRET_TEST,
      );

      const respuesta = await request(app)
        .patch(`/oportunidades/${UUID_RUTA}/etapa`)
        .set("Authorization", `Bearer ${tokenSoloLectura}`)
        .send({ etapa: "oferta" });

      expect(respuesta.status).toBe(403);
    });

    test("permite PATCH /oportunidades/:id/etapa con rol autorizado (comercial)", async () => {
      const tokenComercial = jwt.sign(
        { id: "USR-001", rol: "comercial" },
        SECRET_TEST,
      );

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: UUID_RUTA,
        institucion_id: "INST-030",
        etapa: "deteccion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: UUID_RUTA,
        institucion_id: "INST-030",
        etapa: "oferta",
        fecha_limite_oferta: "2026-12-20",
        fecha_cierre: null,
      });

      const respuesta = await request(app)
        .patch(`/oportunidades/${UUID_RUTA}/etapa`)
        .set("Authorization", `Bearer ${tokenComercial}`)
        .send({ etapa: "oferta" });

      expect(respuesta.status).toBe(200);
      expect(respuesta.body.oportunidad.etapa).toBe("oferta");
    });
  });
});
