const express = require("express");
const router = express.Router();
const pipelineController = require("../controllers/pipeline.controller");
const { verificarToken } = require("../middlewares/auth");
const { permitirRoles } = require("../middlewares/roles");

// GET /pipeline -> Oportunidades agrupadas por etapa (cualquier usuario autenticado)
router.get("/pipeline", verificarToken, pipelineController.obtenerPipeline);

// PATCH /oportunidades/:id/etapa -> Cambio de etapa (bloquea roles de solo consulta)
router.patch(
  "/oportunidades/:id/etapa",
  verificarToken,
  permitirRoles("comercial", "ejecutivo", "gerente", "admin"),
  pipelineController.cambiarEtapa,
);

module.exports = router;
