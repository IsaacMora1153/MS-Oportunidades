import { useState } from "react";

function ModalCierre({
  oportunidad,
  etapaDestino,
  onConfirmar,
  onCancelar,
  cargando,
}) {
  const [valorAdjudicado, setValorAdjudicado] = useState(
    oportunidad?.valor_estimado ?? "",
  );
  const [fechaCierre, setFechaCierre] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [motivoPerdida, setMotivoPerdida] = useState("");
  const [errorLocal, setErrorLocal] = useState("");

  if (!oportunidad || !etapaDestino) return null;

  const esAdjudicada = etapaDestino === "adjudicada";

  function manejarSubmit(e) {
    e.preventDefault();
    setErrorLocal("");

    if (esAdjudicada) {
      if (!valorAdjudicado || Number(valorAdjudicado) <= 0 || !fechaCierre) {
        setErrorLocal(
          "Debes ingresar un valor adjudicado mayor a 0 y una fecha de cierre.",
        );
        return;
      }
      onConfirmar({
        valor_adjudicado: Number(valorAdjudicado),
        fecha_cierre: fechaCierre,
      });
    } else {
      if (!motivoPerdida.trim()) {
        setErrorLocal("Debes indicar el motivo de pérdida.");
        return;
      }
      onConfirmar({
        motivo_perdida: motivoPerdida.trim(),
      });
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3>
          {esAdjudicada
            ? "Cerrar oportunidad como Adjudicada"
            : "Cerrar oportunidad como Perdida"}
        </h3>
        <p className="modal-subtitle">{oportunidad.nombre}</p>

        {errorLocal && <p className="modal-error">{errorLocal}</p>}

        <form onSubmit={manejarSubmit} className="modal-form">
          {esAdjudicada ? (
            <>
              <label>
                Valor adjudicado (COP)
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={valorAdjudicado}
                  onChange={(e) => setValorAdjudicado(e.target.value)}
                  required
                />
              </label>

              <label>
                Fecha de cierre
                <input
                  type="date"
                  value={fechaCierre}
                  onChange={(e) => setFechaCierre(e.target.value)}
                  required
                />
              </label>
            </>
          ) : (
            <label>
              Motivo de pérdida
              <textarea
                rows="4"
                placeholder="Ej. Propuesta económica superada por otro oferente"
                value={motivoPerdida}
                onChange={(e) => setMotivoPerdida(e.target.value)}
                required
              />
            </label>
          )}s

          <div className="modal-actions">
            <button
              type="button"
              className="btn-cancelar"
              onClick={onCancelar}
              disabled={cargando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={esAdjudicada ? "btn-adjudicar" : "btn-perder"}
              disabled={cargando}
            >
              {cargando ? "Guardando..." : "Confirmar cierre"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ModalCierre;
