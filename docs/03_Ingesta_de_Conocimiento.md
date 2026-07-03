# Épica E3: Ingesta de Conocimiento

Este documento detalla el pipeline de ingesta desarrollado en **Simplificalo.AI** para convertir archivos cargados en texto plano en colecciones de fragmentos semánticamente indexados.

---

## 1. Algoritmo de Troceado (Chunking) con Solapamiento [KB-05]
Para procesar documentos grandes sin perder contexto en los bordes de los fragmentos, se implementó un sistema de **ventana deslizante** con solapamiento configurable.

- **Tamaño del fragmento**: Ajustado a ~500 caracteres para asegurar coherencia y especificidad.
- **Solapamiento (Overlap)**: Configurado al 15% (~75 caracteres). Esto garantiza que la información en los límites de cada fragmento no se fragmente ni pierda cohesión semántica.
- **Módulo unificado**: El algoritmo está centralizado en el módulo del backend en [chunker.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/chunker.js), eliminando duplicaciones en otros archivos del proyecto.

### Ejemplo conceptual de ventana deslizante:
```
Documento: "Para cambiar su contraseña, vaya al menú Perfil. Luego presione el botón Editar y guarde."
Chunk 1:   "Para cambiar su contraseña, vaya al menú Perfil. [Solapado: Luego presione]"
Chunk 2:   "Luego presione el botón Editar y guarde."
```

---

## 2. Ingesta con Máquina de Estados [KB-06]
El ciclo de vida de un documento se administra de manera transaccional por medio de estados definidos en la tabla `kb_documentos`:

```mermaid
stateDiagram-v2
    [*] --> pending : Carga inicial del archivo (HTTP 201)
    pending --> processing : Extracción de texto e inicio de tokenización
    processing --> completed : Fragmentos y embeddings insertados con éxito
    processing --> error : Fallo en extracción / Cuota de IA excedida
    error --> [*] : Registro de mensaje de error descriptivo en la BD
    completed --> [*] : Documento listo para consultas RAG
```

1. **`pending`**: El usuario sube un archivo de soporte (ej. texto/pdf) asociado a una base de conocimientos específica. El backend registra el metadato del documento y responde inmediatamente al cliente con un código `201 Created`.
2. **`processing`**: Una tarea en segundo plano extrae el texto, ejecuta el troceado y solicita los vectores correspondientes al driver de IA.
3. **`completed`**: Los fragmentos e índices vectoriales se guardan exitosamente en `kb_chunks` y el documento queda activo.
4. **`error`**: Si ocurre algún fallo de red, límite de cuota o parseo, el estado cambia a `error` y se almacena el stack en la columna `error_message` para su posterior diagnóstico en la interfaz del administrador.

---

## 3. Cola de Procesamiento Asíncrona en Segundo Plano [KB-07]
Para evitar que las llamadas HTTP queden bloqueadas esperando a que se generen los embeddings de archivos grandes (lo cual causaría timeouts), el procesamiento se ejecuta en segundo plano.

- **Motor**: El sistema está preparado para usar **BullMQ** sobre una infraestructura Redis.
- **Fallback en memoria local**: En entornos donde Redis no está disponible (como pruebas locales o entornos de desarrollo simplificados), el backend conmuta automáticamente a una cola de tareas asíncrona implementada en memoria (`queue.js`).
- **Control de reintentos**: Si una llamada a la API de generación de embeddings falla debido a congestión de red, el gestor aplica reintentos automáticos utilizando una política de espera con retroceso exponencial.
- **Flujo de procesamiento de embeddings**:
  1. El endpoint `POST /api/knowledge/bases/:id/documents` procesa la subida física del archivo.
  2. Inserta el registro inicial en estado `pending`.
  3. Llama a `enqueueDocumentProcessing(documentId)` el cual añade el trabajo de manera asíncrona.
  4. La cola extrae el trabajo, actualiza el estado a `processing`, divide el archivo, invoca el driver de IA de forma secuencial y guarda los fragmentos vectorizados.
