-- 1. Eliminar políticas de inserción laxas anteriores
DROP POLICY IF EXISTS "sesiones_insert_cliente" ON public.sesiones_chat;
DROP POLICY IF EXISTS "mensajes_chat_insert" ON public.mensajes_chat;

-- 2. Crear política robusta para inserción de sesiones de chat
-- Si el cliente está autenticado, solo puede insertar una sesión con su propio cliente_id.
-- Si es un cliente anónimo (guest), el cliente_id debe ser NULL.
CREATE POLICY "sesiones_insert_cliente" ON public.sesiones_chat 
FOR INSERT WITH CHECK (
  (auth.role() = 'authenticated' AND cliente_id = auth.uid())
  OR
  (auth.role() != 'authenticated' AND cliente_id IS NULL)
);

-- 3. Crear política robusta para inserción de mensajes de chat
-- Evita que un cliente escriba en una sesión ajena o envíe mensajes con rol diferente de 'client'.
-- Permite a los agentes/administradores enviar mensajes libremente en cualquier sesión activa.
CREATE POLICY "mensajes_chat_insert" ON public.mensajes_chat 
FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.sesiones_chat s
    WHERE s.id = sesion_id AND (
      (s.cliente_id = auth.uid() AND rol_remitente = 'client')
      OR
      EXISTS (
        SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
        WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador')
      )
    )
  )
);
