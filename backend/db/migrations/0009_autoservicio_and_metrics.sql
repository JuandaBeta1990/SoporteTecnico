-- ============================================================
-- MIGRACIÓN 0009 — Soporte para Modo Autoservicio y Métricas
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

-- 1. Agregar columna autoservicio_activo a la tabla knowledge_bases
ALTER TABLE public.knowledge_bases 
ADD COLUMN IF NOT EXISTS autoservicio_activo boolean DEFAULT false NOT NULL;

-- 2. Agregar columna knowledge_base_id a la tabla copilot_suggestions
ALTER TABLE public.copilot_suggestions 
ADD COLUMN IF NOT EXISTS knowledge_base_id uuid REFERENCES public.knowledge_bases(id) ON DELETE CASCADE;

-- 3. Crear índice para optimizar consultas de sugerencias por base de conocimientos
CREATE INDEX IF NOT EXISTS idx_copilot_suggestions_kb ON public.copilot_suggestions(knowledge_base_id);
