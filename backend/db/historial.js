/**
 * Módulo de base de datos para historial de tickets (auditoría)
 */

/**
 * Obtiene el historial completo de un ticket.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} ticketId
 */
export async function getHistorialByTicket(supabase, ticketId) {
  const { data, error } = await supabase
    .from("historial_tickets")
    .select(`
      id,
      tipo_cambio,
      campo_modificado,
      valor_anterior,
      valor_nuevo,
      descripcion,
      fecha_cambio,
      perfiles (id, nombre)
    `)
    .eq("ticket_id", ticketId)
    .order("fecha_cambio", { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Registra un evento de cambio en el historial.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} historialData
 */
export async function registrarHistorial(supabase, historialData) {
  const { data, error } = await supabase
    .from("historial_tickets")
    .insert({
      ticket_id: historialData.ticket_id,
      usuario_id: historialData.usuario_id,
      tipo_cambio: historialData.tipo_cambio,
      campo_modificado: historialData.campo_modificado || null,
      valor_anterior: historialData.valor_anterior || null,
      valor_nuevo: historialData.valor_nuevo || null,
      descripcion: historialData.descripcion || null
    })
    .select();

  if (error) throw error;
  return data[0];
}
