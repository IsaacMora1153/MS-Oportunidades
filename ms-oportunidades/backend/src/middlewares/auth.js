const jwt = require('jsonwebtoken');

function noAutorizado(res) {
  return res
    .status(401)
    .json({ error: 'No autorizado. Debe proporcionar un token JWT válido.' });
}

function verificarToken(req, res, next) {
  const [esquema, token] = (req.headers.authorization || '').split(' ');
  if (esquema !== 'Bearer' || !token) return noAutorizado(res);

  if (!process.env.JWT_SECRET) {
    const error = new Error('JWT_SECRET no está configurada');
    error.status = 500;
    return next(error);
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const id = payload.id ?? payload.sub;
    const rol = payload.rol ?? payload.role;
    if (!id) return noAutorizado(res);

    req.user = { id: String(id), rol };
    return next();
  } catch {
    return noAutorizado(res);
  }
}

module.exports = { verificarToken };