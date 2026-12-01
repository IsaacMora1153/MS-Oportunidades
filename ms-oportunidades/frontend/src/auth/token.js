const CLAVE = "token";
const EVENTO = "auth:cambio";

// Roles que el backend deja escribir (espejo de ROLES_ESCRITURA en oportunidades.routes.js).
// Solo sirve para ocultar botones; la autorización real la hace el backend.
export const ROLES_ESCRITURA = ["comercial", "ejecutivo", "gerente", "admin"];

export function obtenerToken() {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

export function guardarToken(token) {
  try {
    localStorage.setItem(CLAVE, String(token).trim());
  } catch {
    // almacenamiento no disponible
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function borrarToken() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // almacenamiento no disponible
  }
  window.dispatchEvent(new Event(EVENTO));
}

// Suscripción para useSyncExternalStore (ver useAuth.js)
export function suscribirCambios(callback) {
  window.addEventListener(EVENTO, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENTO, callback);
    window.removeEventListener("storage", callback);
  };
}

// Lee el payload del JWT solo para mostrar datos en pantalla.
// NO verifica la firma: eso lo hace el backend.
export function decodificarToken(token) {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join(""),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function usuarioDesdeToken(token) {
  if (!token) return null;
  const payload = decodificarToken(token);
  if (!payload) return null;

  const id = payload.id ?? payload.sub;
  const rol = payload.rol ?? payload.role;
  if (!id) return null;

  const expirado = payload.exp ? payload.exp * 1000 < Date.now() : false;
  return { id: String(id), rol, expirado };
}