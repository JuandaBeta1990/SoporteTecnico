-- ============================================================
-- MIGRACIÓN 0005 — Función kb_buscar para búsqueda semántica filtrada por producto
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

CREATE OR REPLACE FUNCTION public.kb_buscar(
  p_knowledge_base_id uuid,
  p_aplicacion_id uuid,
  p_embedding vector(1536),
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
    AND d.aplicacion_id = p_aplicacion_id
    AND d.status = 'completed'
  ORDER BY c.embedding <=> p_embedding
  LIMIT p_limit;
END;
$$;
