# Documentación del Backlog y Motor de Base de Conocimientos — Simplificalo.AI

Esta carpeta contiene la documentación técnica detallada sobre la ejecución de cada una de las tareas del backlog y la explicación profunda del motor de base de conocimientos semántico implementado en el proyecto.

## Estructura de Documentos

1. **[00. Introducción y Arquitectura](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/00_Introduccion.md)**
   - Vista general del sistema.
   - Diagrama de arquitectura del sistema.
   - Modelo de Entidad-Relación de la Base de Datos consolidada.

2. **[01. Seguridad y Estabilización (Épicas E0 y E1)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/01_Seguridad_y_Estabilizacion.md)**
   - Rotación y seguridad de claves administrativas y credenciales (Supabase, OpenAI, Anthropic, AES keys).
   - Políticas de exclusión y prevención de fugas de secretos (`.gitignore`, respaldos limpios).
   - Cableado de endpoints REST, persistencia de chats, endurecimiento de políticas RLS, runner de migraciones SQL y rate limiting.

3. **[02. Cimientos de la Base de Conocimientos (Épica E2)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/02_Base_de_Conocimiento_Cimientos.md)**
   - Activación de la extensión PostgreSQL `pgvector`.
   - Definición de tablas estructuradas `kb_documentos` y `kb_chunks`.
   - Creación de índices vectoriales `HNSW` e índices textuales `GIN`.
   - Función de búsqueda híbrida combinada (`kb_buscar`) con filtrado por producto y umbral de similitud de coseno.

4. **[03. Ingesta de Conocimiento (Épica E3)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/03_Ingesta_de_Conocimiento.md)**
   - Algoritmo de fragmentación de documentos (Chunking) con solapamiento (Overlap) configurable.
   - Integración de embeddings con Gemini y OpenAI.
   - Ciclo de vida y máquina de estados de documentos (`pending` ➔ `processing` ➔ `completed` / `error`).
   - Cola de procesamiento asíncrona en segundo plano con reintentos y soporte de fallback en memoria.

5. **[04. Recuperación y RAG (Épica E4)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/04_Recuperacion_y_RAG.md)**
   - Pipeline de RAG (Generación Aumentada por Recuperación) y armado de prompts.
   - Cita numérica de fuentes inyectadas en la respuesta.
   - Control de confianza y derivación mediante umbral de similitud.
   - Abstracción de modelos de lenguaje e implementación del cifrado criptográfico simétrico AES-256-GCM para llaves API.

6. **[05. Soporte Autónomo (Épica E5)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/05_Soporte_Autonomo.md)**
   - Modo copiloto para el panel del agente con rastreo de efectividad de sugerencias (`used` / `discarded`).
   - Algoritmo de escalamiento y transferencia a soporte humano con desasignación de agente y reencolamiento.
   - Ingesta y alimentación automática de la base de conocimientos a partir de tickets resueltos con controles de calidad.
   - Modo autoservicio para el chat directo de clientes, configuración de toggles persistentes y análisis gráfico de métricas de aceptación de copiloto.

7. **[06. Informe de Pruebas de Control de Calidad (QA)](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/docs/06_Informe_Pruebas_QA.md)**
   - Resultados de las 9 suites de prueba de backend y control de calidad.
   - Diagnósticos de seguridad de endpoints, RLS y rate limiting.
   - Certificación de liberación de calidad de la base de conocimientos semántica y RAG.
