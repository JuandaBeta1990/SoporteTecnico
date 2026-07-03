-- ============================================================
-- MIGRACIÓN 0007 — Crear tabla para registro y seguimiento de escalamientos de chat a humano
-- Proyecto: Soporte Técnico Simplificalo.AI
-- ============================================================

CREATE TABLE IF NOT EXISTS public.escalaciones_chat (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id uuid NOT NULL REFERENCES public.sesiones_chat(id) ON DELETE CASCADE,
  pregunta_cliente text NOT NULL,
  similitud_maxima numeric(4,3),
  fecha_escalamiento timestamp WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Políticas RLS
ALTER TABLE public.escalaciones_chat ENABLE ROW LEVEL SECURITY;

CREATE POLICY "escalaciones_chat_all_authenticated" ON public.escalaciones_chat
  FOR ALL USING (auth.role() = 'authenticated');
