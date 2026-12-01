import { useState } from "react";
import { useAuth } from "./useAuth";

// Solo para desarrollo: el login real es de otro servicio (FO-010).
// Token de prueba: node backend/scripts/generar-token.js comercial USR-001
function PanelToken() {
  const { usuario, autenticado, guardarToken, cerrarSesion } = useAuth();
  const [texto, setTexto] = useState("");

  if (!import.meta.env.DEV) return null;

  function manejarGuardar(e) {
    e.preventDefault();
    if (!texto.trim()) return;
    guardarToken(texto);
    setTexto("");
  }

  return (
    <div className="panel-token">
      {autenticado ? (
        <>
          <span>
            Sesión de prueba: <strong>{usuario.id}</strong> ({usuario.rol || "sin rol"})
          </span>
          <button type="button" onClick={cerrarSesion}>
            Quitar token
          </button>
        </>
      ) : (
        <form onSubmit={manejarGuardar}>
          <span>
            {usuario?.expirado ? "Token expirado." : "Sin token."} Pega un JWT de prueba:
          </span>
          <input
            type="text"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="eyJhbGciOi..."
          />
          <button type="submit">Guardar</button>
        </form>
      )}
    </div>
  );
}

export default PanelToken;