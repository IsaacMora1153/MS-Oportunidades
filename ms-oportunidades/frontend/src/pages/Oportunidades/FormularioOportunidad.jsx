import { useState } from "react";
import { api } from "../../api/cliente";

function FormularioOportunidad({ modo, oportunidad, onGuardado, onCancelar }) {
  const editando = modo === "editar";
  const [campos, setCampos] = useState({
    nombre: oportunidad?.nombre ?? "",
    descripcion: oportunidad?.descripcion ?? "",
    numero_proceso: oportunidad?.numero_proceso ?? "",
    institucion_id: oportunidad?.institucion_id ?? "",
    valor_estimado: oportunidad?.valor_estimado ?? "",
    fecha_limite_oferta: oportunidad?.fecha_limite_oferta ?? "",
  });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  function cambiar(e) {
    setCampos({ ...campos, [e.target.name]: e.target.value });
  }

  async function enviar(e) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const cuerpo = {
        ...campos,
        valor_estimado: campos.valor_estimado === "" ? "" : Number(campos.valor_estimado),
      };
      if (editando) {
        await api.put(`/oportunidades/${encodeURIComponent(oportunidad.id)}`, cuerpo);
      } else {
        await api.post("/oportunidades", cuerpo);
      }
      onGuardado();
    } catch (err) {
      // Aquí aparece, por ejemplo: "La institución 'x' no existe en MS-Instituciones"
      setError(err.message || "No se pudo guardar la oportunidad.");
      setGuardando(false);
    }
  }

  return (
    <div className="op-modal-fondo" role="dialog" aria-modal="true">
      <form className="op-modal" onSubmit={enviar}>
        <h2>{editando ? "Editar oportunidad" : "Nueva oportunidad"}</h2>

        {error && <p className="op-error">{error}</p>}

        <label>
          Nombre *
          <input name="nombre" value={campos.nombre} onChange={cambiar} />
        </label>
        <label>
          Institución (id en MS-Instituciones) *
          <input
            name="institucion_id"
            placeholder="inst-1"
            value={campos.institucion_id}
            onChange={cambiar}
          />
        </label>
        <label>
          Valor estimado (COP) *
          <input
            type="number"
            min="0"
            step="any"
            name="valor_estimado"
            value={campos.valor_estimado}
            onChange={cambiar}
          />
        </label>
        <label>
          Fecha límite de oferta *
          <input
            type="date"
            name="fecha_limite_oferta"
            value={campos.fecha_limite_oferta}
            onChange={cambiar}
          />
        </label>
        <label>
          Número de proceso (SECOP)
          <input
            name="numero_proceso"
            value={campos.numero_proceso}
            onChange={cambiar}
          />
        </label>
        <label>
          Descripción
          <textarea
            rows="3"
            name="descripcion"
            value={campos.descripcion}
            onChange={cambiar}
          />
        </label>

        <div className="op-modal-acciones">
          <button type="button" className="op-btn" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </button>
          <button type="submit" className="op-btn op-btn-primario" disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default FormularioOportunidad;