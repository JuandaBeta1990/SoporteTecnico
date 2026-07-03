-- ============================================================
-- MIGRACIÓN 0003 — Motor de Base de Conocimientos (pgvector + RAG)
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

-- 1. Habilitar la extensión de pgvector en PostgreSQL
CREATE EXTENSION IF NOT EXISTS vector;

-- 2. Crear Tabla de Bases de Conocimiento
CREATE TABLE IF NOT EXISTS public.knowledge_bases (
  id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre              varchar(150) NOT NULL UNIQUE,
  descripcion         text,
  fecha_creacion      timestamptz  NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz  NOT NULL DEFAULT now()
);

-- 3. Crear Tabla de Documentos de Conocimiento
CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_base_id   uuid         NOT NULL REFERENCES public.knowledge_bases(id) ON DELETE CASCADE,
  nombre              varchar(200) NOT NULL,
  file_type           varchar(50)  NOT NULL,
  file_url            text,
  file_size           integer,
  status              varchar(20)  NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'processing', 'completed', 'error')),
  chunks_count        integer      NOT NULL DEFAULT 0,
  error_message       text,
  fecha_creacion      timestamptz  NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz  NOT NULL DEFAULT now()
);

-- 4. Crear Tabla de Fragmentos (Chunks) con Columna Vectorial de tamaño 768
-- El tamaño 768 es la dimensión nativa del modelo text-embedding-004 de Gemini de Google
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid         NOT NULL REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  content             text         NOT NULL,
  embedding           vector(768)  NOT NULL,
  tokens              integer,
  metadata            jsonb,
  fecha_creacion      timestamptz  NOT NULL DEFAULT now()
);

-- 5. Crear Índices de Búsqueda Vectorial e Integridad
CREATE INDEX IF NOT EXISTS idx_kb_docs_base        ON public.knowledge_documents(knowledge_base_id);
CREATE INDEX IF NOT EXISTS idx_kb_chunks_doc       ON public.knowledge_chunks(document_id);

-- Índice HNSW para búsqueda por distancia de coseno aproximada
-- Nota: requiere al menos pgvector 0.5.0
CREATE INDEX IF NOT EXISTS idx_kb_chunks_embedding ON public.knowledge_chunks USING hnsw (embedding vector_cosine_ops);

-- 6. Configurar triggers para actualizar automáticamente fecha_actualizacion
DROP TRIGGER IF EXISTS trg_kb_bases_updated_at ON public.knowledge_bases;
DROP TRIGGER IF EXISTS trg_kb_docs_updated_at  ON public.knowledge_documents;

CREATE TRIGGER trg_kb_bases_updated_at BEFORE UPDATE ON public.knowledge_bases FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_kb_docs_updated_at  BEFORE UPDATE ON public.knowledge_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Configurar RLS (Row Level Security)
ALTER TABLE public.knowledge_bases      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_documents  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks     ENABLE ROW LEVEL SECURITY;

-- Políticas para Bases de Conocimiento
CREATE POLICY "kb_bases_select" ON public.knowledge_bases 
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "kb_bases_all_agent" ON public.knowledge_bases 
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
      WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador')
    )
  );

-- Políticas para Documentos
CREATE POLICY "kb_docs_select" ON public.knowledge_documents 
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "kb_docs_all_agent" ON public.knowledge_documents 
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
      WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador')
    )
  );

-- Políticas para Fragmentos
CREATE POLICY "kb_chunks_select" ON public.knowledge_chunks 
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "kb_chunks_all_agent" ON public.knowledge_chunks 
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
      WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador')
    )
  );

-- 8. Crear la función RPC para búsqueda de similitud semántica por coseno
CREATE OR REPLACE FUNCTION public.search_knowledge(
  p_knowledge_base_id uuid,
  p_embedding vector(768),
  p_limit integer
)
RETURNS TABLE (
  id uuid,
  content text,
  similarity double precision,
  metadata jsonb
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.content,
    (1 - (c.embedding <=> p_embedding))::double precision AS similarity,
    c.metadata
  FROM public.knowledge_chunks c
  JOIN public.knowledge_documents d ON d.id = c.document_id
  WHERE d.knowledge_base_id = p_knowledge_base_id
    AND d.status = 'completed'
  ORDER BY c.embedding <=> p_embedding
  LIMIT p_limit;
END;
$$;
