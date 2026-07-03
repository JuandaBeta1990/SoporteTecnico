-- ============================================================
-- MIGRACIÓN 0004 — Asociar documentos de conocimiento a aplicaciones/productos
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

ALTER TABLE public.knowledge_documents 
ADD COLUMN IF NOT EXISTS aplicacion_id uuid REFERENCES public.aplicaciones(id) ON DELETE SET NULL;
