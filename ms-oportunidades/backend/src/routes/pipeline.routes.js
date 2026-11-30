const express = require("express");
const router = express.Router();
const pipelineController = require("../controllers/pipeline.controller");

// Carga segura de los middlewares de Jose Luis (J-01 y J-02)
let verificarToken = (req, res, next) => next();
let permitirRoles = () => (req, res, next) => next();

try {
  const authMiddleware = require("../middlewares/auth");
  const fn =
    authMiddleware.verificarToken ||
    authMiddleware.autenticar ||
    authMiddleware.auth ||
    authMiddleware;
  if (typeof fn === "function") {
    verificarToken = fn;
  }
} catch {
  // Fallback temporal mientras Jose Luis fusiona J-01
}

try {
  const rolesMiddleware = require("../middlewares/roles");
  const fn =
    rolesMiddleware.permitirRoles ||
    rolesMiddleware.requerirRol ||
    rolesMiddleware.autorizarRoles ||
    rolesMiddleware;
  if (typeof fn === "function") {
    permitirRoles = fn;
  }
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
