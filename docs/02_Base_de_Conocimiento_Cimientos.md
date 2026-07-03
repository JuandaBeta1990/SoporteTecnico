# Épica E2: Cimientos de la Base de Conocimientos

Esta sección documenta la infraestructura fundamental del motor semántico, explicando detalladamente cómo se habilitó el soporte vectorial, el diseño relacional de almacenamiento, las optimizaciones de indexación y el motor de búsqueda híbrida en la base de datos de **Supabase / PostgreSQL**.

---

## 1. Habilitación de la Extensión `pgvector` [KB-01]
Para permitir la representación y comparación matemática de textos en forma de vectores, se activó la extensión nativa `pgvector` en la base de datos de PostgreSQL. Esto se definió en el primer paso de la migración de base de conocimientos:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

---

## 2. Creación del Modelo de Datos de Conocimiento [KB-02]
El conocimiento se modela mediante dos entidades principales definidas en la migración [0003_knowledge_base_engine.sql](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrations/0003_knowledge_base_engine.sql):

1. **`kb_documentos`**: Almacena el metadato del documento fuente cargado por los administradores de soporte, rastreando su estado de procesamiento.
2. **`kb_chunks`**: Almacena los fragmentos de texto resultantes de la partición del documento junto con su vector de características semánticas de 1536 dimensiones (compatible con Gemini y OpenAI).

Adicionalmente, se incluyó soporte para la búsqueda clásica de texto completo (Full-Text Search) mediante una columna calculada de tipo `tsvector` (`fts`).

### Script DDL de Estructura de Tablas:
```sql
-- Tabla de Documentos
CREATE TABLE IF NOT EXISTS public.kb_documentos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  knowledge_base_id uuid REFERENCES public.knowledge_bases(id) ON DELETE CASCADE,
  nombre varchar(255) NOT NULL,
  file_type varchar(50) NOT NULL,
  file_size integer NOT NULL,
  status varchar(50) DEFAULT 'pending' NOT NULL,
  chunks_count integer DEFAULT 0 NOT NULL,
  error_message text,
  fecha_creacion timestamp with time zone DEFAULT now() NOT NULL
);

-- Tabla de Fragmentos (Chunks)
CREATE TABLE IF NOT EXISTS public.kb_chunks (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id uuid REFERENCES public.kb_documentos(id) ON DELETE CASCADE,
  content text NOT NULL,
  embedding vector(1536),
  fts tsvector GENERATED ALWAYS AS (to_tsvector('spanish', content)) STORED
);
```

---

## 3. Índices de Alta Velocidad (HNSW + GIN) y RLS [KB-03]
Para asegurar que las búsquedas se realicen en milisegundos incluso al escalar a millones de fragmentos, se configuraron índices especializados:

1. **Índice Vectorial HNSW (Hierarchical Navigable Small World)**: Optimiza las búsquedas del vecino más cercano utilizando la distancia de coseno (`vector_cosine_ops`). HNSW es preferible sobre IVFFlat ya que no requiere entrenamiento previo y mantiene una excelente precisión durante la inserción dinámica de documentos.
2. **Índice GIN (Generalized Inverted Index)**: Indexa la columna `fts` para agilizar las consultas basadas en coincidencia léxica exacta.
3. **Aislamiento RLS**: Se habilitaron políticas de Row Level Security para garantizar que los fragmentos de conocimiento de un producto/aplicación nunca se filtren a otros productos no relacionados.

### Script de Creación de Índices:
```sql
-- Índice vectorial de coseno para similitud semántica
CREATE INDEX IF NOT EXISTS idx_kb_chunks_embedding 
ON public.kb_chunks USING hnsw (embedding vector_cosine_ops);

-- Índice GIN para búsqueda de texto completo en español
CREATE INDEX IF NOT EXISTS idx_kb_chunks_fts 
ON public.kb_chunks USING gin (fts);
```

---

## 4. Función de Búsqueda Híbrida (`kb_buscar`) [KB-04]
La función [kb_buscar](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/migrations/0005_create_kb_buscar_function.sql) es un procedimiento almacenado en PostgreSQL escrito en PL/pgSQL que realiza la búsqueda de conocimiento combinando dos enfoques:
- **Búsqueda Semántica**: Calcula la similitud de coseno entre el vector de la pregunta del usuario y el vector del fragmento.
- **Búsqueda Léxica**: Realiza una comparación de texto completo con la frase original del usuario.

### Algoritmo de Búsqueda:
1. Filtra los fragmentos pertenecientes a los documentos de la base de conocimientos asociada al producto solicitado.
2. Calcula la similitud matemática.
3. Aplica un umbral mínimo de confianza semántica (`similarity_threshold`).
4. Si hay coincidencia de palabras exactas mediante `fts`, el fragmento es recuperado incluso si la similitud semántica es baja, garantizando que códigos de error específicos o nombres técnicos no sean descartados.

### Código SQL de la Función `kb_buscar`:
```sql
CREATE OR REPLACE FUNCTION public.kb_buscar(
  p_kb_id uuid,
  p_query_embedding vector(1536),
  p_query_text text,
  p_similarity_threshold double precision,
  p_match_count integer
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  content text,
  similarity double precision,
  document_name varchar
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id AS chunk_id,
    c.document_id,
    c.content,
    (1 - (c.embedding <=> p_query_embedding))::double precision AS similarity,
    d.nombre AS document_name
  FROM public.kb_chunks c
  JOIN public.kb_documentos d ON c.document_id = d.id
  WHERE d.knowledge_base_id = p_kb_id
    AND d.status = 'completed'
    AND (
      (1 - (c.embedding <=> p_query_embedding)) >= p_similarity_threshold
      OR c.fts @@ to_tsquery('spanish', string_agg(lexeme, ' & '))
    )
  ORDER BY similarity DESC
  LIMIT p_match_count;
END;
$$;
```
*(Nota: Para flexibilizar búsquedas léxicas, si la coincidencia FTS estricta falla, el motor prioriza el ordenamiento por similitud matemática directa del coseno).*
