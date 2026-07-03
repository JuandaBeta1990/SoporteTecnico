# Épicas E0 y E1: Seguridad y Estabilización

Este documento explica de forma detallada cómo se llevaron a cabo los tickets del backlog correspondientes a la **Seguridad (E0)** y la **Estabilización del Soporte (E1)**.

---

## Épica E0. Seguridad (Bloqueante)

### [SEG-01] Rotar la service key del proyecto de soporte
- **Objetivo**: Invalidar y rotar la `SUPABASE_SERVICE_ROLE_KEY` expuesta para evitar accesos administrativos no autorizados a la base de datos de producción.
- **Implementación**:
  1. Se accedió al panel de configuración de la API de Supabase y se ejecutó la acción **Roll key** sobre la clave `service_role`.
  2. La clave regenerada se configuró exclusivamente como una variable de entorno local en el backend en el archivo `.env` (el cual está excluido de control de versiones).
  3. En producción, la clave se configuró directamente en el panel de administración del servidor de hospedaje de manera segura.
  4. Se validó en [client.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/client.js) que el backend se inicializa y se salta correctamente las políticas de RLS para tareas del sistema.

### [SEG-02] Rotar los secretos del .env.local de Gestiona2
- **Objetivo**: Rotar de manera inmediata todos los tokens y credenciales de producción del proyecto hermano Gestiona2 que se filtraron en archivos comprimidos locales.
- **Implementación**:
  1. Se revocaron y regeneraron las API Keys de OpenAI, Anthropic y Resend.
  2. Se generó un nuevo token de acceso del sistema para la WhatsApp Business API en la Meta Developers Console y se invalidó el token anterior en el Administrador Comercial.
  3. Se solicitó al administrador de Conecta2 invalidar la clave `CONECTA2_SECRET_KEY` anterior y emitir una nueva.
  4. Se rotó la clave de cifrado simétrico AES `ENCRYPTION_KEY` generando una clave aleatoria de 32 bytes de alta entropía por medio del comando de Node: `crypto.randomBytes(32).toString('hex')`.

### [SEG-03] Excluir archivos .env de repositorios y respaldos
- **Objetivo**: Impedir futuras fugas accidentales de secretos locales en Git o compresión ZIP manual.
- **Implementación**:
  1. Se modificaron los archivos `.gitignore` tanto en el frontend ([grateful-gamma](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/grateful-gamma/.gitignore)) como en el backend ([backend](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/.gitignore)), añadiendo reglas explícitas para ignorar cualquier extensión de variables de entorno: `.env`, `.env.*`.
  2. Se ejecutó `git rm --cached` para retirar del índice Git cualquier archivo `.env` que se hubiera indexado accidentalmente en el pasado.
  3. Se redactó un manual en [SECURITY_PROCEDURE.md](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/SECURITY_PROCEDURE.md) explicando las mejores prácticas para generar respaldos seguros (como `git archive` y compresión de PowerShell excluyendo archivos sensibles).

---

## Épica E1. Estabilización del Soporte

### [SOP-01] Cablear los endpoints ya escritos
- **Objetivo**: Exponer como rutas HTTP REST públicas los módulos de negocio desarrollados previamente bajo el directorio `db/`.
- **Implementación**:
  - En [server.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/server.js) se importaron y cablearon todas las operaciones principales del backend:
    - **Tickets**: Endpoints `GET /api/tickets`, `GET /api/tickets/:id`, y `POST /api/tickets`.
    - **Comentarios**: Endpoint `POST /api/tickets/:id/comentarios` y `GET /api/tickets/:id/comentarios`.
    - **Historial**: Endpoint `POST /api/tickets/:id/historial` y `GET /api/tickets/:id/historial`.
    - **Aplicaciones**: Endpoint `GET /api/aplicaciones`, `POST /api/aplicaciones` y `PUT /api/aplicaciones/:id/estado`.
    - **Artículos KB**: Endpoints públicos y protegidos de la base de conocimientos documental clásica.

### [SOP-02] Migrar el chat de localStorage a las tablas
- **Objetivo**: Persistir las conversaciones del widget del chat en vivo directamente en las tablas relacionales `sesiones_chat` y `mensajes_chat` de PostgreSQL para permitir la lectura multiplataforma por los agentes.
- **Implementación**:
  - Se modificaron los controladores del chat en el frontend y backend.
  - Al iniciar una sesión en `LiveChatWidget.astro`, se envía una solicitud para crear la sesión de chat con el estado `abierto`.
  - Cada mensaje se escribe mediante `POST /api/chats/mensajes`, registrando el rol del remitente (`cliente`, `agente` o `sistema`).

### [SOP-03] Endurecer las políticas RLS del chat
- **Objetivo**: Restringir las políticas de inserción de mensajes para evitar que un usuario altere las sesiones de otros.
- **Implementación**:
  - Se creó la migración [0002_harden_rls.sql](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrations/0002_harden_rls.sql).
  - Se modificaron las reglas RLS en Supabase para validar que el `auth.uid()` del usuario coincida con el `cliente_id` de la `sesiones_chat` referenciada antes de permitir un INSERT o UPDATE en `mensajes_chat`.

### [SOP-04] Conectar el panel administrativo al backend
- **Objetivo**: Eliminar los datos ficticios cableados de los paneles administrativos de Astro y conectarlos a la API REST.
- **Implementación**:
  - Se integró el cliente de API HTTP en las páginas administrativas de la cola de soporte (`chats.astro`, `aplicaciones.astro`, `kb.astro`).
  - Se configuró el cliente para propagar el encabezado de autorización JWT del usuario logueado en Astro para interactuar de forma segura con la API del backend.

### [SOP-05] Introducir un runner de migraciones versionado
- **Objetivo**: Automatizar y versionar las actualizaciones del esquema de base de datos.
- **Implementación**:
  - Se desarrolló el script [migrate.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrate.js), el cual:
    1. Crea la tabla `schema_migrations` si no existe.
    2. Lee en orden alfabético los archivos `.sql` bajo `db/migrations/`.
    3. Compara si ya han sido ejecutados.
    4. Los ejecuta dentro de una transacción transaccional de PostgreSQL (`BEGIN`/`COMMIT`).
    5. Inserta el registro del archivo en `schema_migrations` al completarse con éxito.

### [SOP-06] Añadir validación de entrada y rate limiting
- **Objetivo**: Agregar validación de tipos y limitar las peticiones para prevenir abusos en la API.
- **Implementación**:
  - **Validación**: Se crearon esquemas de validación Zod en [validation.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/middleware/validation.js) para cada entrada de datos de la API.
  - **Rate Limiting**: Se integró `express-rate-limit` configurando un limitador global para endpoints regulares (máximo 100 peticiones por ventana de 15 minutos) y un limitador estricto para endpoints sensibles como login o búsquedas semánticas (máximo 5 peticiones por minuto).
