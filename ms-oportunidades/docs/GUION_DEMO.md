# Guion de la demo: MS-Oportunidades

Ruta: `ms-oportunidades/docs/GUION_DEMO.md` · Duración estimada: 8 a 10 minutos · Presenta: Jose Luis (con Isaac en HU-01 y Yojan en HU-02)

## 0. Antes de empezar (10 minutos antes)

1. `.env` listo (`JWT_SECRET`, `DB_PASSWORD`, `INSTITUCIONES_MOCK=true`).
2. Base limpia con datos: `docker compose down -v && docker compose up -d --build` y esperar a que `docker compose ps` muestre todo `healthy`.
3. Token de prueba: `node backend/scripts/generar-token.js comercial USR-001` (y otro con rol `consulta` para la parte de roles).
4. Frontend: dentro de `frontend/` correr `npm run dev`; pegar el token en el panel amarillo.
5. Pestañas abiertas: tablero (`http://localhost:5173`), Swagger (`http://localhost:3000/api-docs`), RabbitMQ (`http://localhost:15672`).
6. Opcional: `npm run e2e` en `backend/` para confirmar que todo pasa. Si dejó filas `E2E-001/002`, bórralas.

## 1. Contexto (1 min) – Jose Luis

- MS-Oportunidades es el núcleo comercial del CRM B2G: pipeline de licitaciones.
- Stack: Node.js + Express, PostgreSQL, RabbitMQ, JWT, React, Docker Compose.
- Alcance según FO-010: el control de concurrencia, el outbox y el historial de cambios quedaron fuera de esta versión por tiempo; el evento se publica directo a RabbitMQ.

## 2. Seguridad (1 min) – Jose Luis

- Swagger: llamar a `GET /oportunidades` sin token → **401**.
- Con token de rol `consulta`: `GET` funciona, `POST` devuelve **403**.

## 3. HU-01: gestionar oportunidades (2 min) – Isaac

- Crear una oportunidad con `inst-1` → nace en **deteccion**, `responsable_id` sale del JWT.
- Omitir un campo obligatorio → **400** indicando el campo.
- Usar `inst-99` → **422** (la institución no existe). Usar `inst-caida` → **503** (MS-Instituciones no disponible).
- Listar con filtros (`etapa`, `institucion_id`, fecha límite) y paginación; filtro sin resultados → lista vacía.
- Editar una oportunidad abierta (PUT) → ok.

## 4. HU-02: tablero Kanban (3 min) – Yojan

- Mostrar el tablero con los datos SECOP: una columna por etapa, tarjetas con nombre, institución, valor y fecha límite.
- Arrastrar `deteccion → evaluacion` (salto) → la tarjeta **vuelve** a su columna y aparece el motivo del backend.
- Mover paso a paso `deteccion → oferta → presentada → evaluacion`.
- Mover a **Adjudicada** → modal con valor y fecha de cierre → confirmar.
- Mover otra a **Perdida** → modal con motivo (sin motivo no deja).
- Intentar mover una tarjeta cerrada → rechazado (no se reabre); intentar editarla por PUT → **422**.

## 5. Evento y reportes (1 min) – Jose Luis

- En el panel de RabbitMQ (exchange `crm.oportunidades`) mostrar que al adjudicar se publicó `oportunidad.adjudicada` con `event_id`, oportunidad, institución, valor y fecha.
- Mostrar que `GET /oportunidades` y `GET /pipeline` son los endpoints que consume MS-Reportes (documentados en `/api-docs`).

## 6. Cierre (30 s)

- Pruebas: `npm test` (unitarias) y `npm run e2e` (extremo a extremo).
- Despliegue reproducible con Docker Compose.
- Limitaciones declaradas (FO-010): sin control de concurrencia, sin outbox, sin historial de cambios.

## Plan B

| Si falla… | Hacer |
| --- | --- |
| RabbitMQ | La adjudicación sigue guardándose (el publicador nunca lanza error); mostrar el log del `api` y reintentar. |
| Frontend | Demostrar el mismo flujo desde Swagger (`/api-docs`). |
| Token expirado | Generar uno nuevo y pegarlo en el panel. |
| Datos desordenados | `docker compose down -v && docker compose up -d --build`. |