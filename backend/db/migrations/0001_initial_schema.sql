-- ============================================================
-- SCRIPT COMPLETO DE BASE DE DATOS — Soporte Técnico Simplificalo.AI
-- Proyecto: wfkadaoipkusmdihumqp
-- Ejecutar en: Supabase → SQL Editor
-- URL: https://supabase.com/dashboard/project/wfkadaoipkusmdihumqp/sql/new
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLAS BASE (catálogos)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.roles (
  id             uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_rol     varchar(50)  NOT NULL UNIQUE,
  descripcion    text,
  fecha_creacion timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.perfiles (
  id                  uuid         PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre              varchar(150) NOT NULL,
  rol_id              uuid         NOT NULL REFERENCES public.roles(id),
  telefono            varchar(20),
  empresa             varchar(100),
  avatar_url          text,
  fecha_actualizacion timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categorias (
  id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_categoria varchar(100) NOT NULL UNIQUE,
  descripcion      text,
  icono            varchar(10),
  activo           boolean      NOT NULL DEFAULT true,
  fecha_creacion   timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.prioridades (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  nivel                    varchar(20) NOT NULL UNIQUE,
  orden                    smallint    NOT NULL DEFAULT 0,
  tiempo_respuesta_horas   smallint,
  tiempo_resolucion_horas  smallint,
  color                    varchar(7),
  fecha_creacion           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.estados (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_estado varchar(50) NOT NULL UNIQUE,
  descripcion   text,
  color         varchar(7),
  es_final      boolean     NOT NULL DEFAULT false,
  fecha_creacion timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- APLICACIONES (va antes de tickets para FK)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.aplicaciones (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre              varchar(100) NOT NULL UNIQUE,
  descripcion         text,
  slug                varchar(50)  NOT NULL UNIQUE,
  color               varchar(7),
  icono               text,
  estado              varchar(20)  NOT NULL DEFAULT 'activo'
                        CHECK (estado IN ('activo','mantenimiento','inactivo')),
  url_app             text,
  fecha_creacion      timestamptz  NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz  NOT NULL DEFAULT now()
);

-- ============================================================
-- TABLA PRINCIPAL — tickets
-- ============================================================

CREATE TABLE IF NOT EXISTS public.tickets (
  id                        uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo                    varchar(200) NOT NULL,
  descripcion               text         NOT NULL,
  cliente_id                uuid         NOT NULL REFERENCES public.perfiles(id),
  agente_id                 uuid                  REFERENCES public.perfiles(id),
  categoria_id              uuid         NOT NULL REFERENCES public.categorias(id),
  prioridad_id              uuid         NOT NULL REFERENCES public.prioridades(id),
  estado_id                 uuid         NOT NULL REFERENCES public.estados(id),
  aplicacion_id             uuid                  REFERENCES public.aplicaciones(id) ON DELETE SET NULL,
  fecha_limite_respuesta    timestamptz,
  fecha_limite_resolucion   timestamptz,
  sla_respuesta_incumplido  boolean      NOT NULL DEFAULT false,
  sla_resolucion_incumplido boolean      NOT NULL DEFAULT false,
  numero_ticket             serial,
  etiquetas                 text[],
  fecha_creacion            timestamptz  NOT NULL DEFAULT now(),
  fecha_actualizacion       timestamptz  NOT NULL DEFAULT now(),
  fecha_resolucion          timestamptz
);

-- ============================================================
-- COMENTARIOS / MENSAJES DEL TICKET
-- ============================================================

CREATE TABLE IF NOT EXISTS public.comentarios (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id      uuid        NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  usuario_id     uuid        NOT NULL REFERENCES public.perfiles(id),
  mensaje        text        NOT NULL,
  es_interno     boolean     NOT NULL DEFAULT false,
  adjuntos       text[],
  fecha_creacion timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- HISTORIAL DE CAMBIOS (AUDITORÍA)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.historial_tickets (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id        uuid        NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  usuario_id       uuid        NOT NULL REFERENCES public.perfiles(id),
  tipo_cambio      varchar(50) NOT NULL,
  campo_modificado varchar(50),
  valor_anterior   text,
  valor_nuevo      text,
  descripcion      text,
  fecha_cambio     timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- CALIFICACIONES DE SERVICIO
-- ============================================================

CREATE TABLE IF NOT EXISTS public.satisfaccion_ticket (
  ticket_id          uuid     PRIMARY KEY REFERENCES public.tickets(id) ON DELETE CASCADE,
  puntuacion         smallint NOT NULL CHECK (puntuacion BETWEEN 1 AND 5),
  comentarios        text,
  fecha_calificacion timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- BASE DE CONOCIMIENTOS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.articulos_kb (
  id                  uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo              varchar(200) NOT NULL,
  contenido           text         NOT NULL,
  resumen             varchar(500),
  categoria_id        uuid                  REFERENCES public.categorias(id),
  autor_id            uuid         NOT NULL REFERENCES public.perfiles(id),
  publicado           boolean      NOT NULL DEFAULT false,
  vistas              integer      NOT NULL DEFAULT 0,
  util_count          integer      NOT NULL DEFAULT 0,
  etiquetas           text[],
  fecha_creacion      timestamptz  NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz  NOT NULL DEFAULT now()
);

-- ============================================================
-- INCIDENTES MASIVOS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.incidentes_masivos (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo           varchar(200) NOT NULL,
  descripcion      text         NOT NULL,
  aplicacion_id    uuid                  REFERENCES public.aplicaciones(id),
  estado           varchar(20)  NOT NULL DEFAULT 'activo'
                     CHECK (estado IN ('activo','mitigado','resuelto')),
  impacto          varchar(20)  NOT NULL DEFAULT 'medio'
                     CHECK (impacto IN ('critico','alto','medio','bajo')),
  creado_por       uuid         NOT NULL REFERENCES public.perfiles(id),
  resuelto_por     uuid                  REFERENCES public.perfiles(id),
  tickets_afectados uuid[],
  actualizaciones  jsonb[],
  fecha_inicio     timestamptz  NOT NULL DEFAULT now(),
  fecha_resolucion timestamptz,
  fecha_creacion   timestamptz  NOT NULL DEFAULT now()
);

-- ============================================================
-- CHATS EN VIVO (reemplaza localStorage)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.sesiones_chat (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id          uuid                 REFERENCES public.perfiles(id),
  agente_id           uuid                 REFERENCES public.perfiles(id),
  nombre_cliente      varchar(100),
  estado              varchar(20) NOT NULL DEFAULT 'abierto'
                        CHECK (estado IN ('abierto','atendido','cerrado')),
  leido_agente        boolean     NOT NULL DEFAULT false,
  leido_cliente       boolean     NOT NULL DEFAULT false,
  ticket_id           uuid                 REFERENCES public.tickets(id),
  fecha_creacion      timestamptz NOT NULL DEFAULT now(),
  fecha_actualizacion timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mensajes_chat (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id     uuid        NOT NULL REFERENCES public.sesiones_chat(id) ON DELETE CASCADE,
  remitente_id  uuid                 REFERENCES public.perfiles(id),
  rol_remitente varchar(10) NOT NULL CHECK (rol_remitente IN ('cliente','agente','sistema')),
  contenido     text        NOT NULL,
  adjuntos      text[],
  fecha_envio   timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- NOTIFICACIONES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.notificaciones (
  id             uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid         NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  tipo           varchar(50)  NOT NULL,
  titulo         varchar(200) NOT NULL,
  mensaje        text,
  leido          boolean      NOT NULL DEFAULT false,
  url_accion     text,
  ticket_id      uuid                  REFERENCES public.tickets(id) ON DELETE CASCADE,
  fecha_creacion timestamptz  NOT NULL DEFAULT now()
);

-- ============================================================
-- DATOS INICIALES (seed data)
-- ============================================================

INSERT INTO public.roles (nombre_rol, descripcion) VALUES
  ('cliente',       'Usuario cliente que crea y sigue sus tickets'),
  ('agente',        'Técnico de soporte que atiende tickets'),
  ('administrador', 'Administrador con acceso total al sistema')
ON CONFLICT (nombre_rol) DO NOTHING;

INSERT INTO public.categorias (nombre_categoria, descripcion, icono) VALUES
  ('Conectividad',       'Problemas de red, VPN o acceso a plataformas',      '🌐'),
  ('Software',           'Errores, bugs o fallas en aplicaciones',             '💻'),
  ('Hardware',           'Fallas físicas en equipos o periféricos',            '🖥️'),
  ('Acceso y Permisos',  'Solicitudes de acceso, contraseñas y permisos',      '🔐'),
  ('Correo Electrónico', 'Problemas con correos, configuración o buzón',       '📧'),
  ('Rendimiento',        'Aplicaciones lentas o con alto consumo de recursos', '⚡'),
  ('Seguridad',          'Incidentes de seguridad, phishing o amenazas',       '🛡️'),
  ('Impresoras',         'Fallas en impresoras, escáneres o periféricos',      '🖨️'),
  ('Capacitación',       'Solicitudes de entrenamiento sobre herramientas',    '📚'),
  ('Otro',               'Solicitudes que no clasifican en categorías previas','📋')
ON CONFLICT (nombre_categoria) DO NOTHING;

INSERT INTO public.prioridades (nivel, orden, tiempo_respuesta_horas, tiempo_resolucion_horas, color) VALUES
  ('Crítica', 1, 1,  4,  '#ef4444'),
  ('Alta',    2, 2,  8,  '#f97316'),
  ('Media',   3, 4,  24, '#eab308'),
  ('Baja',    4, 8,  72, '#22c55e')
ON CONFLICT (nivel) DO NOTHING;

INSERT INTO public.estados (nombre_estado, descripcion, color, es_final) VALUES
  ('Abierto',        'Ticket recibido, pendiente de asignación',              '#3b82f6', false),
  ('En Progreso',    'Ticket asignado y siendo atendido por un agente',       '#9600e1', false),
  ('Pendiente Info', 'Esperando información adicional del cliente',           '#f59e0b', false),
  ('Escalado',       'Ticket escalado a nivel superior de soporte',           '#ef4444', false),
  ('Resuelto',       'Solución aplicada, pendiente confirmación del cliente', '#22c55e', true),
  ('Cerrado',        'Ticket finalizado y confirmado por el cliente',         '#6b7280', true)
ON CONFLICT (nombre_estado) DO NOTHING;

INSERT INTO public.aplicaciones (nombre, descripcion, slug, color, estado) VALUES
  ('Conecta2 Studio',         'Gestión de conexiones y automatización',         'conecta2',  '#9600e1', 'activo'),
  ('Detecta2',                'Monitoreo y detección de fallas en tiempo real', 'detecta2',  '#3b82f6', 'activo'),
  ('Gestiona2',               'Administración de recursos e inventario',        'gestiona2', '#10b981', 'activo'),
  ('Gosen',                   'Portal de autoservicio y feedback',              'gosen',     '#f59e0b', 'activo'),
  ('Plataforma General (SAI)','Infraestructura global de Simplificalo.AI',      'general',   '#ef4444', 'activo')
ON CONFLICT (slug) DO NOTHING;

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.roles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perfiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prioridades        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estados            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aplicaciones       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comentarios        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historial_tickets  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.satisfaccion_ticket ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articulos_kb       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidentes_masivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sesiones_chat      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mensajes_chat      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificaciones     ENABLE ROW LEVEL SECURITY;

-- Catálogos: lectura para todos los autenticados
CREATE POLICY "roles_select"       ON public.roles        FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "categorias_select"  ON public.categorias   FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "prioridades_select" ON public.prioridades  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "estados_select"     ON public.estados      FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "aplicaciones_select" ON public.aplicaciones FOR SELECT USING (auth.role() = 'authenticated');

-- Perfiles
CREATE POLICY "perfiles_select_own" ON public.perfiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "perfiles_update_own" ON public.perfiles FOR UPDATE USING (auth.uid() = id);

-- Tickets
CREATE POLICY "tickets_select_cliente" ON public.tickets FOR SELECT USING (cliente_id = auth.uid());
CREATE POLICY "tickets_insert_cliente" ON public.tickets FOR INSERT WITH CHECK (cliente_id = auth.uid());
CREATE POLICY "tickets_update_agente"  ON public.tickets FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
    WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador')
  )
);

-- Comentarios
CREATE POLICY "comentarios_select" ON public.comentarios FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND (
      t.cliente_id = auth.uid() OR
      EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
              WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
    )
  )
);
CREATE POLICY "comentarios_insert" ON public.comentarios FOR INSERT WITH CHECK (usuario_id = auth.uid());

-- Notificaciones
CREATE POLICY "notificaciones_own" ON public.notificaciones FOR ALL USING (usuario_id = auth.uid());

-- Satisfacción
CREATE POLICY "satisfaccion_insert" ON public.satisfaccion_ticket FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.cliente_id = auth.uid())
);
CREATE POLICY "satisfaccion_select" ON public.satisfaccion_ticket FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.cliente_id = auth.uid())
);

-- Historial
CREATE POLICY "historial_select" ON public.historial_tickets FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
          WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
  OR EXISTS (SELECT 1 FROM public.tickets t WHERE t.id = ticket_id AND t.cliente_id = auth.uid())
);
CREATE POLICY "historial_insert" ON public.historial_tickets FOR INSERT WITH CHECK (usuario_id = auth.uid());

-- Artículos KB
CREATE POLICY "kb_select_publicados" ON public.articulos_kb FOR SELECT USING (publicado = true AND auth.role() = 'authenticated');
CREATE POLICY "kb_gestionar_agente"  ON public.articulos_kb FOR ALL USING (
  EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
          WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
);

-- Sesiones de chat
CREATE POLICY "sesiones_select_cliente" ON public.sesiones_chat FOR SELECT USING (cliente_id = auth.uid());
CREATE POLICY "sesiones_select_agente"  ON public.sesiones_chat FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
          WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
);
CREATE POLICY "sesiones_insert_cliente" ON public.sesiones_chat FOR INSERT WITH CHECK (true);
CREATE POLICY "sesiones_update_agente"  ON public.sesiones_chat FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
          WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
  OR cliente_id = auth.uid()
);

-- Mensajes de chat
CREATE POLICY "mensajes_chat_select" ON public.mensajes_chat FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.sesiones_chat s WHERE s.id = sesion_id AND (
      s.cliente_id = auth.uid() OR s.agente_id = auth.uid() OR
      EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
              WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
    )
  )
);
CREATE POLICY "mensajes_chat_insert" ON public.mensajes_chat FOR INSERT WITH CHECK (true);

-- Incidentes masivos
CREATE POLICY "incidentes_select" ON public.incidentes_masivos FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "incidentes_gestionar" ON public.incidentes_masivos FOR ALL USING (
  EXISTS (SELECT 1 FROM public.perfiles p JOIN public.roles r ON r.id = p.rol_id
          WHERE p.id = auth.uid() AND r.nombre_rol IN ('agente','administrador'))
);

-- ============================================================
-- ÍNDICES DE RENDIMIENTO
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_tickets_cliente     ON public.tickets(cliente_id);
CREATE INDEX IF NOT EXISTS idx_tickets_agente      ON public.tickets(agente_id);
CREATE INDEX IF NOT EXISTS idx_tickets_estado      ON public.tickets(estado_id);
CREATE INDEX IF NOT EXISTS idx_tickets_fecha       ON public.tickets(fecha_creacion DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_aplicacion  ON public.tickets(aplicacion_id);
CREATE INDEX IF NOT EXISTS idx_comentarios_ticket  ON public.comentarios(ticket_id);
CREATE INDEX IF NOT EXISTS idx_historial_ticket    ON public.historial_tickets(ticket_id);
CREATE INDEX IF NOT EXISTS idx_notif_usuario       ON public.notificaciones(usuario_id, leido);
CREATE INDEX IF NOT EXISTS idx_mensajes_sesion     ON public.mensajes_chat(sesion_id, fecha_envio);
CREATE INDEX IF NOT EXISTS idx_sesiones_estado     ON public.sesiones_chat(estado, fecha_actualizacion);
CREATE INDEX IF NOT EXISTS idx_kb_publicado        ON public.articulos_kb(publicado, categoria_id);

-- ============================================================
-- TRIGGER — actualizar fecha_actualizacion automáticamente
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.fecha_actualizacion = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tickets_updated_at      ON public.tickets;
DROP TRIGGER IF EXISTS trg_perfiles_updated_at     ON public.perfiles;
DROP TRIGGER IF EXISTS trg_aplicaciones_updated_at ON public.aplicaciones;
DROP TRIGGER IF EXISTS trg_sesiones_updated_at     ON public.sesiones_chat;
DROP TRIGGER IF EXISTS trg_kb_updated_at           ON public.articulos_kb;

CREATE TRIGGER trg_tickets_updated_at      BEFORE UPDATE ON public.tickets      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_perfiles_updated_at     BEFORE UPDATE ON public.perfiles     FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_aplicaciones_updated_at BEFORE UPDATE ON public.aplicaciones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_sesiones_updated_at     BEFORE UPDATE ON public.sesiones_chat FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_kb_updated_at           BEFORE UPDATE ON public.articulos_kb FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
