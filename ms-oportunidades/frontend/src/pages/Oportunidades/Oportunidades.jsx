import { useEffect, useState } from "react";
import { api } from "../../api/cliente";
import { useAuth } from "../../auth/useAuth";
import FormularioOportunidad from "./FormularioOportunidad";
import "./Oportunidades.css";

const ETAPAS = [
  "deteccion",
  "oferta",
  "presentada",
  "evaluacion",
  "adjudicada",
  "perdida",
];
const ETAPAS_CERRADAS = ["adjudicada", "perdida"];
const FILTROS_VACIOS = {
  etapa: "",
  institucion_id: "",
  responsable_id: "",
  fecha_limite_desde: "",
  fecha_limite_hasta: "",
};

function formatearMoneda(valor) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return "$0";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(numero);
}

function Oportunidades() {
  const { autenticado, puedeEscribir } = useAuth();
  const [resultado, setResultado] = useState({
    data: [],
    total: 0,
    page: 1,
    limit: 10,
  });
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [filtrosAplicados, setFiltrosAplicados] = useState(FILTROS_VACIOS);
  const [page, setPage] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [formulario, setFormulario] = useState(null);

  useEffect(() => {
    let activo = true;
    api
      .get("/oportunidades", { params: { ...filtrosAplicados, page, limit: 10 } })
      .then((datos) => {
        if (!activo) return;
        setResultado(datos);
        setError("");
      })
      .catch((e) => {
        if (activo) setError(e.message || "No se pudo cargar el listado.");
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [filtrosAplicados, page, recarga]);

  function cambiarFiltro(e) {
    setFiltros({ ...filtros, [e.target.name]: e.target.value });
  }

  function aplicarFiltros(e) {
    e.preventDefault();
    setCargando(true);
    setPage(1);
    setFiltrosAplicados(filtros);
  }

  function limpiarFiltros() {
    setCargando(true);
    setFiltros(FILTROS_VACIOS);
    setFiltrosAplicados(FILTROS_VACIOS);
    setPage(1);
  }

  function cambiarPagina(nueva) {
    setCargando(true);
    setPage(nueva);
  }

  function alGuardar() {
    setFormulario(null);
    setCargando(true);
    setRecarga((n) => n + 1);
  }

  const totalPaginas = Math.max(1, Math.ceil(resultado.total / resultado.limit));

  return (
    <div className="op-contenedor">
      <header className="op-encabezado">
        <h1>Oportunidades</h1>
        {puedeEscribir && (
          <button
            type="button"
            className="op-btn op-btn-primario"
            onClick={() => setFormulario({ modo: "crear" })}
          >
            + Nueva oportunidad
          </button>
        )}
      </header>

      {!autenticado && (
        <p className="op-aviso">
          No hay sesión activa. Pega un token de prueba en la franja amarilla de
          arriba.
        </p>
      )}

      <form className="op-filtros" onSubmit={aplicarFiltros}>
        <select name="etapa" value={filtros.etapa} onChange={cambiarFiltro}>
          <option value="">Todas las etapas</option>
          {ETAPAS.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <input
          name="institucion_id"
          placeholder="Institución (ej. inst-1)"
          value={filtros.institucion_id}
          onChange={cambiarFiltro}
        />
        <input
          name="responsable_id"
          placeholder="Responsable"
          value={filtros.responsable_id}
          onChange={cambiarFiltro}
        />
        <label>
          Fecha límite desde
          <input
            type="date"
            name="fecha_limite_desde"
            value={filtros.fecha_limite_desde}
            onChange={cambiarFiltro}
          />
        </label>
        <label>
          hasta
          <input
            type="date"
            name="fecha_limite_hasta"
            value={filtros.fecha_limite_hasta}
            onChange={cambiarFiltro}
          />
        </label>
        <button type="submit" className="op-btn op-btn-primario">
          Filtrar
        </button>
        <button type="button" className="op-btn" onClick={limpiarFiltros}>
          Limpiar
        </button>
      </form>

      {error && <p className="op-error">{error}</p>}

      {cargando ? (
        <p className="op-aviso">Cargando...</p>
      ) : (
        <div className="op-tabla-scroll">
          <table className="op-tabla">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Institución</th>
                <th>Valor estimado</th>
                <th>Fecha límite</th>
                <th>Responsable</th>
                <th>Etapa</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {resultado.data.length === 0 ? (
                <tr>
                  <td colSpan="7" className="op-vacio">
                    No hay oportunidades con esos filtros.
                  </td>
                </tr>
              ) : (
                resultado.data.map((op) => (
                  <tr key={op.id}>
                    <td>{op.nombre}</td>
                    <td>{op.institucion_id}</td>
                    <td>{formatearMoneda(op.valor_estimado)}</td>
                    <td>{op.fecha_limite_oferta}</td>
                    <td>{op.responsable_id}</td>
                    <td>
                      <span className={`op-etapa op-etapa-${op.etapa}`}>
                        {op.etapa}
                      </span>
                    </td>
                    <td>
                      {puedeEscribir && !ETAPAS_CERRADAS.includes(op.etapa) && (
                        <button
                          type="button"
                          className="op-btn"
                          onClick={() =>
                            setFormulario({ modo: "editar", oportunidad: op })
                          }
                        >
                          Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <footer className="op-paginacion">
        <button
          type="button"
          className="op-btn"
          disabled={page <= 1 || cargando}
          onClick={() => cambiarPagina(page - 1)}
        >
          ← Anterior
        </button>
        <span>
          Página {page} de {totalPaginas} ({resultado.total} en total)
        </span>
        <button
          type="button"
          className="op-btn"
          disabled={page >= totalPaginas || cargando}
          onClick={() => cambiarPagina(page + 1)}
        >
          Siguiente →
        </button>
      </footer>

      {formulario && (
        <FormularioOportunidad
          key={formulario.oportunidad?.id || "nueva"}
          modo={formulario.modo}
          oportunidad={formulario.oportunidad}
          onGuardado={alGuardar}
          onCancelar={() => setFormulario(null)}
        />
      )}
    </div>
  );
}

export default Oportunidades;