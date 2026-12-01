import { useEffect, useState } from "react";
import { api } from "../../api/cliente";
import ModalCierre from "./ModalCierre";
import "./Kanban.css";

const ETAPAS = [
  { id: "deteccion", titulo: "Detección" },
  { id: "oferta", titulo: "En Oferta" },
  { id: "presentada", titulo: "Presentada" },
  { id: "evaluacion", titulo: "En Evaluación" },
  { id: "adjudicada", titulo: "Adjudicada" },
  { id: "perdida", titulo: "Perdida" },
];

const ETAPAS_CIERRE = ["adjudicada", "perdida"];

function crearPipelineVacio() {
  return {
    deteccion: [],
    oferta: [],
    presentada: [],
    evaluacion: [],
    adjudicada: [],
    perdida: [],
  };
}

function normalizarPipeline(datos) {
  const base = crearPipelineVacio();

  if (!datos || typeof datos !== "object") {
    return base;
  }

  for (const { id } of ETAPAS) {
    base[id] = Array.isArray(datos[id]) ? datos[id] : [];
  }

  return base;
}

function formatearMoneda(valor) {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return "$0";
  }

  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(numero);
}

function formatearFecha(fecha) {
  if (!fecha) return "Sin fecha";
  return String(fecha).slice(0, 10);
}

function moverTarjetaEnEstado(
  estadoActual,
  oportunidad,
  etapaOrigen,
  etapaDestino,
) {
  const origenFiltrado = (estadoActual[etapaOrigen] || []).filter(
    (item) => String(item.id) !== String(oportunidad.id),
  );

  const tarjetaActualizada = { ...oportunidad, etapa: etapaDestino };

  const destinoActualizado = [
    ...(estadoActual[etapaDestino] || []).filter(
      (item) => String(item.id) !== String(oportunidad.id),
    ),
    tarjetaActualizada,
  ];

  return {
    ...estadoActual,
    [etapaOrigen]: origenFiltrado,
    [etapaDestino]: destinoActualizado,
  };
}

function reemplazarTarjetaEnColumna(
  estadoActual,
  etapa,
  oportunidadActualizada,
) {
  return {
    ...estadoActual,
    [etapa]: (estadoActual[etapa] || []).map((item) =>
      String(item.id) === String(oportunidadActualizada.id)
        ? oportunidadActualizada
        : item,
    ),
  };
}

async function consultarPipelineApi() {
  return normalizarPipeline(await api.get("/pipeline"));
}

function Kanban() {
  const [pipeline, setPipeline] = useState(crearPipelineVacio);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [alerta, setAlerta] = useState(null);
  const [arrastrada, setArrastrada] = useState(null);
  const [etapaHover, setEtapaHover] = useState(null);
  const [cierrePendiente, setCierrePendiente] = useState(null);

  useEffect(() => {
    let activo = true;

    consultarPipelineApi()
      .then((datos) => {
        if (!activo) return;
        setPipeline(datos);
        setAlerta(null);
      })
      .catch((error) => {
        if (!activo) return;
        setAlerta({
          tipo: "error",
          texto:
            error?.message ||
            "No se pudo conectar con el servidor para cargar el pipeline.",
        });
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  async function cargarPipeline() {
    setCargando(true);

    try {
      const datos = await consultarPipelineApi();
      setPipeline(datos);
      setAlerta(null);
    } catch (error) {
      setAlerta({
        tipo: "error",
        texto:
          error?.message ||
          "No se pudo conectar con el servidor para cargar el pipeline.",
      });
    } finally {
      setCargando(false);
    }
  }

  async function ejecutarCambioEtapa(
    oportunidad,
    etapaOrigen,
    etapaDestino,
    datosCierre = {},
  ) {
    const estadoAnterior = pipeline;
    setAlerta(null);
    setGuardando(true);

    // Actualización optimista para feedback inmediato en el tablero
    setPipeline((prev) =>
      moverTarjetaEnEstado(prev, oportunidad, etapaOrigen, etapaDestino),
    );

    try {
      const data = await api.patch(
        `/oportunidades/${encodeURIComponent(oportunidad.id)}/etapa`,
        { etapa: etapaDestino, ...datosCierre },
      );

      if (data?.oportunidad) {
        setPipeline((prev) =>
          reemplazarTarjetaEnColumna(prev, etapaDestino, data.oportunidad),
        );
      }

      if (data?.advertencia) {
        setAlerta({ tipo: "advertencia", texto: data.advertencia });
      }

      return true;
    } catch (error) {
      // El backend rechazó el cambio o no hubo conexión: la tarjeta vuelve a su columna
      setPipeline(estadoAnterior);
      setAlerta({
        tipo: "error",
        texto:
          error?.message ||
          "No se pudo actualizar la etapa de la oportunidad.",
      });
      return false;
    } finally {
      setGuardando(false);
    }
  }

  function manejarDragStart(e, oportunidad, etapaOrigen) {
    if (guardando) {
      e.preventDefault();
      return;
    }

    setArrastrada({ oportunidad, etapaOrigen });
    e.dataTransfer.setData("text/plain", String(oportunidad.id));
    e.dataTransfer.effectAllowed = "move";
  }

  function manejarDragEnd() {
    setArrastrada(null);
    setEtapaHover(null);
  }

  function manejarDragOver(e, etapaDestino) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";

    if (etapaHover !== etapaDestino) {
      setEtapaHover(etapaDestino);
    }
  }

  function manejarDragLeave(e, etapaDestino) {
    if (
      !e.currentTarget.contains(e.relatedTarget) &&
      etapaHover === etapaDestino
    ) {
      setEtapaHover(null);
    }
  }

  async function manejarDrop(e, etapaDestino) {
    e.preventDefault();
    setEtapaHover(null);

    if (!arrastrada || guardando) return;

    const { oportunidad, etapaOrigen } = arrastrada;
    setArrastrada(null);

    if (etapaOrigen === etapaDestino) return;

    if (ETAPAS_CIERRE.includes(etapaDestino)) {
      setCierrePendiente({ oportunidad, etapaOrigen, etapaDestino });
      return;
    }

    await ejecutarCambioEtapa(oportunidad, etapaOrigen, etapaDestino);
  }

  async function manejarConfirmarCierre(datosCierre) {
    if (!cierrePendiente) return;

    const { oportunidad, etapaOrigen, etapaDestino } = cierrePendiente;

    await ejecutarCambioEtapa(
      oportunidad,
      etapaOrigen,
      etapaDestino,
      datosCierre,
    );

    setCierrePendiente(null);
  }

  function manejarCancelarCierre() {
    if (guardando) return;
    setCierrePendiente(null);
  }

  return (
    <div className="kanban-container">
      <header className="kanban-header">
        <div>
          <h1>CRM B2G — Pipeline de Oportunidades</h1>
          <p>
            Arrastra una tarjeta entre etapas para actualizar su estado en el
            pipeline.
          </p>
        </div>

        <button
          type="button"
          className="kanban-refresh-btn"
          onClick={cargarPipeline}
          disabled={cargando || guardando}
        >
          {cargando ? "Cargando..." : "Actualizar"}
        </button>
      </header>

      {alerta && (
        <div
          className={`kanban-alerta kanban-alerta-${alerta.tipo}`}
          style={
            alerta.tipo === "advertencia"
              ? {
                  backgroundColor: "#fffbeb",
                  color: "#92400e",
                  border: "1px solid #fcd34d",
                }
              : undefined
          }
          role="alert"
        >
          <span>{alerta.texto}</span>
          <button
            type="button"
            className="kanban-alerta-cerrar"
            onClick={() => setAlerta(null)}
            aria-label="Cerrar alerta"
          >
            ×
          </button>
        </div>
      )}

      {cargando ? (
        <div className="kanban-estado-carga">Cargando pipeline...</div>
      ) : (
        <main className="kanban-board">
          {ETAPAS.map((etapa) => {
            const tarjetas = pipeline[etapa.id] || [];
            const esDestinoActivo =
              etapaHover === etapa.id && arrastrada?.etapaOrigen !== etapa.id;

            return (
              <section
                key={etapa.id}
                className={`kanban-column col-${etapa.id}${
                  esDestinoActivo ? " drag-over" : ""
                }`}
                onDragOver={(e) => manejarDragOver(e, etapa.id)}
                onDragLeave={(e) => manejarDragLeave(e, etapa.id)}
                onDrop={(e) => manejarDrop(e, etapa.id)}
              >
                <div className="kanban-column-header">
                  <h2>{etapa.titulo}</h2>
                  <span className="badge-count">{tarjetas.length}</span>
                </div>

                <div className="kanban-cards">
                  {tarjetas.length === 0 ? (
                    <p className="kanban-empty">Sin oportunidades</p>
                  ) : (
                    tarjetas.map((op) => {
                      const estaArrastrando =
                        arrastrada &&
                        String(arrastrada.oportunidad.id) === String(op.id);

                      const valorMostrar =
                        op.etapa === "adjudicada" && op.valor_adjudicado != null
                          ? op.valor_adjudicado
                          : op.valor_estimado;

                      const institucionMostrar =
                        op.institucion_id || "Sin institución";

                      const fechaLimiteMostrar = op.fecha_limite_oferta;

                      return (
                        <article
                          key={op.id}
                          className={`kanban-card${
                            estaArrastrando ? " dragging" : ""
                          }`}
                          draggable={!guardando}
                          onDragStart={(e) =>
                            manejarDragStart(e, op, etapa.id)
                          }
                          onDragEnd={manejarDragEnd}
                        >
                          <h3 className="card-title">{op.nombre}</h3>
                          <p className="card-institucion">
                            {institucionMostrar}
                          </p>

                          <div className="card-meta">
                            <span className="card-valor">
                              {formatearMoneda(valorMostrar)}
                            </span>
                            <span className="card-fecha">
                              Vence: {formatearFecha(fechaLimiteMostrar)}
                            </span>
                          </div>

                          {op.etapa === "adjudicada" && op.fecha_cierre && (
                            <p className="card-cierre-info card-cierre-ok">
                              Cierre: {formatearFecha(op.fecha_cierre)}
                            </p>
                          )}

                          {op.etapa === "perdida" && op.motivo_perdida && (
                            <p className="card-cierre-info card-cierre-perdida">
                              Motivo: {op.motivo_perdida}
                            </p>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </main>
      )}

      {cierrePendiente && (
        <ModalCierre
          key={`${cierrePendiente.oportunidad.id}-${cierrePendiente.etapaDestino}`}
          oportunidad={cierrePendiente.oportunidad}
          etapaDestino={cierrePendiente.etapaDestino}
          onConfirmar={manejarConfirmarCierre}
          onCancelar={manejarCancelarCierre}
          cargando={guardando}
        />
      )}
    </div>
  );
}

export default Kanban;