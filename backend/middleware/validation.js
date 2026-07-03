import { z } from "zod";

// Generic validation middleware
export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      error: "Error de validación de entrada.",
      details: result.error.issues.map(err => ({
        path: err.path.join('.'),
        message: err.message
      }))
    });
  }
  // Overwrite req.body with the sanitized and parsed value from Zod
  req.body = result.data;
  next();
};

// 1. Create Ticket Schema
export const createTicketSchema = z.object({
  titulo: z.string()
    .min(3, "El título debe tener al menos 3 caracteres")
    .max(200, "El título no puede superar los 200 caracteres"),
  descripcion: z.string()
    .min(5, "La descripción debe tener al menos 5 caracteres"),
  categoria_id: z.string().uuid("ID de categoría inválido"),
  prioridad_id: z.string().uuid("ID de prioridad inválido"),
  estado_id: z.string().uuid("ID de estado inválido"),
  aplicacion_id: z.string().uuid("ID de aplicación inválido").nullable().optional()
});

// 2. Update Ticket Schema
export const updateTicketSchema = z.object({
  prioridad_id: z.string().uuid("ID de prioridad inválido").optional(),
  estado_id: z.string().uuid("ID de estado inválido").optional(),
  agente_id: z.string().uuid("ID de agente inválido").nullable().optional(),
  aplicacion_id: z.string().uuid("ID de aplicación inválido").nullable().optional(),
  descripcion_edicion: z.string()
    .max(1000, "Las notas de edición no pueden superar los 1000 caracteres")
    .optional(),
  alimentar_kb: z.boolean().optional(),
  solucion_texto: z.string().optional()
});

// 3. Create Application Schema
export const createAppSchema = z.object({
  nombre: z.string()
    .min(2, "El nombre de la aplicación debe tener al menos 2 caracteres")
    .max(100, "El nombre no puede superar los 100 caracteres"),
  descripcion: z.string().optional(),
  slug: z.string()
    .min(2, "El slug debe tener al menos 2 caracteres")
    .max(50, "El slug no puede superar los 50 caracteres"),
  color: z.string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color debe ser un código hexadecimal válido (ej: #FF0000)")
    .optional(),
  icono: z.string().optional(),
  estado: z.enum(['activo', 'mantenimiento', 'inactivo'], {
    errorMap: () => ({ message: "Estado de aplicación inválido" })
  }).optional(),
  url_app: z.string().url("La URL de la aplicación no es válida").optional().or(z.literal("")).nullable()
});

// 4. Update Application State Schema
export const updateAppStateSchema = z.object({
  estado: z.enum(['activo', 'mantenimiento', 'inactivo'], {
    errorMap: () => ({ message: "Estado de aplicación inválido" })
  })
});

// 5. Create Chat Session Schema
export const createChatSessionSchema = z.object({
  cliente_id: z.string().uuid("ID de cliente inválido").nullable().optional(),
  nombre_cliente: z.string().min(1, "El nombre es obligatorio").max(100).optional(),
  correo_invitado: z.string().email("Correo electrónico inválido").nullable().optional().or(z.literal("")),
  nombre_invitado: z.string().min(1, "El nombre del invitado es obligatorio").nullable().optional().or(z.literal("")),
  producto_interes: z.string().optional()
});

// 6. Create Chat Message Schema
export const createChatMessageSchema = z.object({
  sesion_id: z.string().uuid("ID de sesión inválido"),
  contenido: z.string().min(1, "El contenido del mensaje no puede estar vacío"),
  rol_remitente: z.enum(['client', 'agent', 'cliente', 'agente', 'sistema', 'system'], {
    errorMap: () => ({ message: "Rol de remitente inválido" })
  })
});

// 7. Update Chat Session Schema
export const updateChatSessionSchema = z.object({
  estado: z.enum(['abierto', 'atendido', 'cerrado', 'active', 'closed'], {
    errorMap: () => ({ message: "Estado de sesión inválido" })
  }).optional(),
  agente_id: z.string().uuid("ID de agente inválido").nullable().optional(),
  leido_agente: z.boolean().optional(),
  leido_cliente: z.boolean().optional()
});

export const createCommentSchema = z.object({
  mensaje: z.string().min(1, "El comentario no puede estar vacío"),
  es_interno: z.boolean().optional(),
  adjuntos: z.array(z.string()).optional()
});

export const createKBArticleSchema = z.object({
  titulo: z.string()
    .min(1, "El título es obligatorio")
    .max(200, "El título no puede superar los 200 caracteres"),
  contenido: z.string().min(1, "El contenido es obligatorio"),
  resumen: z.string().optional().nullable(),
  categoria_id: z.string().uuid("ID de categoría inválido").nullable().optional(),
  publicado: z.boolean().optional(),
  etiquetas: z.array(z.string()).optional()
});

// 10. Create Knowledge Base (Base de conocimiento) Schema
export const createKBBaseSchema = z.object({
  nombre: z.string()
    .min(3, "El nombre de la base de conocimientos debe tener al menos 3 caracteres")
    .max(150, "El nombre no puede superar los 150 caracteres"),
  descripcion: z.string().optional()
});

export const updateKBBaseSchema = z.object({
  nombre: z.string()
    .min(3, "El nombre de la base de conocimientos debe tener al menos 3 caracteres")
    .max(150, "El nombre no puede superar los 150 caracteres")
    .optional(),
  descripcion: z.string().optional(),
  autoservicio_activo: z.boolean().optional()
});

// 11. Create Knowledge Document Schema
export const createKBDocSchema = z.object({
  nombre: z.string()
    .min(1, "El nombre del documento es obligatorio")
    .max(200, "El nombre no puede superar los 200 caracteres"),
  fileType: z.string().min(1, "El tipo de archivo es obligatorio"),
  fileUrl: z.string().url("La URL del archivo no es válida").optional().or(z.literal("")).nullable(),
  fileSize: z.number().int().positive().optional().nullable(),
  textContent: z.string().min(5, "El contenido de texto debe tener al menos 5 caracteres"),
  aplicacion_id: z.string().uuid("ID de aplicación inválido").optional().nullable()
});

// 12. Knowledge RAG Search Query Schema
export const kbSearchQuerySchema = z.object({
  knowledgeBaseId: z.string().uuid("ID de la base de conocimientos inválido").optional(),
  question: z.string().min(3, "La pregunta debe tener al menos 3 caracteres"),
  confidenceThreshold: z.number().min(0).max(1).optional(),
  aplicacion_id: z.string().uuid("ID de aplicación inválido").optional().nullable(),
  chat_session_id: z.string().uuid("ID de sesión de chat inválido").optional().nullable(),
  client_message_id: z.string().uuid("ID de mensaje de cliente inválido").optional().nullable()
});

