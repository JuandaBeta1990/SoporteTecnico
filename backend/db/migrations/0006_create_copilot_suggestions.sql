-- ============================================================
-- MIGRACIÓN 0006 — Crear tabla para registro y seguimiento de sugerencias de Copiloto AI
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

CREATE TABLE IF NOT EXISTS public.copilot_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_session_id uuid REFERENCES public.sesiones_chat(id) ON DELETE CASCADE,
  client_message_id uuid REFERENCES public.mensajes_chat(id) ON DELETE CASCADE,
  sugerencia text NOT NULL,
  fuentes jsonb,
  estado varchar(20) DEFAULT 'pending' CHECK (estado IN ('pending', 'used', 'discarded')),
  fecha_creacion timestamp WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Políticas RLS
ALTER TABLE public.copilot_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "copilot_suggestions_all_authenticated" ON public.copilot_suggestions
  FOR ALL USING (auth.role() = 'authenticated');
