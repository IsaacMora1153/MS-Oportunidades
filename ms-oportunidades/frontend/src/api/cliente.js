import { borrarToken, obtenerToken } from "../auth/token";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// Error uniforme: status 0 = no hubo respuesta del servidor
export class ApiError extends Error {
  constructor(mensaje, status = 0, cuerpo = null) {
    super(mensaje);
    this.name = "ApiError";
    this.status = status;
    this.cuerpo = cuerpo;
  }
}

function construirUrl(ruta, params) {
  const url = new URL(`${API_URL}${ruta}`);
  for (const [clave, valor] of Object.entries(params || {})) {
    if (valor !== undefined && valor !== null && valor !== "") {
      url.searchParams.set(clave, valor);
    }
  }
  return url.toString();
}

async function solicitar(metodo, ruta, { cuerpo, params, signal } = {}) {
  const headers = {};
  const token = obtenerToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) headers["Content-Type"] = "application/json";

  let respuesta;
  try {
    respuesta = await fetch(construirUrl(ruta, params), {
      method: metodo,
      headers,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError("No se pudo conectar con el servidor.");
  }

  const datos = respuesta.status === 204 ? null : await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    // Token inválido o vencido: se limpia para que la UI lo refleje
    if (respuesta.status === 401) borrarToken();

    const mensaje =
      datos?.error ||
      datos?.mensaje ||
      datos?.message ||
      `Error del servidor (HTTP ${respuesta.status})`;
    throw new ApiError(mensaje, respuesta.status, datos);
  }

  return datos;
}

export const api = {
  get: (ruta, opciones) => solicitar("GET", ruta, opciones),
  post: (ruta, cuerpo, opciones) => solicitar("POST", ruta, { ...opciones, cuerpo }),
  put: (ruta, cuerpo, opciones) => solicitar("PUT", ruta, { ...opciones, cuerpo }),
  patch: (ruta, cuerpo, opciones) => solicitar("PATCH", ruta, { ...opciones, cuerpo }),
};