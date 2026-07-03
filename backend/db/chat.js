/**
 * Módulo de base de datos para sesiones y mensajes de chat en vivo
 */

/**
 * Crea una nueva sesión de chat.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} sesionData - { cliente_id?, nombre_cliente? }
 */
export async function createSesionChat(supabase, sesionData) {
  const { data, error } = await supabase
    .from("sesiones_chat")
    .insert({
      cliente_id: sesionData.cliente_id || null,
      nombre_cliente: sesionData.nombre_cliente || "Cliente Anónimo",
      estado: "abierto"
    })
    .select();

  if (error) throw error;
  return data[0];
}

/**
 * Obtiene todas las sesiones de chat activas (para agentes).
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 */
export async function getSesionesActivas(supabase) {
  const { data, error } = await supabase
    .from("sesiones_chat")
    .select(`
      id,
      cliente_id,
      nombre_cliente,
      estado,
      leido_agente,
      fecha_creacion,
      fecha_actualizacion,
      perfiles!sesiones_chat_cliente_id_fkey (id, nombre, telefono, empresa, avatar_url),
      agente:perfiles!sesiones_chat_agente_id_fkey (nombre)
    `)
    .neq("estado", "cerrado")
    .order("fecha_actualizacion", { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Obtiene los mensajes de una sesión de chat.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} sesionId
 */
export async function getMensajesBySesion(supabase, sesionId) {
  const { data, error } = await supabase
    .from("mensajes_chat")
    .select(`
      id,
      contenido,
      rol_remitente,
      adjuntos,
      fecha_envio,
      perfiles (nombre)
    `)
    .eq("sesion_id", sesionId)
    .order("fecha_envio", { ascending: true });

  if (error) throw error;
  return data || [];
}

/**
 * Envía un mensaje en una sesión de chat.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} msgData - { sesion_id, remitente_id?, rol_remitente, contenido }
 */
export async function sendMensajeChat(supabase, msgData) {
  const { data, error } = await supabase
    .from("mensajes_chat")
    .insert({
      sesion_id: msgData.sesion_id,
      remitente_id: msgData.remitente_id || null,
      rol_remitente: msgData.rol_remitente,
      contenido: msgData.contenido,
      adjuntos: msgData.adjuntos || null
    })
    .select();

  if (error) throw error;
  return data[0];
}

/**
 * Actualiza el estado de una sesión de chat.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} sesionId
 * @param {object} updates - { estado?, agente_id?, leido_agente?, leido_cliente? }
 */
export async function updateSesionChat(supabase, sesionId, updates) {
  const { data, error } = await supabase
    .from("sesiones_chat")
    .update(updates)
    .eq("id", sesionId)
    .select();

  if (error) throw error;
  return data[0];
}
