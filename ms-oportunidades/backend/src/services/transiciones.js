const ETAPAS_VALIDAS = [
  "deteccion",
  "oferta",
  "presentada",
  "evaluacion",
  "adjudicada",
  "perdida",
];

const ESTADOS_FINALES = ["adjudicada", "perdida"];

// Transiciones permitidas: deteccion -> oferta -> presentada -> evaluacion -> adjudicada | perdida
const TRANSICIONES_PERMITIDAS = {
  deteccion: ["oferta"],
  oferta: ["presentada"],
  presentada: ["evaluacion"],
  evaluacion: ["adjudicada", "perdida"],
  adjudicada: [],
  perdida: [],
};

function esTransicionValida(etapaActual, nuevaEtapa) {
  const permitidas = TRANSICIONES_PERMITIDAS[etapaActual];
  if (!permitidas) return false;
  return permitidas.includes(nuevaEtapa);
}

function esEstadoFinal(etapa) {
  return ESTADOS_FINALES.includes(etapa);
}

module.exports = {
  ETAPAS_VALIDAS,
  ESTADOS_FINALES,
  TRANSICIONES_PERMITIDAS,
  esTransicionValida,
  esEstadoFinal,
};
