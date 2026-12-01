const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

// En local: ms-oportunidades/docs/swagger
// En Docker: /docs/swagger (montado como volumen en el compose)
const DIRECTORIO = path.resolve(__dirname, '../../../docs/swagger');
const ARCHIVOS = ['oportunidades.yaml', 'pipeline.yaml'];

function combinar(destino, origen) {
  for (const [clave, valor] of Object.entries(origen || {})) {
    destino[clave] = { ...(destino[clave] || {}), ...valor };
  }
}

// Une los YAML que existan; si falta alguno (p. ej. el de Isaac aún no está), lo omite.
function getSwaggerDocument() {
  const documento = {
    openapi: '3.0.3',
    info: {
      title: 'MS-Oportunidades — CRM B2G',
      version: '1.0.0',
      description:
        'API del microservicio MS-Oportunidades: gestión de oportunidades (HU-01) y pipeline Kanban (HU-02).',
    },
    servers: [
      { url: 'http://localhost:3000', description: 'Servidor local de desarrollo' },
    ],
    tags: [],
    paths: {},
    components: {},
  };

  let cargados = 0;

  for (const archivo of ARCHIVOS) {
    const ruta = path.join(DIRECTORIO, archivo);
    if (!fs.existsSync(ruta)) {
      console.warn(`Swagger: no se encontró ${archivo}, se omite`);
      continue;
    }

    const parcial = YAML.parse(fs.readFileSync(ruta, 'utf8')) || {};
    combinar(documento.paths, parcial.paths);
    for (const [seccion, contenido] of Object.entries(parcial.components || {})) {
      documento.components[seccion] = {
        ...(documento.components[seccion] || {}),
        ...contenido,
      };
    }
    for (const tag of parcial.tags || []) {
      if (!documento.tags.some((t) => t.name === tag.name)) documento.tags.push(tag);
    }
    cargados += 1;
  }

  if (cargados === 0) {
    throw new Error(`No se encontró ningún YAML en ${DIRECTORIO}`);
  }

  return documento;
}

module.exports = { getSwaggerDocument };