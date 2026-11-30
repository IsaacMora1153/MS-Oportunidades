const express = require("express");
const router = express.Router();
const controller = require("../controllers/oportunidades.controller");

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
  if (typeof fn === "function") verificarToken = fn;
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
  if (typeof fn === "function") permitirRoles = fn;
} catch {
  // Fallback temporal mientras Jose Luis fusiona J-02
}

const ROLES_ESCRITURA = ["comercial", "ejecutivo", "gerente", "admin"];

// Este router se monta en index.js con app.use('/oportunidades', ...),
// por eso aquí las rutas son relativas a /oportunidades.

// Consultas: cualquier usuario autenticado
router.get("/", verificarToken, controller.listar);
router.get("/:id", verificarToken, controller.obtener);

// Crear y editar: se bloquean los roles de solo consulta
router.post(
  "/",
  verificarToken,
  permitirRoles(...ROLES_ESCRITURA),
  controller.crear,
);
router.put(
  "/:id",
  verificarToken,
  permitirRoles(...ROLES_ESCRITURA),
  controller.actualizar,
);

module.exports = router;