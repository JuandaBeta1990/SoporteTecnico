/**
 * Módulo de base de datos para comentarios de tickets
 */

/**
 * Obtiene todos los comentarios de un ticket (sin los internos si es cliente).
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} ticketId
 * @param {boolean} incluirInternos - true solo para agentes/admin
 */
export async function getComentariosByTicket(supabase, ticketId, incluirInternos = false) {
  let query = supabase
    .from("comentarios")
    .select(`
      id,
      mensaje,
      es_interno,
      adjuntos,
      fecha_creacion,
      usuario_id
    `)
    .eq("ticket_id", ticketId)
    .order("fecha_creacion", { ascending: true });

  if (!incluirInternos) {
    query = query.eq("es_interno", false);
  }

  const { data: comentarios, error } = await query;
  if (error) throw error;
  if (!comentarios || comentarios.length === 0) return [];

  // Extraer IDs únicos de usuarios para consultar sus perfiles por separado
  const userIds = [...new Set(comentarios.map(c => c.usuario_id))];
  
  // Consultar perfiles por separado para evitar depender de una relación no registrada en la caché
  const { data: perfiles, error: perfError } = await supabase
    .from("perfiles")
    .select("id, nombre, rol_id, roles(nombre_rol)")
    .in("id", userIds);

  if (perfError) {
    // Si la consulta de perfiles falla (ej. por restricciones de RLS), retornamos comentarios sin perfiles
    return comentarios.map(c => ({
      ...c,
      perfiles: null
    }));
  }

  // Mapear perfiles por ID para búsqueda rápida
  const perfilesMap = {};
  perfiles.forEach(p => {
    perfilesMap[p.id] = p;
  });

  return comentarios.map(c => ({
    ...c,
    perfiles: perfilesMap[c.usuario_id] || null
  }));
}

/**
 * Crea un nuevo comentario en un ticket.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} comentarioData
 */
export async function createComentario(supabase, comentarioData) {
  const { data, error } = await supabase
    .from("comentarios")
    .insert({
      ticket_id: comentarioData.ticket_id,
      usuario_id: comentarioData.usuario_id,
      mensaje: comentarioData.mensaje,
      es_interno: comentarioData.es_interno || false,
      adjuntos: comentarioData.adjuntos || null
    })
    .select();

  if (error) throw error;
  return data[0];
}
