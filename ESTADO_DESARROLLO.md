# MS-Oportunidades: estado del desarrollo

> **Ubicación sugerida en el repositorio:** `docs/ESTADO_DESARROLLO.md` (carpeta `docs/` es de Jose Luis).
> **Última actualización:** 2026-12-01
> **Base de decisiones:** FO-010 (queda fuera de esta versión: control de concurrencia, outbox e historial de cambios; el evento `oportunidad.adjudicada` se publica directo a RabbitMQ).
> **Lista de tareas de referencia:** `MS-Oportunidades lista de tareas para continuar el desarrollo.docx`

**Cómo leer este documento:** el estado se dedujo del código presente en el repositorio y de lo que Jose Luis reporta (trabajo propio hasta J-06). "Hecho" significa que el código existe; **no** significa que la rama esté fusionada ni que las pruebas pasen. Quien cierre una tarea debe actualizar este archivo en su pull request.

Leyenda: ✅ hecho · 🟡 parcial · ⏳ pendiente

---

## 1. Resumen

| Integrante | Hecho | Parcial | Pendiente |
| --- | --- | --- | --- |
| Jose Luis | Paso 0 completo (J-00a a J-00f), J-01 a J-06 | — | J-07, J-08, J-09 |
| Isaac | I-01 a I-06 | I-07 | I-08, I-09, I-10 |
| Yojan | Y-01 a Y-09 | — | (solo ajustes de la sección 5) |

**Bloqueadores actuales**
1. **I-08** (`docs/swagger/oportunidades.yaml`) no existe: `/api-docs` solo muestra el pipeline. Además el contrato debía congelarse al terminar el Sprint 2.
2. **J-07** (autenticación en el frontend): el tablero lee el JWT de `localStorage["token"]` y hoy no hay nada que lo guarde. Para probar a mano, ver sección 7.
3. **I-09**: `frontend/src/pages/Oportunidades/Oportunidades.jsx` es solo un placeholder.

---

## 2. Estado por tarea

### Paso 0: base de integración (Jose Luis)

| ID | Tarea | Estado | Archivo(s) / notas |
| --- | --- | --- | --- |
| J-00a | Dependencias y scripts | ✅ | `backend/package.json`: jsonwebtoken, amqplib, swagger-ui-express, yaml, jest, supertest; scripts `start`, `dev`, `test`; `main: src/index.js` |
| J-00b | `index.js` | ✅ | `backend/src/index.js`: cors, `/oportunidades`, `/` (pipeline), `/api-docs`, 404 y manejador global de errores |
| J-00c | Scripts SQL al iniciar la BD | ✅ | `docker-compose.yml`: `./database` montado en `/docker-entrypoint-initdb.d` |
| J-00d | Estructura del frontend | ✅ | `frontend/src/App.jsx` (pestañas Listado/Tablero), `pages/Kanban/`, `pages/Oportunidades/` |
| J-00e | Limpieza del frontend | ✅ | `frontend/src/index.css`, `frontend/index.html` (title y `lang="es"`), `frontend/.env.example`. Verificar que ya no queden `react.svg`, `vite.svg`, `icons.svg`, `frontend/README.md`, `frontend/.gitkeep` |
| J-00f | `.env.example` y README | 🟡 | Variables de RabbitMQ listas. El README sigue desactualizado (ver sección 5, punto 6) |

### Jose Luis: infraestructura, seguridad y evento

| ID | Tarea | Estado | Archivo(s) / notas |
| --- | --- | --- | --- |
| J-01 | Middleware JWT | ✅ | `backend/src/middlewares/auth.js`: 401 si falta o es inválido; deja `req.user = { id, rol }` |
| J-02 | Middleware de roles | ✅ | `backend/src/middlewares/roles.js`: `permitirRoles(...roles)`, responde 403 |
| J-03 | RabbitMQ | ✅ | `backend/src/config/rabbitmq.js`: 3 reintentos, canal con confirmaciones, exchange `topic` durable |
| J-04 | Publicador del evento | ✅ | `backend/src/events/publicador.js`: `publicarAdjudicada(...)`; nunca lanza error, devuelve `true`/`false` |
| J-05 | Dockerfile y servicio `api` | ✅ | `backend/Dockerfile`, `backend/.dockerignore`, servicio `api` en `docker-compose.yml` (depende de `db` y `rabbitmq` saludables) |
| J-06 | Integración Swagger | ✅ | `backend/src/config/swagger.js`: une `oportunidades.yaml` y `pipeline.yaml`; omite con aviso el que falte |
| J-07 | Frontend: auth y cliente HTTP | ✅ | Crear `frontend/src/auth/*` y `frontend/src/api/cliente.js`. Ya existe `backend/scripts/generar-token.js` para tokens de prueba |
| J-08 | Pruebas | ✅  | Crear `backend/tests/auth.test.js` (401/403) y `backend/tests/publicador.test.js` (RabbitMQ simulado) |
| J-09 | Sprint 4 | ✅ | `database/99_seed_secop.sql`, pruebas extremo a extremo, `docs/`, guion de la demo |

### Isaac: HU-01, gestión de oportunidades

| ID | Tarea | Estado | Archivo(s) / notas |
| --- | --- | --- | --- |
| I-01 | Ajustar la tabla | ✅ | `database/01_oportunidades.sql`: sin columna `version`, idempotente (`IF NOT EXISTS`) |
| I-02 | Repositorio | ✅ | `backend/src/repositories/oportunidades.repository.js`: crear, obtener, listar paginado, actualizar (consultas parametrizadas) |
| I-03 | Servicio | ✅ | `backend/src/services/oportunidades.service.js`: obligatorios, nace en `deteccion`, `responsable_id` desde `req.user.id`, rechaza editar cerradas (422) |
| I-04 | Cliente MS-Instituciones | ✅ | `backend/src/services/instituciones.client.js`: existe / no existe / 503; modo simulado con `INSTITUCIONES_MOCK=true` (ids `inst-1`, `inst-2`, `inst-3`; `inst-caida` simula caída) |
| I-05 | Controlador y rutas | ✅ | `backend/src/controllers/oportunidades.controller.js`, `backend/src/routes/oportunidades.routes.js` |
| I-06 | Filtros y paginación | ✅ | Etapa, institución, responsable, rango de fecha límite; `page` y `limit` (máx. 100) |
| I-07 | Consulta para MS-Reportes | 🟡 | Las respuestas JSON y los códigos de error ya existen. **Falta acordar con el grupo MS-Reportes los campos que consumen** antes de congelar |
| I-08 | Swagger de oportunidades | ⏳ | Crear `docs/swagger/oportunidades.yaml` (POST/GET/GET:id/PUT). Prioridad alta |
| I-09 | Frontend | ⏳ | `frontend/src/pages/Oportunidades/*`: listado con filtros y paginación, formulario de registro/edición, mostrar error de institución inexistente |
| I-10 | Pruebas | ⏳ | Crear `backend/tests/oportunidades.test.js` |

### Yojan: HU-02, pipeline

| ID | Tarea | Estado | Archivo(s) / notas |
| --- | --- | --- | --- |
| Y-01 | Transiciones | ✅ | `backend/src/services/transiciones.js` |
| Y-02 | Repositorio | ✅ | `backend/src/repositories/pipeline.repository.js` |
| Y-03 | Servicio | ✅ | `backend/src/services/pipeline.service.js`: errores 404/422, cierre con valor+fecha o motivo, sin reapertura |
| Y-04 | Controlador y rutas | ✅ | `backend/src/controllers/pipeline.controller.js`, `backend/src/routes/pipeline.routes.js` |
| Y-05 | Evento de adjudicación | ✅ | En `pipeline.service.js`: guarda y luego llama a `publicarAdjudicada` (ya usa el publicador real; admite stub por `opciones.publicarAdjudicada`) |
| Y-06 | Swagger del pipeline | ✅ | `docs/swagger/pipeline.yaml` |
| Y-07 | Frontend: tablero | ✅ | `frontend/src/pages/Kanban/Kanban.jsx` y `Kanban.css`: llamadas reales, arrastrar y soltar HTML5, la tarjeta vuelve a su columna si el backend rechaza |
| Y-08 | Frontend: cierre | ✅ | `frontend/src/pages/Kanban/ModalCierre.jsx` |
| Y-09 | Pruebas | ✅ | `backend/tests/pipeline.test.js` (confirmar con `npm test` que pasan) |

---

## 3. Contrato actual del evento `oportunidad.adjudicada`

Publicado por `backend/src/events/publicador.js`. **Sigue pendiente acordarlo formalmente con MS-Contratos y MS-Notificaciones-Alertas antes del Sprint 3.**

- **Exchange:** `crm.oportunidades` (tipo `topic`, durable). Variable: `RABBITMQ_EXCHANGE`.
- **Routing key:** `oportunidad.adjudicada`. Variable: `RABBITMQ_ROUTING_KEY`.
- **Mensaje persistente**, `contentType: application/json`, `messageId = event_id`.

```json
{
  "event_id": "uuid",
  "event_type": "oportunidad.adjudicada",
  "emitido_en": "2026-12-01T15:00:00.000Z",
  "data": {
    "oportunidad_id": "uuid",
    "institucion_id": "string",
    "valor_adjudicado": 450000000,
    "fecha_cierre": "2026-11-30"
  }
}
```

El publicador no declara colas: cada consumidor debe crear y enlazar la suya al exchange.

---

## 4. Endpoints existentes

Todos exigen `Authorization: Bearer <JWT>` (401 si falta o es inválido). Roles que pueden escribir: `comercial`, `ejecutivo`, `gerente`, `admin`; los demás reciben 403 en POST, PUT y PATCH.

| Método y ruta | Dueño | Descripción | Errores relevantes |
| --- | --- | --- | --- |
| `GET /health` | Jose Luis | Estado del servicio | — |
| `POST /oportunidades` | Isaac | Crea en etapa `deteccion` | 400 campo faltante/inválido, 422 institución inexistente, 503 MS-Instituciones caído |
| `GET /oportunidades` | Isaac | Lista paginada con filtros: `etapa`, `institucion_id`, `responsable_id`, `fecha_limite_desde`, `fecha_limite_hasta`, `page`, `limit` | 400 filtro inválido |
| `GET /oportunidades/:id` | Isaac | Detalle | 404 |
| `PUT /oportunidades/:id` | Isaac | Edita datos (ignora `etapa`) | 400, 404, 422 oportunidad cerrada o institución inexistente |
| `GET /pipeline` | Yojan | Oportunidades agrupadas en las seis etapas | — |
| `PATCH /oportunidades/:id/etapa` | Yojan | Cambia la etapa (adjudicada exige `valor_adjudicado` y `fecha_cierre`; perdida exige `motivo_perdida`) | 404, 422 |
| `GET /api-docs` | Jose Luis | Swagger UI | — |

---

## 5. Observaciones y correcciones pendientes

| # | Observación | Responsable | Archivo(s) |
| --- | --- | --- | --- |
| 1 | **Seguridad:** las rutas cargan `auth` y `roles` dentro de un `try/catch` con un fallback que deja pasar todas las peticiones. Ahora que los middlewares existen, el fallback ya no hace falta y, si el `require` fallara, dejaría los endpoints **sin autenticación** sin avisar. Reemplazar por `require` directo: `const { verificarToken } = require("../middlewares/auth")` y `const { permitirRoles } = require("../middlewares/roles")` | Isaac y Yojan (cada uno en su archivo) | `backend/src/routes/oportunidades.routes.js`, `backend/src/routes/pipeline.routes.js` |
| 2 | Mismo patrón con el publicador: `pipeline.service.js` lo carga con `try/catch` y, si falla, adjudica sin publicar y sin avisar. Cargarlo con `require` directo y dejar el stub solo por `opciones` | Yojan | `backend/src/services/pipeline.service.js` |
| 3 | `pipeline.service.js` ignora el `true`/`false` que devuelve `publicarAdjudicada`. Si es `false` el evento se perdió (el error solo queda en el log). Decidir con Jose Luis si se registra un aviso más visible o se deja documentado como limitación aceptada por el FO-010 | Yojan y Jose Luis | `backend/src/services/pipeline.service.js` |
| 4 | **Formato de fechas inconsistente:** `oportunidades.repository.js` devuelve `fecha_limite_oferta` y `fecha_cierre` como texto `YYYY-MM-DD` (`::text`), pero `pipeline.repository.js` los devuelve como `Date` de JavaScript (se serializan como ISO con hora y pueden desplazarse un día según la zona horaria). Aplicar `::text` también en el pipeline para que ambos endpoints usen el mismo formato (punto de contacto Isaac ↔ Yojan) | Yojan | `backend/src/repositories/pipeline.repository.js` |
| 5 | `valor_estimado` y `valor_adjudicado` llegan como texto (tipo `NUMERIC` de `pg`) en ambos endpoints. El Kanban ya usa `Number(...)`; acordar con MS-Reportes si prefieren número o texto antes de congelar el contrato | Isaac y Yojan | `backend/src/repositories/*.js`, YAML de Swagger |
| 6 | README desactualizado: dice que `docker-compose.yml` tiene solo `db` y RabbitMQ ("api se agrega después") y describe `events/` como "publicación (outbox)", pero el outbox quedó fuera del alcance (FO-010). Agregar también cómo levantar el backend y el frontend, y la nota del token de prueba | Jose Luis | `README.md` |
| 7 | `docker-compose.yml` levanta su propio RabbitMQ; el FO-010 plantea uno compartido a nivel de proyecto. Es válido para desarrollo local, pero hay que documentar cuál se usa en la demo | Jose Luis | `docker-compose.yml`, `README.md` |
| 8 | Archivos sobrantes: `archivo_de_prueba.txt` y `package-lock.json` vacío en la raíz, y los `.gitkeep` de `backend/src/controllers`, `repositories`, `services` y `backend/tests`, que ya tienen contenido | Jose Luis | raíz del repositorio y carpetas indicadas |
| 9 | El Kanban muestra `op.institucion || op.institucion_id`: hoy solo llega el id, no el nombre. Si se quiere mostrar el nombre, hay que resolverlo con MS-Instituciones (fuera del alcance mínimo del FO-010) | Yojan | `frontend/src/pages/Kanban/Kanban.jsx` |

---

## 6. Qué falta, por persona y en orden de prioridad

**Jose Luis**
1. Corregir el README y limpiar archivos sobrantes (observaciones 6 y 8).
2. **J-07**: `frontend/src/auth/*` y `frontend/src/api/cliente.js` (cliente que adjunta el JWT y maneja errores; token de prueba en desarrollo). Cuando exista, `Kanban.jsx` y la futura pantalla de Isaac deberían usarlo en lugar de su propio `fetch`.
3. Acordar el contrato del evento con MS-Contratos y MS-Notificaciones-Alertas (sección 3).
4. **J-08**: `backend/tests/auth.test.js` y `backend/tests/publicador.test.js`.
5. **J-09**: datos del SECOP, pruebas extremo a extremo, `docs/` y guion de la demo.

**Isaac**
1. **I-08**: `docs/swagger/oportunidades.yaml` y congelarlo.
2. Cerrar **I-07**: acordar los campos con MS-Reportes.
3. **I-10**: `backend/tests/oportunidades.test.js` (creación válida e inválida, filtros, edición de cerrada, errores de MS-Instituciones).
4. **I-09**: `frontend/src/pages/Oportunidades/*`.
5. Observaciones 1 y 5.

**Yojan**
1. Observaciones 1 a 4 (archivos propios).
2. Confirmar que `npm test` pasa en `backend/tests/pipeline.test.js`.
3. Apoyar la integración del tablero con J-07 cuando esté listo.

---

## 7. Puntos de contacto

| Acuerdo | Entre quiénes | Estado |
| --- | --- | --- |
| `req.user = { id, rol }` | Jose Luis → Isaac y Yojan | ✅ Implementado en `middlewares/auth.js` |
| `publicarAdjudicada(...)` | Jose Luis ↔ Yojan | ✅ Implementado y usado |
| Nombre y estructura del evento | Jose Luis ↔ grupos consumidores | ⏳ Propuesto en la sección 3, falta confirmar |
| Campos de `GET /oportunidades` y `GET /pipeline` | Isaac ↔ Yojan | 🟡 Mismos nombres de campo; falta unificar el formato de fechas (observación 4) |
| Edición y etapa en endpoints separados | Isaac ↔ Yojan | ✅ `PUT /oportunidades/:id` y `PATCH /oportunidades/:id/etapa` |
| Campos para MS-Reportes | Isaac ↔ grupo MS-Reportes | ⏳ Pendiente |

---

## 8. Cómo probar en local

1. Copiar `.env.example` a `.env` y completar `JWT_SECRET` y `DB_PASSWORD`.
2. Levantar todo: `docker compose up -d --build` (servicios `db`, `rabbitmq` y `api`). Documentación en `http://localhost:3000/api-docs`; panel de RabbitMQ en `http://localhost:15672`.
3. Generar un token de prueba (desde la raíz del repositorio): `node backend/scripts/generar-token.js comercial USR-001` (parámetros: rol e id; vence en 8 horas).
4. Para el frontend, guardar el token en el navegador: `localStorage.setItem("token", "<token>")` desde la consola, y correr `npm run dev` dentro de `frontend/`.
5. Con `INSTITUCIONES_MOCK=true` solo se aceptan `inst-1`, `inst-2` e `inst-3` como `institucion_id`.
6. Pruebas del backend: `npm test` dentro de `backend/`.

---

## 9. Definición de terminado (recordatorio)

- Cumple los criterios de aceptación de HU-01 o HU-02 del FO-010.
- Tiene pruebas y pasan con `npm test`.
- Está documentada en Swagger si la usa otro grupo.
- El pull request fue revisado por un compañero y fusionado a `main`.
- **Se actualizó este archivo** (`docs/ESTADO_DESARROLLO.md`) con el nuevo estado.
