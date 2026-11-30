-- Rediseño del flujo (parte 1): nuevos roles. Va en su propia migración porque un valor de enum
-- recién agregado no se puede usar dentro de la misma transacción.
alter type rol_app add value if not exists 'comercial';       -- solicitante externo (Colombia u otros países)
alter type rol_app add value if not exists 'posicionamiento'; -- solicitante externo de posicionamiento
alter type rol_app add value if not exists 'financiero';      -- interno: visto bueno de presupuesto y viáticos
