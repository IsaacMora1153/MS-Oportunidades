
require('dotenv').config({
  path: require('path').resolve(__dirname, '../../.env'),
});

const express = require('express');
const cors = require('cors');
const pool = require('./config/db');
const oportunidadesRoutes = require('./routes/oportunidades.routes');
const pipelineRoutes = require('./routes/pipeline.routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'UP', service: 'ms-oportunidades' });
});

// Rutas de negocio
app.use('/oportunidades', oportunidadesRoutes);
app.use('/', pipelineRoutes);

// Swagger (se completa en J-06)
try {
  const swaggerUi = require('swagger-ui-express');
  const { getSwaggerDocument } = require('./config/swagger');
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(getSwaggerDocument()));
} catch (err) {
  console.warn('Swagger aún no disponible:', err.message);
}

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// Manejador global de errores
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Error interno del servidor' : err.message,
  });
});

app.listen(PORT, async () => {
  console.log(`MS-Oportunidades escuchando en el puerto ${PORT}`);
  try {
    await pool.query('SELECT 1');
    console.log('Conexión a PostgreSQL correcta');
  } catch (err) {
    console.error('No se pudo conectar a PostgreSQL:', err.message);
  }
});