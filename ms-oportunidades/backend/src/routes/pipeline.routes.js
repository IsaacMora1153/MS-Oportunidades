const express = require("express");
const router = express.Router();
const pipelineController = require("../controllers/pipeline.controller");

// Carga segura de los middlewares de Jose Luis (J-01 y J-02)
let verificarToken = (req, res, next) => next();
let permitirRoles = () => (req, res, next) => next();

try {
  const authMiddleware = require("../middlewares/auth");
  verificarToken = authMiddleware.verificarToken || authMiddleware;
} catch {
  // Fallback temporal mientras Jose Luis fusiona J-01
}

try {
  const rolesMiddleware = require("../middlewares/roles");
  permitirRoles = rolesMiddleware.permitirRoles || rolesMiddleware;
} catch {
  // Fallback temporal mientras Jose Luis fusiona J-02
}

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
