import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createScopedClient, adminSupabase } from "./db/client.js";
import { getPerfilById } from "./db/perfiles.js";
import { getTicketsByCliente, createTicket, getAllTickets, getTicketById } from "./db/tickets.js";
import { getCategorias } from "./db/categorias.js";
import { getPrioridades } from "./db/prioridades.js";
import { getEstados } from "./db/estados.js";
import { runDiagnostic } from "./db/test-connection.js";
import {
  createSesionChat,
  getSesionesActivas,
  getMensajesBySesion,
  sendMensajeChat,
  updateSesionChat
} from "./db/chat.js";
import { getComentariosByTicket, createComentario } from "./db/comentarios.js";
import { getHistorialByTicket, registrarHistorial } from "./db/historial.js";
import { getAplicaciones, getAplicacionesByEstado, createAplicacion, updateEstadoAplicacion } from "./db/aplicaciones.js";
import { getArticulosPublicados, getArticuloById, createArticulo } from "./db/kb.js";
import {
  getKnowledgeBases,
  createKnowledgeBase,
  deleteKnowledgeBase,
  getDocuments,
  createDocument,
  deleteDocument,
  queryWithContext
} from "./db/knowledge.js";
import { enqueueDocumentProcessing } from "./db/queue.js";
import { globalRateLimiter, sensitiveActionRateLimiter } from "./middleware/rateLimit.js";
import {
  validateBody,
  createTicketSchema,
  updateTicketSchema,
  createAppSchema,
  updateAppStateSchema,
  createChatSessionSchema,
  createChatMessageSchema,
  updateChatSessionSchema,
  createCommentSchema,
  createKBArticleSchema,
  createKBBaseSchema,
  updateKBBaseSchema,
  createKBDocSchema,
  kbSearchQuerySchema
} from "./middleware/validation.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;


// Enable CORS for frontend requests
app.use(cors({
  origin: function (origin, callback) {
    // Permitir solicitudes sin origen (como apps de celular, curl, postman)
    if (!origin) return callback(null, true);

    // En desarrollo, permitimos cualquier origen local para evitar bloqueos por localhost/127.0.0.1 o IPs de red local
    if (
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:") ||
      origin.startsWith("http://192.168.") ||
      origin.startsWith("http://10.") ||
      origin.startsWith("http://172.")
    ) {
      return callback(null, true);
    }

    const allowedOrigins = ["http://localhost:4321", "http://127.0.0.1:4321"];
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error("No permitido por CORS"));
    }
  },
  credentials: true
}));

app.use(express.json());
app.use(globalRateLimiter);

// Authentication Middleware
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Acceso denegado. No se proporcionó el token Bearer." });
  }

  const token = authHeader.split(" ")[1];
  
  // Initialize scoped Supabase client with the user's JWT token
  const userSupabase = createScopedClient(token);

  try {
    const { data: { user }, error } = await userSupabase.auth.getUser();
    if (error || !user) {
      return res.status(401).json({ error: "Token de acceso inválido o expirado." });
    }

    // Attach user and the scoped client to request object
    req.user = user;
    req.supabase = userSupabase;
    next();
  } catch (err) {
    console.error("Auth Middleware Error:", err);
    return res.status(401).json({ error: "Ocurrió un error validando la sesión." });
  }
}

// Root Route / Health check
app.get("/api/health", async (req, res) => {
  res.json({ status: "ok", message: "Servidor Backend de Soporte Técnico Simplificalo" });
});

// GET /api/test-db - Diagnostic endpoint for DB connections
app.get("/api/test-db", async (req, res) => {
  const diagnostic = await runDiagnostic();
  if (diagnostic.connected) {
    res.json({ status: "healthy", data: diagnostic });
  } else {
    res.status(502).json({ status: "unhealthy", data: diagnostic });
  }
});

// GET /api/perfiles/me - Fetch user profile & role
app.get("/api/perfiles/me", requireAuth, async (req, res) => {
  try {
    const data = await getPerfilById(req.supabase, req.user.id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/tickets - Fetch tickets for authenticated client or all for agent/admin
app.get("/api/tickets", requireAuth, async (req, res) => {
  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    let data;
    if (perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol)) {
      data = await getAllTickets(adminSupabase);
    } else {
      data = await getTicketsByCliente(req.supabase, req.user.id);
    }
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/tickets/:id - Fetch single ticket detail
app.get("/api/tickets/:id", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    const isAgent = !!(perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol));
    const data = await getTicketById(isAgent ? adminSupabase : req.supabase, id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tickets - Insert new ticket
app.post("/api/tickets", requireAuth, sensitiveActionRateLimiter, validateBody(createTicketSchema), async (req, res) => {
  const { titulo, descripcion, categoria_id, prioridad_id, estado_id, aplicacion_id } = req.body;

  try {
    const ticket = await createTicket(req.supabase, {
      titulo,
      descripcion,
      cliente_id: req.user.id,
      categoria_id,
      prioridad_id,
      estado_id,
      aplicacion_id
    });
    res.status(201).json(ticket);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/tickets/:id - Update ticket details (Agent/Admin only)
app.patch("/api/tickets/:id", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(updateTicketSchema), async (req, res) => {
  const { id } = req.params;
  const { prioridad_id, estado_id, agente_id, aplicacion_id, descripcion_edicion } = req.body;

  try {
    // 1. Get current ticket to log changes in history
    const oldTicket = await getTicketById(adminSupabase, id);
    if (!oldTicket) {
      return res.status(404).json({ error: "Ticket no encontrado." });
    }

    const updates = {};
    if (prioridad_id !== undefined) updates.prioridad_id = prioridad_id;
    if (estado_id !== undefined) updates.estado_id = estado_id;
    if (agente_id !== undefined) updates.agente_id = agente_id;
    if (aplicacion_id !== undefined) updates.aplicacion_id = aplicacion_id;
    updates.fecha_actualizacion = new Date().toISOString();

    const { alimentar_kb, solucion_texto } = req.body;
    let triggerIngestion = false;

    if (estado_id !== undefined) {
      const { data: estadoInfo } = await adminSupabase
        .from("estados")
        .select("es_final")
        .eq("id", estado_id)
        .single();
      
      if (estadoInfo && estadoInfo.es_final) {
        updates.fecha_resolucion = new Date().toISOString();
      } else {
        updates.fecha_resolucion = null;
      }

      // Validar condiciones si se desea alimentar la base de conocimientos
      if (alimentar_kb) {
        if (!solucion_texto || solucion_texto.trim().length < 15) {
          return res.status(400).json({ error: "Para alimentar la base de conocimientos, se requiere ingresar una solución de al menos 15 caracteres (control de calidad)." });
        }
        if (!estadoInfo || !estadoInfo.es_final) {
          return res.status(400).json({ error: "Solo se puede alimentar la base de conocimientos cuando el ticket está en un estado resuelto/cerrado." });
        }
        triggerIngestion = true;
      }
    } else if (alimentar_kb) {
      // Si no se cambia el estado, pero alimentar_kb es true, verificar que el ticket ya esté en estado final
      const { data: currentEstado } = await adminSupabase
        .from("estados")
        .select("es_final")
        .eq("id", oldTicket.estado_id)
        .single();
      
      if (!currentEstado || !currentEstado.es_final) {
        return res.status(400).json({ error: "Solo se puede alimentar la base de conocimientos cuando el ticket está en un estado resuelto/cerrado." });
      }
      if (!solucion_texto || solucion_texto.trim().length < 15) {
        return res.status(400).json({ error: "Para alimentar la base de conocimientos, se requiere ingresar una solución de al menos 15 caracteres (control de calidad)." });
      }
      triggerIngestion = true;
    }

    // 2. Perform update
    const { data: updatedTicket, error } = await adminSupabase
      .from("tickets")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;

    // 2.5 Ingestar solución en la Base de Conocimientos si aplica
    if (triggerIngestion) {
      try {
        const bases = await getKnowledgeBases(adminSupabase);
        if (bases && bases.length > 0) {
          const kbId = bases[0].id;
          const appProduct_id = updates.aplicacion_id !== undefined ? updates.aplicacion_id : oldTicket.aplicacion_id;
          
          const { data: newDoc, error: docErr } = await adminSupabase
            .from("knowledge_documents")
            .insert({
              knowledge_base_id: kbId,
              nombre: `Ticket #${oldTicket.numero_ticket || oldTicket.id.substring(0,8)} - ${oldTicket.titulo}`,
              file_type: "texto",
              tipo_fuente: "ticket_resuelto",
              aplicacion_id: appProduct_id,
              status: "pending"
            })
            .select()
            .single();

          if (docErr) throw docErr;

          const formattedContent = `TÍTULO DEL TICKET: ${oldTicket.titulo}\nINCIDENTE REPORTADO: ${oldTicket.descripcion}\nSOLUCIÓN APLICADA: ${solucion_texto}`;
          
          // Encolar procesamiento asíncrono en segundo plano
          await enqueueDocumentProcessing(newDoc.id, formattedContent);
          console.log(`🟢 Ingesta automática encolada exitosamente para el ticket: ${id}`);
        }
      } catch (ingestErr) {
        console.error("⚠️ Error durante la ingesta automática de solución de ticket a KB:", ingestErr.message);
      }
    }

    // 3. Log history events
    const historyLogs = [];
    if (prioridad_id !== undefined && oldTicket.prioridad_id !== prioridad_id) {
      historyLogs.push({
        ticket_id: id,
        usuario_id: req.user.id,
        tipo_cambio: "clasificacion",
        campo_modificado: "prioridad_id",
        valor_anterior: oldTicket.prioridad_id ? String(oldTicket.prioridad_id) : null,
        valor_nuevo: String(prioridad_id),
        descripcion: descripcion_edicion || "Cambio de prioridad"
      });
    }
    if (estado_id !== undefined && oldTicket.estado_id !== estado_id) {
      historyLogs.push({
        ticket_id: id,
        usuario_id: req.user.id,
        tipo_cambio: "estado",
        campo_modificado: "estado_id",
        valor_anterior: oldTicket.estado_id ? String(oldTicket.estado_id) : null,
        valor_nuevo: String(estado_id),
        descripcion: descripcion_edicion || "Cambio de estado"
      });
    }
    if (agente_id !== undefined && oldTicket.agente_id !== agente_id) {
      historyLogs.push({
        ticket_id: id,
        usuario_id: req.user.id,
        tipo_cambio: "asignacion",
        campo_modificado: "agente_id",
        valor_anterior: oldTicket.agente_id ? String(oldTicket.agente_id) : null,
        valor_nuevo: String(agente_id),
        descripcion: "Asignación de responsable"
      });
    }

    if (historyLogs.length > 0) {
      await adminSupabase.from("historial_tickets").insert(historyLogs);
    }

    res.json(updatedTicket);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/dashboard-stats - Fetch consolidated dashboard stats (Agent/Admin only)
app.get("/api/admin/dashboard-stats", requireAuth, requireAgent, async (req, res) => {
  try {
    const { data: tickets, error: ticketsErr } = await adminSupabase
      .from("tickets")
      .select(`
        id,
        fecha_creacion,
        estado_id,
        prioridad_id,
        aplicacion_id
      `);

    if (ticketsErr) throw ticketsErr;

    const { data: estados } = await adminSupabase.from("estados").select("id, nombre_estado");
    const { data: prioridades } = await adminSupabase.from("prioridades").select("id, nivel");
    const { data: apps } = await adminSupabase.from("aplicaciones").select("id, nombre");

    const estadosMap = {};
    estados?.forEach(e => estadosMap[e.id] = e.nombre_estado);

    const prioritiesMap = {};
    prioridades?.forEach(p => prioritiesMap[p.id] = p.nivel);

    const appsMap = {};
    apps?.forEach(a => appsMap[a.id] = a.nombre);

    let openCount = 0;
    let pendingCount = 0;
    let resolvedCount = 0;
    let criticalCount = 0;

    const priorityDist = {};
    const appDist = {};

    prioridades?.forEach(p => { priorityDist[p.nivel] = 0; });
    apps?.forEach(a => { appDist[a.nombre] = 0; });

    const trend = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      trend[dateStr] = 0;
    }

    tickets?.forEach(t => {
      const estadoNombre = estadosMap[t.estado_id] || "";
      const prioritarioNivel = prioritiesMap[t.prioridad_id] || "Sin clasificar";
      const appNombre = appsMap[t.aplicacion_id] || "General / Otra";

      if (estadoNombre.toLowerCase() === "nuevo" || estadoNombre.toLowerCase() === "abierto") {
        openCount++;
      } else if (estadoNombre.toLowerCase() === "pendiente" || estadoNombre.toLowerCase() === "esperando respuesta") {
        pendingCount++;
      } else if (estadoNombre.toLowerCase() === "resuelto" || estadoNombre.toLowerCase() === "cerrado") {
        resolvedCount++;
      }

      if (prioritarioNivel.toLowerCase() === "crítica" || prioritarioNivel.toLowerCase() === "critica") {
        criticalCount++;
      }

      if (prioritarioNivel !== "Sin clasificar") {
        priorityDist[prioritarioNivel] = (priorityDist[prioritarioNivel] || 0) + 1;
      }
      if (t.aplicacion_id && appDist[appNombre] !== undefined) {
        appDist[appNombre] = (appDist[appNombre] || 0) + 1;
      }

      const createdDateStr = new Date(t.fecha_creacion).toISOString().split("T")[0];
      if (trend[createdDateStr] !== undefined) {
        trend[createdDateStr]++;
      }
    });

    res.json({
      kpis: {
        open: openCount,
        pending: pendingCount,
        resolved: resolvedCount,
        critical: criticalCount
      },
      priorityDistribution: priorityDist,
      appDistribution: appDist,
      trend: trend
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// GET /api/categorias - Fetch categories
app.get("/api/categorias", requireAuth, async (req, res) => {
  try {
    const data = await getCategorias(req.supabase);
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/prioridades - Fetch priority levels
app.get("/api/prioridades", requireAuth, async (req, res) => {
  try {
    const data = await getPrioridades(req.supabase);
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/estados - Fetch status levels
app.get("/api/estados", requireAuth, async (req, res) => {
  try {
    const data = await getEstados(req.supabase);
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// CHATS EN VIVO ENDPOINTS
// ============================================================

// Optional Authentication Middleware for Client-facing Chat
async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.split(" ")[1];
    const userSupabase = createScopedClient(token);
    try {
      const { data: { user }, error } = await userSupabase.auth.getUser();
      if (!error && user) {
        req.user = user;
        req.supabase = userSupabase;
      }
    } catch (err) {
      // Ignorar error de auth y seguir como anónimo
    }
  }
  
  if (!req.supabase) {
    req.supabase = adminSupabase;
  }
  next();
}

// Require Agent Role Middleware
async function requireAgent(req, res, next) {
  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    if (!perfil || !perfil.roles || !["agente", "administrador"].includes(perfil.roles.nombre_rol)) {
      return res.status(403).json({ error: "Acceso denegado. Se requieren permisos de agente o administrador." });
    }
    req.perfil = perfil;
    next();
  } catch (err) {
    console.error("RequireAgent Middleware Error:", err);
    return res.status(500).json({ error: "Error validando perfil de agente." });
  }
}

// POST /api/chats/sesiones - Create new chat session (Public or Auth)
app.post("/api/chats/sesiones", optionalAuth, sensitiveActionRateLimiter, validateBody(createChatSessionSchema), async (req, res) => {
  const { nombre_cliente } = req.body;
  try {
    let guestClienteId = null;
    if (!req.user && nombre_cliente) {
      let parsedName = nombre_cliente;
      let phoneParsed = null;

      // Extract metadata from formatted guest name
      const compMatch = parsedName.match(/\[([^\]]+)\]/);
      if (compMatch) {
        parsedName = parsedName.replace(/\[[^\]]+\]/, '').trim();
      }
      const phMatch = parsedName.match(/\(([^)]+)\)/);
      if (phMatch) {
        phoneParsed = phMatch[1].trim();
        parsedName = parsedName.replace(/\([^)]+\)/, '').trim();
      }

      // Lookup by Phone
      if (phoneParsed) {
        const { data: profs } = await adminSupabase
          .from("perfiles")
          .select("id")
          .eq("telefono", phoneParsed)
          .limit(1);
        if (profs && profs.length > 0) {
          guestClienteId = profs[0].id;
        }
      }

      // Lookup by Name (case-insensitive)
      if (!guestClienteId && parsedName) {
        const { data: profs } = await adminSupabase
          .from("perfiles")
          .select("id")
          .ilike("nombre", parsedName)
          .limit(1);
        if (profs && profs.length > 0) {
          guestClienteId = profs[0].id;
        }
      }
    }

    const sesionData = {
      cliente_id: req.user ? req.user.id : guestClienteId,
      nombre_cliente: nombre_cliente || (req.user ? req.user.user_metadata?.nombre || req.user.email : "Cliente Anónimo")
    };
    const sesion = await createSesionChat(req.supabase, sesionData);
    res.status(201).json(sesion);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/chats/sesiones/:id/mensajes - Get messages for a session (Public or Auth)
app.get("/api/chats/sesiones/:id/mensajes", optionalAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const mensajes = await getMensajesBySesion(req.supabase, id);
    res.json(mensajes || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper para derivar y escalar sesión de chat a agente humano ante baja confianza del bot o fallos
async function escalateChatToHuman(sesion_id, contenido, maxSimilarity = null) {
  // 1. Registrar el mensaje de transición del bot para el cliente
  const botMsgData = {
    sesion_id,
    rol_remitente: 'sistema',
    contenido: "Lo siento, no he podido encontrar una respuesta con la confianza suficiente en mi base de conocimientos. Estoy derivando esta conversación a un agente humano de soporte técnico para que te asista directamente. Por favor, espera un momento...",
    remitente_id: null
  };
  await sendMensajeChat(adminSupabase, botMsgData);

  // 2. Desasignar agente y marcar como no leída por agentes para que se enrute al pool
  await updateSesionChat(adminSupabase, sesion_id, {
    agente_id: null,
    leido_agente: false,
    leido_cliente: false,
    fecha_actualizacion: new Date().toISOString()
  });

  // 3. Registrar el evento de escalamiento en la base de datos
  const { error: escError } = await adminSupabase
    .from("escalaciones_chat")
    .insert({
      sesion_id,
      pregunta_cliente: contenido,
      similitud_maxima: maxSimilarity
    });

  if (escError) {
    console.error("⚠️ Error al registrar evento de escalamiento en la BD:", escError.message);
  } else {
    console.log(`🟢 Chat escalado a humano y evento registrado en la sesión: ${sesion_id}`);
  }
}

// POST /api/chats/mensajes - Send a message in a session (Public or Auth)
app.post("/api/chats/mensajes", optionalAuth, sensitiveActionRateLimiter, validateBody(createChatMessageSchema), async (req, res) => {
  const { sesion_id, rol_remitente, contenido } = req.body;

  try {
    const msgData = {
      sesion_id,
      rol_remitente,
      contenido,
      remitente_id: req.user ? req.user.id : null
    };
    const mensaje = await sendMensajeChat(req.supabase, msgData);
    
    // Actualizar flags de la sesión
    const updates = {};
    const isClient = rol_remitente === 'client' || rol_remitente === 'cliente';
    if (isClient) {
      updates.leido_agente = false;
      updates.leido_cliente = true;
    } else {
      updates.leido_agente = true;
      updates.leido_cliente = false;
      updates.agente_id = req.user ? req.user.id : null;
      updates.estado = 'atendido';
    }
    updates.fecha_actualizacion = new Date().toISOString();
    
    await updateSesionChat(adminSupabase, sesion_id, updates);
    
    // Iniciar el flujo de auto-respuesta RAG en segundo plano si el remitente es cliente
    if (isClient) {
      (async () => {
        try {
          // Obtener la base de conocimiento por defecto
          const bases = await getKnowledgeBases(adminSupabase);
          if (bases && bases.length > 0) {
            const defaultBase = bases[0];
            
            // Check if Self-Service is active for this base (Acceptance Criteria #3)
            if (!defaultBase.autoservicio_activo) {
              console.log(`ℹ️ El modo Autoservicio no está activo para la base de conocimientos "${defaultBase.nombre}".`);
              return;
            }
            
            const kbId = defaultBase.id;
            
            // Realizar la consulta semántica con umbral de 0.7
            const ragResult = await queryWithContext(adminSupabase, kbId, contenido, 0.7);
            
            if (ragResult && !ragResult.escalate) {
              // Registrar la respuesta automática del bot ('sistema')
              const botMsgData = {
                sesion_id,
                rol_remitente: 'sistema',
                contenido: ragResult.answer,
                remitente_id: null
              };
              await sendMensajeChat(adminSupabase, botMsgData);
              
              // Marcar mensaje del bot como no leído para el cliente
              await updateSesionChat(adminSupabase, sesion_id, {
                leido_cliente: false,
                fecha_actualizacion: new Date().toISOString()
              });
              
              console.log(`🤖 Auto-respuesta RAG enviada con éxito en la sesión ${sesion_id}`);
            } else {
              console.log(`ℹ️ El motor RAG no encontró coincidencia de alta confianza (escalate: true) para el mensaje en sesión ${sesion_id}. Escalando...`);
              const maxSim = (ragResult && ragResult.sources && ragResult.sources.length > 0)
                ? ragResult.sources[0].similarity
                : null;
              await escalateChatToHuman(sesion_id, contenido, maxSim);
            }
          } else {
            console.log(`⚠️ No hay bases de conocimiento registradas para la auto-respuesta RAG. Escalando...`);
            await escalateChatToHuman(sesion_id, contenido, null);
          }
        } catch (botErr) {
          console.error(`❌ Error en el flujo en segundo plano de auto-respuesta RAG:`, botErr.message);
          // Si el RAG falla por cualquier error, escalamos como medida de contingencia
          try {
            await escalateChatToHuman(sesion_id, contenido, null);
          } catch (escErr) {
            console.error(`❌ Fallo crítico al intentar escalar tras error RAG:`, escErr.message);
          }
        }
      })();
    }
    
    res.status(201).json(mensaje);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/chats/sesiones - Get all active sessions (Agent only)
app.get("/api/chats/sesiones", requireAuth, requireAgent, async (req, res) => {
  try {
    const sesiones = await getSesionesActivas(adminSupabase);
    res.json(sesiones || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/chats/sesiones/:id - Update session status (Agent only)
app.put("/api/chats/sesiones/:id", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(updateChatSessionSchema), async (req, res) => {
  const { id } = req.params;
  const { estado, agente_id, leido_agente, leido_cliente } = req.body;
  try {
    const updates = {};
    if (estado !== undefined) updates.estado = estado;
    if (agente_id !== undefined) updates.agente_id = agente_id;
    if (leido_agente !== undefined) updates.leido_agente = leido_agente;
    if (leido_cliente !== undefined) updates.leido_cliente = leido_cliente;
    
    const sesion = await updateSesionChat(req.supabase, id, updates);
    res.json(sesion);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// COMENTARIOS ENDPOINTS
// ============================================================

// GET /api/tickets/:ticketId/comentarios - Get comments for a ticket
app.get("/api/tickets/:ticketId/comentarios", requireAuth, async (req, res) => {
  const { ticketId } = req.params;
  try {
    // Check user role to see if we include internal comments
    const perfil = await getPerfilById(req.supabase, req.user.id);
    const isAgent = !!(perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol));
    
    const comentarios = await getComentariosByTicket(isAgent ? adminSupabase : req.supabase, ticketId, isAgent);
    res.json(comentarios || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tickets/:ticketId/comentarios - Create comment
app.post("/api/tickets/:ticketId/comentarios", requireAuth, sensitiveActionRateLimiter, validateBody(createCommentSchema), async (req, res) => {
  const { ticketId } = req.params;
  const { mensaje, es_interno, adjuntos } = req.body;

  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    const isAgent = !!(perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol));
    let esInternoVal = (es_interno && isAgent) || false;

    const comentario = await createComentario(isAgent ? adminSupabase : req.supabase, {
      ticket_id: ticketId,
      usuario_id: req.user.id,
      mensaje,
      es_interno: esInternoVal,
      adjuntos
    });
    res.status(201).json(comentario);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// HISTORIAL ENDPOINTS
// ============================================================

// GET /api/tickets/:ticketId/historial - Get audit trail of ticket
app.get("/api/tickets/:ticketId/historial", requireAuth, async (req, res) => {
  const { ticketId } = req.params;
  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    const isAgent = !!(perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol));
    const historial = await getHistorialByTicket(isAgent ? adminSupabase : req.supabase, ticketId);
    res.json(historial || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tickets/:ticketId/historial - Register change history event manually
app.post("/api/tickets/:ticketId/historial", requireAuth, async (req, res) => {
  const { ticketId } = req.params;
  const { tipo_cambio, campo_modificado, valor_anterior, valor_nuevo, descripcion } = req.body;

  if (!tipo_cambio) {
    return res.status(400).json({ error: "El tipo de cambio es requerido." });
  }

  try {
    const perfil = await getPerfilById(req.supabase, req.user.id);
    const isAgent = !!(perfil && perfil.roles && ["agente", "administrador"].includes(perfil.roles.nombre_rol));
    const log = await registrarHistorial(isAgent ? adminSupabase : req.supabase, {
      ticket_id: ticketId,
      usuario_id: req.user.id,
      tipo_cambio,
      campo_modificado,
      valor_anterior,
      valor_nuevo,
      descripcion
    });
    res.status(201).json(log);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// APLICACIONES ENDPOINTS
// ============================================================

// GET /api/aplicaciones - Fetch applications
app.get("/api/aplicaciones", requireAuth, async (req, res) => {
  const { estado } = req.query;
  try {
    let data;
    if (estado) {
      data = await getAplicacionesByEstado(req.supabase, estado);
    } else {
      data = await getAplicaciones(req.supabase);
    }
    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/aplicaciones - Create application (Agent/Admin only)
app.post("/api/aplicaciones", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(createAppSchema), async (req, res) => {
  try {
    const app = await createAplicacion(adminSupabase, req.body);
    res.status(201).json(app);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/aplicaciones/:id - Edit application details (Agent/Admin only)
app.put("/api/aplicaciones/:id", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(createAppSchema), async (req, res) => {
  const { id } = req.params;
  const { nombre, descripcion, color, icono, estado, url_app } = req.body;
  try {
    const { data, error } = await adminSupabase
      .from("aplicaciones")
      .update({
        nombre,
        descripcion,
        color,
        icono,
        estado,
        url_app,
        fecha_actualizacion: new Date().toISOString()
      })
      .eq("id", id)
      .select();
    if (error) throw error;
    res.json(data[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/aplicaciones/:id/estado - Update application status (Agent/Admin only)
app.put("/api/aplicaciones/:id/estado", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(updateAppStateSchema), async (req, res) => {
  const { id } = req.params;
  const { estado } = req.body;

  try {
    const app = await updateEstadoAplicacion(adminSupabase, id, estado);
    res.json(app);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/aplicaciones/:id - Delete application (Agent/Admin only)
app.delete("/api/aplicaciones/:id", requireAuth, requireAgent, async (req, res) => {
  const { id } = req.params;
  try {
    const { error } = await adminSupabase
      .from("aplicaciones")
      .delete()
      .eq("id", id);
    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// KNOWLEDGE BASE (KB) ENDPOINTS
// ============================================================

// GET /api/kb/articulos - Get articles
app.get("/api/kb/articulos", optionalAuth, async (req, res) => {
  const { categoriaId } = req.query;
  try {
    const articulos = await getArticulosPublicados(req.supabase, categoriaId);
    res.json(articulos || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/kb/articulos/:id - Get single article detail (and increments views)
app.get("/api/kb/articulos/:id", optionalAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const articulo = await getArticuloById(req.supabase, id);
    res.json(articulo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/kb/articulos - Create article (Agent/Admin only)
app.post("/api/kb/articulos", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(createKBArticleSchema), async (req, res) => {
  const { titulo, contenido, resumen, categoria_id, publicado, etiquetas } = req.body;

  try {
    const articulo = await createArticulo(req.supabase, {
      titulo,
      contenido,
      resumen,
      categoria_id,
      autor_id: req.user.id,
      publicado,
      etiquetas
    });
    res.status(201).json(articulo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// MOTOR DE BASE DE CONOCIMIENTO (RAG / VECTORIAL) ENDPOINTS
// ============================================================

// GET /api/knowledge/bases - Get all knowledge bases
app.get("/api/knowledge/bases", requireAuth, async (req, res) => {
  try {
    const bases = await getKnowledgeBases(req.supabase);
    res.json(bases);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/knowledge/bases - Create new knowledge base (Agent/Admin only)
app.post("/api/knowledge/bases", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(createKBBaseSchema), async (req, res) => {
  const { nombre, descripcion } = req.body;
  try {
    const base = await createKnowledgeBase(req.supabase, nombre, descripcion);
    res.status(201).json(base);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/knowledge/bases/:id - Delete knowledge base (Agent/Admin only)
app.delete("/api/knowledge/bases/:id", requireAuth, requireAgent, sensitiveActionRateLimiter, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await deleteKnowledgeBase(req.supabase, id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/knowledge/bases/:id - Update knowledge base (Agent/Admin only)
app.patch("/api/knowledge/bases/:id", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(updateKBBaseSchema), async (req, res) => {
  const { id } = req.params;
  const { nombre, descripcion, autoservicio_activo } = req.body;
  try {
    const updates = {};
    if (nombre !== undefined) updates.nombre = nombre;
    if (descripcion !== undefined) updates.descripcion = descripcion;
    if (autoservicio_activo !== undefined) updates.autoservicio_activo = autoservicio_activo;
    updates.fecha_actualizacion = new Date().toISOString();

    const { data, error } = await req.supabase
      .from("knowledge_bases")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/knowledge/bases/:id/metrics - Get metrics for a knowledge base (Agent/Admin only)
app.get("/api/knowledge/bases/:id/metrics", requireAuth, requireAgent, async (req, res) => {
  const { id } = req.params;
  try {
    const { data: suggestions, error } = await req.supabase
      .from("copilot_suggestions")
      .select("estado")
      .eq("knowledge_base_id", id);

    if (error) throw error;

    const total = suggestions.length;
    const used = suggestions.filter(s => s.estado === 'used').length;
    const discarded = suggestions.filter(s => s.estado === 'discarded').length;
    const pending = suggestions.filter(s => s.estado === 'pending').length;
    const acceptanceRate = (used + discarded) > 0 ? (used / (used + discarded)) : 0;

    res.json({
      total,
      used,
      discarded,
      pending,
      acceptanceRate
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/knowledge/bases/:id/documents - Get all documents for a base
app.get("/api/knowledge/bases/:id/documents", requireAuth, async (req, res) => {
  const { id } = req.params;
  try {
    const docs = await getDocuments(req.supabase, id);
    res.json(docs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/knowledge/bases/:id/documents - Create and process document (Agent/Admin only)
app.post("/api/knowledge/bases/:id/documents", requireAuth, requireAgent, sensitiveActionRateLimiter, validateBody(createKBDocSchema), async (req, res) => {
  const { id } = req.params;
  const { nombre, fileType, fileUrl, fileSize, textContent, aplicacion_id } = req.body;
  try {
    // 1. Register document as pending in database
    const doc = await createDocument(req.supabase, {
      knowledgeBaseId: id,
      nombre,
      fileType,
      fileUrl,
      fileSize,
      aplicacionId: aplicacion_id
    });

    // 2. Enqueue document processing in background queue (BullMQ / Memory fallback)
    enqueueDocumentProcessing(doc.id, textContent)
      .then(() => {
        console.log(`[Server] Documento ${doc.id} encolado para procesamiento de embeddings.`);
      })
      .catch(err => {
        console.error(`[Server] Error encolando documento ${doc.id}:`, err.message);
      });

    // Return the created document reference immediately
    res.status(201).json(doc);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/knowledge/search - Query knowledge base using RAG semantic search
app.post("/api/knowledge/search", requireAuth, sensitiveActionRateLimiter, validateBody(kbSearchQuerySchema), async (req, res) => {
  const { knowledgeBaseId, question, confidenceThreshold, aplicacion_id, chat_session_id, client_message_id } = req.body;
  try {
    let kbId = knowledgeBaseId;
    if (!kbId) {
      const bases = await getKnowledgeBases(req.supabase);
      if (bases && bases.length > 0) {
        kbId = bases[0].id;
      } else {
        return res.status(404).json({ error: "No se encontró ninguna base de conocimientos disponible." });
      }
    }
    const threshold = confidenceThreshold !== undefined ? confidenceThreshold : 0.7;
    const result = await queryWithContext(req.supabase, kbId, question, threshold, aplicacion_id);

    // Registrar la sugerencia en la base de datos si es generada para un chat con clientes
    if (chat_session_id && client_message_id && !result.escalate && result.answer) {
      const { data: suggestion, error } = await req.supabase
        .from("copilot_suggestions")
        .insert({
          chat_session_id,
          client_message_id,
          sugerencia: result.answer,
          fuentes: result.sources,
          estado: 'pending',
          knowledge_base_id: kbId
        })
        .select()
        .single();

      if (!error && suggestion) {
        result.suggestion_id = suggestion.id;
      } else if (error) {
        console.error("⚠️ Error guardando sugerencia Copiloto:", error.message);
      }
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/copilot/suggestions/:id - Update status of AI suggestion (used/discarded) (Agent only)
app.patch("/api/copilot/suggestions/:id", requireAuth, requireAgent, async (req, res) => {
  const { id } = req.params;
  const { estado } = req.body;
  try {
    const { data, error } = await req.supabase
      .from("copilot_suggestions")
      .update({ estado })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`🚀 Servidor backend corriendo en http://localhost:${PORT}`);
});
