-- ============================================================
-- MIGRACIÓN 0008 — Agregar columna tipo_fuente a la tabla knowledge_documents
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

ALTER TABLE public.knowledge_documents ADD COLUMN IF NOT EXISTS tipo_fuente varchar(50) DEFAULT 'documento';
