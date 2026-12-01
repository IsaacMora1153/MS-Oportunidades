INSERT INTO oportunidades
    (nombre, descripcion, numero_proceso, institucion_id, valor_estimado,
     fecha_limite_oferta, responsable_id, etapa,
     valor_adjudicado, fecha_cierre, motivo_perdida)
SELECT v.nombre, v.descripcion, v.numero_proceso, v.institucion_id, v.valor_estimado,
       v.fecha_limite_oferta, v.responsable_id, v.etapa,
       v.valor_adjudicado, v.fecha_cierre, v.motivo_perdida
FROM (VALUES
    -- Detección
    ('Suministro de equipos de cómputo y periféricos',
     'Adquisición de portátiles, monitores y periféricos para sedes administrativas.',
     'LP-DEMO-001-2026', 'inst-1', 450000000::numeric, CURRENT_DATE + 20, 'USR-001', 'deteccion',
     NULL::numeric, NULL::date, NULL::text),
    ('Mantenimiento de infraestructura de red institucional',
     'Mantenimiento preventivo y correctivo de switches y puntos de acceso.',
     'SAMC-DEMO-002-2026', 'inst-2', 180000000, CURRENT_DATE + 12, 'USR-001', 'deteccion',
     NULL, NULL, NULL),

    -- Oferta
    ('Licencias de software ofimático y antivirus',
     'Suscripción anual de licencias para 800 equipos.',
     'LP-DEMO-003-2026', 'inst-3', 320000000, CURRENT_DATE + 9, 'USR-002', 'oferta',
     NULL, NULL, NULL),
    ('Dotación de mobiliario para aulas de formación',
     'Sillas, mesas y tableros para 25 aulas.',
     'SASI-DEMO-004-2026', 'inst-1', 260000000, CURRENT_DATE + 15, 'USR-001', 'oferta',
     NULL, NULL, NULL),

    -- Presentada
    ('Desarrollo de plataforma de atención al ciudadano',
     'Portal web y aplicación móvil para trámites en línea.',
     'CM-DEMO-005-2026', 'inst-2', 780000000, CURRENT_DATE + 5, 'USR-002', 'presentada',
     NULL, NULL, NULL),
    ('Servicio de impresión y gestión documental',
     'Outsourcing de impresión con control de consumo por dependencia.',
     'LP-DEMO-006-2026', 'inst-3', 210000000, CURRENT_DATE + 3, 'USR-001', 'presentada',
     NULL, NULL, NULL),

    -- Evaluación
    ('Suministro de insumos de papelería y oficina',
     'Acuerdo marco para papelería y útiles de oficina por 12 meses.',
     'SAMC-DEMO-007-2026', 'inst-1', 95000000, CURRENT_DATE + 1, 'USR-001', 'evaluacion',
     NULL, NULL, NULL),
    ('Consultoría de arquitectura de datos y analítica',
     'Diseño de bodega de datos y tableros de indicadores.',
     'CM-DEMO-008-2026', 'inst-2', 540000000, CURRENT_DATE + 2, 'USR-002', 'evaluacion',
     NULL, NULL, NULL),

    -- Adjudicadas (valor y fecha de cierre obligatorios)
    ('Actualización de servidores y almacenamiento',
     'Renovación de infraestructura de cómputo del centro de datos.',
     'LP-DEMO-009-2026', 'inst-3', 900000000, CURRENT_DATE - 30, 'USR-001', 'adjudicada',
     865000000, CURRENT_DATE - 6, NULL),
    ('Suministro de insumos médicos básicos',
     'Insumos de primeros auxilios para puestos de atención.',
     'SAMC-DEMO-010-2026', 'inst-1', 120000000, CURRENT_DATE - 25, 'USR-002', 'adjudicada',
     118500000, CURRENT_DATE - 10, NULL),

    -- Perdida (motivo obligatorio)
    ('Obra de adecuación de sedes administrativas',
     'Adecuación locativa y cableado estructurado.',
     'LP-DEMO-011-2026', 'inst-2', 1350000000, CURRENT_DATE - 28, 'USR-001', 'perdida',
     NULL, NULL, 'Propuesta económica superada por otro oferente')
) AS v(nombre, descripcion, numero_proceso, institucion_id, valor_estimado,
       fecha_limite_oferta, responsable_id, etapa,
       valor_adjudicado, fecha_cierre, motivo_perdida)
WHERE NOT EXISTS (
    SELECT 1 FROM oportunidades o WHERE o.numero_proceso = v.numero_proceso
);