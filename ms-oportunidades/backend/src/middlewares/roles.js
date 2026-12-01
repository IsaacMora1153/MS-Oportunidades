function permitirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.user || !rolesPermitidos.includes(req.user.rol)) {
      return res
        .status(403)
        .json({ error: 'Acceso denegado. Rol insuficiente para esta acción.' });
    }
    return next();
  };
}

module.exports = { permitirRoles };