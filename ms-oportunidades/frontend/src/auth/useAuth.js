import { useMemo, useSyncExternalStore } from "react";
import {
  ROLES_ESCRITURA,
  borrarToken,
  guardarToken,
  obtenerToken,
  suscribirCambios,
  usuarioDesdeToken,
} from "./token";

export function useAuth() {
  const token = useSyncExternalStore(suscribirCambios, obtenerToken, () => null);
  const usuario = useMemo(() => usuarioDesdeToken(token), [token]);

  return {
    token,
    usuario,
    autenticado: Boolean(usuario) && !usuario.expirado,
    puedeEscribir: Boolean(usuario) && ROLES_ESCRITURA.includes(usuario.rol),
    guardarToken,
    cerrarSesion: borrarToken,
  };
}