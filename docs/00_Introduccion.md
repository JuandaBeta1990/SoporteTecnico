# Manual de Arquitectura e Introducción — Simplificalo.AI

Bienvenido a la documentación oficial del sistema de **Soporte Técnico Autónomo y Motor de Base de Conocimientos** de **Simplificalo.AI**. 

Este sistema combina un motor de soporte de chat en tiempo real y tickets estructurados con una base de conocimientos avanzada equipada con capacidades semánticas basadas en Inteligencia Artificial (RAG - Retrieval-Augmented Generation). Su principal objetivo es maximizar la eficiencia de los agentes de soporte mediante sugerencias inteligentes (modo copiloto) y atender de forma directa a los usuarios finales cuando la confianza de las respuestas sea óptima (modo autoservicio), derivando a humanos únicamente los casos complejos.

---

## 1. Cumplimiento de Especificaciones de la Entrega 2 (Enterprise)

Para cumplir plenamente con la auditoría de la **Entrega 2 de 2**, se portó el motor de referencia de *Gestiona2* corrigiendo de raíz los diez antipatrones identificados. A continuación se resume cómo la implementación actual responde a cada uno de ellos:

| Característica / Antipatròn | Motor Original (Gestiona2) | Motor Implementado en Soporte (Enterprise) | Estado / Validación |
| :--- | :--- | :--- | :--- |
| **Modelo de Embeddings** | `text-embedding-ada-002` (Obsoleto, caro). | `text-embedding-3-small` / Gemini (vía driver unificado de 1536 dim). | **Completado**: Integrado en [ai.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/ai.js). |
| **Aislamiento de Datos** | Inconsistente, filtrado manual en rutas de API sin RLS. | Aislamiento estricto por `aplicacion_id` mediante políticas RLS en base de datos. | **Completado**: Configurado en [0003_knowledge_base_engine.sql](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrations/0003_knowledge_base_engine.sql). |
| **Algoritmo de Troceado** | Troceado burdo sin solapamiento (pérdida de ideas al límite). | Troceado con ventana deslizante y **solapamiento configurable (~15%)**. | **Completado**: Implementado en [chunker.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/chunker.js). |
| **Modo de Búsqueda** | Únicamente búsqueda vectorial (falla en códigos exactos). | **Búsqueda Híbrida**: Similitud vectorial de coseno + Texto completo (`tsvector` indexado). | **Completado**: Definido en la función RPC [kb_buscar](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrations/0005_create_kb_buscar_function.sql). |
| **Sincronismo de Ingesta** | Generación síncrona en la petición HTTP (causa timeouts). | Procesamiento en segundo plano mediante **cola asíncrona de tareas** con reintentos. | **Completado**: Implementado en [queue.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/queue.js). |
| **Manejo de Fallbacks** | Similitud ficticia quemada (0.5) al fallar la consulta. | Lanzamiento de error explícito o fallback de texto completo controlado; sin valores falsos. | **Completado**: Integrado en la API del servidor y llamadas SQL. |
| **Seguridad de Llaves de IA** | Codificación Base64 (simple de revertir). | **Cifrado criptográfico real AES-256-GCM** (`iv:authTag:ciphertext`). | **Completado**: Desarrollado en [crypto.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/crypto.js). |
| **Temperatura RAG** | `0.7` (Demasiada creatividad, riesgo de alucinaciones). | Bajas temperaturas (**`0.2`**) para priorizar respuestas 100% factuales. | **Completado**: Configurado en la consulta generativa en [knowledge.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/knowledge.js). |
| **Control de Versiones SQL** | Esquemas y funciones RPC creados manualmente en la nube. | **Runner de migraciones versionado** con tabla de control. | **Completado**: Estructurado en [migrate.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrate.js). |
| **Gestión de la Confianza** | El motor siempre responde (alucina ante preguntas sin fuentes). | **Umbral de Similitud (>= 0.70)** + Escalamiento automático a agentes humanos. | **Completado**: Automatizado en el flujo de chats y validado en tests. |

---

## 2. Arquitectura General del Sistema

El sistema está construido sobre un modelo cliente-servidor moderno y desacoplado, estructurado en tres capas principales:

```mermaid
graph TD
    subgraph Capa_Presentacion ["Capa de Presentación (Frontend)"]
        clientWidget["Widget de Chat en Vivo (Astro / Componente Cliente)"]
        adminPanel["Panel Administrativo (Astro SSR & Client-side API)"]
    end

    subgraph Capa_Logica ["Capa de Lógica (Backend)"]
        expressServer["Servidor Express (Node.js)"]
        validationZod["Validación de Payload (Zod)"]
        aiDriver["Driver de IA Unificado (Gemini / Claude / OpenAI)"]
        cryptoService["Servicio de Cifrado AES-256-GCM"]
        memQueue["Cola Ingesta en Memoria (Fallback de BullMQ)"]
    end

    subgraph Capa_Datos ["Capa de Datos (Base de Datos)"]
        supabaseDB["Base de Datos Supabase (PostgreSQL)"]
        pgvector["Extensión Vectorial (pgvector)"]
        ftsIndex["Índice Textual GIN (fts)"]
        schemaControl["Runner de Migraciones (schema_migrations)"]
    end

    %% Flujos de interacción
    clientWidget -->|"Consultas de chat (POST /api/chats/mensajes)"| expressServer
    adminPanel -->|"Gestión de KBs, docs, métricas"| expressServer
    expressServer -->|"Validación de entrada"| validationZod
    expressServer -->|"Cifrado de claves API"| cryptoService
    expressServer -->|"Generar embeddings y respuestas"| aiDriver
    expressServer -->|"Ingesta asíncrona de archivos"| memQueue
    expressServer -->|"Consultas a BD (SDK Supabase-js & pg Pool)"| supabaseDB
    supabaseDB -->|"Búsqueda híbrida (vectorial + fts)"| pgvector
    schemaControl -->|"Ejecución de SQL versionado"| supabaseDB
```

---

## 3. Esquema Integral de la Base de Datos

El motor relacional y semántico se sustenta en el siguiente modelo de datos:

```mermaid
erDiagram
    APLICACIONES ||--o{ KNOWLEDGE_BASES : "tiene"
    APLICACIONES ||--o{ TICKETS : "asocia"
    KNOWLEDGE_BASES ||--o{ KB_DOCUMENTOS : "contiene"
    KNOWLEDGE_BASES ||--o{ COPILOT_SUGGESTIONS : "asocia"
    KB_DOCUMENTOS ||--o{ KB_CHUNKS : "se divide en"
    SESIONES_CHAT ||--o{ MENSAJES_CHAT : "tiene"
    SESIONES_CHAT ||--o{ ESCALACIONES_CHAT : "genera"
    SESIONES_CHAT }|--|| PERFILES : "cliente"
    TICKETS ||--o{ COMENTARIOS : "tiene"
    TICKETS ||--o{ HISTORIAL_TICKETS : "registra"

    APLICACIONES {
        uuid id PK
        varchar nombre
        varchar estado "activo / mantenimiento / inactivo"
    }

    KNOWLEDGE_BASES {
        uuid id PK
        uuid aplicacion_id FK
        varchar nombre
        text descripcion
        boolean autoservicio_activo
        timestamp fecha_creacion
    }

    KB_DOCUMENTOS {
        uuid id PK
        uuid knowledge_base_id FK
        varchar nombre
        varchar file_type
        integer file_size
        varchar status "pending / processing / completed / error"
        integer chunks_count
        text error_message
        varchar tipo_fuente "documento_cargado / ticket_resuelto"
    }

    KB_CHUNKS {
        uuid id PK
        uuid document_id FK
        text content
        vector embedding "vector(1536)"
        tsvector fts
    }

    COPILOT_SUGGESTIONS {
        uuid id PK
        uuid chat_session_id FK
        uuid client_message_id FK
        uuid knowledge_base_id FK
        text sugerencia
        jsonb fuentes
        varchar estado "pending / used / discarded"
    }

    ESCALACIONES_CHAT {
        uuid id PK
        uuid chat_session_id FK
        text pregunta_cliente
        numeric similitud_maxima
        timestamp fecha_creacion
    }
```

---

## 4. Índice de Documentos del Backlog

La implementación del backlog técnico se detalla en los siguientes documentos paso a paso:

1. **[E0 y E1: Seguridad y Estabilización](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/01_Seguridad_y_Estabilizacion.md)**: Rotación de credenciales, exclusión segura en repositorios, cableado de endpoints, persistencia de chats en base de datos, endurecimiento de políticas RLS, sistema de control de migraciones y validaciones.
2. **[E2: Cimientos de la Base de Conocimientos](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/02_Base_de_Conocimiento_Cimientos.md)**: Activación de pgvector, creación de tablas estructuradas de conocimiento, configuración de índices de alta velocidad y función de búsqueda híbrida combinada (`kb_buscar`).
3. **[E3: Ingesta de Conocimiento](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/03_Ingesta_de_Conocimiento.md)**: Proceso de chunking con solapamiento configurable, uso de embeddings OpenAI v3/Gemini, máquina de estados y cola de tareas en segundo plano.
4. **[E4: Recuperación y RAG](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/04_Recuperacion_y_RAG.md)**: Pipeline de RAG estructurado, inyección de contexto, citas numéricas, umbral de confianza matemática, abstracción del motor de IA y cifrado AES-256-GCM.
5. **[E5: Soporte Autónomo](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/05_Soporte_Autonomo.md)**: Panel de copiloto de agentes con rastreo de uso, derivación automatizada a soporte humano, ingesta de tickets resueltos de alta calidad y el modo autoservicio para el cliente final.
