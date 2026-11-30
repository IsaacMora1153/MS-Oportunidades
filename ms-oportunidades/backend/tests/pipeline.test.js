jest.mock("../src/repositories/pipeline.repository");

const pipelineRepository = require("../src/repositories/pipeline.repository");
const pipelineService = require("../src/services/pipeline.service");
const {
  esTransicionValida,
  esEstadoFinal,
} = require("../src/services/transiciones");

describe("HU-02: Pipeline de oportunidades", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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
    test("permite una transición válida (deteccion -> oferta)", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 1,
        institucion_id: "INST-001",
        etapa: "deteccion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: 1,
        institucion_id: "INST-001",
        etapa: "oferta",
      });

      const resultado = await pipelineService.cambiarEtapa(1, "oferta");

      expect(resultado.etapa).toBe("oferta");
      expect(pipelineRepository.actualizarEtapa).toHaveBeenCalledWith(1, {
        etapa: "oferta",
        valorAdjudicado: null,
        fechaCierre: null,
        motivoPerdida: null,
      });
    });

    test("rechaza con 422 una transición inválida (salto de etapa)", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 2,
        institucion_id: "INST-002",
        etapa: "deteccion",
      });

      await expect(
        pipelineService.cambiarEtapa(2, "evaluacion"),
      ).rejects.toMatchObject({
        status: 422,
      });
      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("rechaza con 422 una etapa inexistente", async () => {
      await expect(
        pipelineService.cambiarEtapa(1, "etapa_invalida"),
      ).rejects.toMatchObject({
        status: 422,
      });
      expect(pipelineRepository.obtenerPorId).not.toHaveBeenCalled();
      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("rechaza con 404 si la oportunidad no existe", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue(null);

      await expect(
        pipelineService.cambiarEtapa(999, "oferta"),
      ).rejects.toMatchObject({
        status: 404,
      });
    });

    test("exige valor_adjudicado (> 0) y fecha_cierre al adjudicar", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 3,
        institucion_id: "INST-003",
        etapa: "evaluacion",
      });

      await expect(
        pipelineService.cambiarEtapa(3, "adjudicada", {
          valor_adjudicado: 0,
          fecha_cierre: "2026-11-30",
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(3, "adjudicada", {
          valor_adjudicado: "no-numerico",
          fecha_cierre: "2026-11-30",
        }),
      ).rejects.toMatchObject({ status: 422 });

      await expect(
        pipelineService.cambiarEtapa(3, "adjudicada", {
          valor_adjudicado: 500000000,
        }),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("adjudica correctamente, guarda primero y publica el evento con el publicador simulado (stub)", async () => {
      const ordenEjecucion = [];
      const publicarAdjudicadaStub = jest.fn().mockImplementation(async () => {
        ordenEjecucion.push("publicar");
        return true;
      });

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 4,
        institucion_id: "INST-004",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockImplementation(async () => {
        ordenEjecucion.push("guardar");
        return {
          id: 4,
          institucion_id: "INST-004",
          etapa: "adjudicada",
          valor_adjudicado: 450000000,
          fecha_cierre: "2026-11-30",
          motivo_perdida: null,
        };
      });

      const resultado = await pipelineService.cambiarEtapa(
        4,
        "adjudicada",
        { valor_adjudicado: 450000000, fecha_cierre: "2026-11-30" },
        { publicarAdjudicada: publicarAdjudicadaStub },
      );

      expect(resultado.etapa).toBe("adjudicada");
      expect(ordenEjecucion).toEqual(["guardar", "publicar"]);
      expect(publicarAdjudicadaStub).toHaveBeenCalledTimes(1);
      expect(publicarAdjudicadaStub).toHaveBeenCalledWith({
        oportunidadId: 4,
        institucionId: "INST-004",
        valorAdjudicado: 450000000,
        fechaCierre: "2026-11-30",
      });
    });

    test("exige motivo_perdida al marcar como perdida", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 5,
        institucion_id: "INST-005",
        etapa: "evaluacion",
      });

      await expect(
        pipelineService.cambiarEtapa(5, "perdida", { motivo_perdida: "   " }),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("marca como perdida correctamente sin publicar evento de adjudicación", async () => {
      const publicarAdjudicadaStub = jest.fn();

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 6,
        institucion_id: "INST-006",
        etapa: "evaluacion",
      });
      pipelineRepository.actualizarEtapa.mockResolvedValue({
        id: 6,
        institucion_id: "INST-006",
        etapa: "perdida",
        valor_adjudicado: null,
        fecha_cierre: null,
        motivo_perdida: "Oferta económica fuera de presupuesto",
      });

      const resultado = await pipelineService.cambiarEtapa(
        6,
        "perdida",
        { motivo_perdida: "Oferta económica fuera de presupuesto" },
        { publicarAdjudicada: publicarAdjudicadaStub },
      );

      expect(resultado.etapa).toBe("perdida");
      expect(publicarAdjudicadaStub).not.toHaveBeenCalled();
    });

    test("rechaza con 422 la reapertura de una oportunidad adjudicada o perdida", async () => {
      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 7,
        institucion_id: "INST-007",
        etapa: "adjudicada",
      });

      await expect(
        pipelineService.cambiarEtapa(7, "evaluacion"),
      ).rejects.toMatchObject({ status: 422 });

      pipelineRepository.obtenerPorId.mockResolvedValue({
        id: 8,
        institucion_id: "INST-008",
        etapa: "perdida",
      });

      await expect(
        pipelineService.cambiarEtapa(8, "oferta"),
      ).rejects.toMatchObject({ status: 422 });

      expect(pipelineRepository.actualizarEtapa).not.toHaveBeenCalled();
    });

    test("obtenerPipeline retorna las oportunidades agrupadas por etapa", async () => {
      const agrupadasMock = {
        deteccion: [{ id: 1, nombre: "Licitación A", etapa: "deteccion" }],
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
});
