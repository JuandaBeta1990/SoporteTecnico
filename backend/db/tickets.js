/**
 * Helper para asociar en memoria perfiles (cliente y agente) a partir de los IDs de los tickets.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {Array<object>} tickets
 * @returns {Promise<Array<object>>} Tickets con objetos cliente y agente incorporados
 */
async function joinPerfilesInMemory(supabase, tickets) {
  if (!tickets || tickets.length === 0) return [];

  const profileIds = new Set();
  tickets.forEach(t => {
    if (t.cliente_id) profileIds.add(t.cliente_id);
    if (t.agente_id) profileIds.add(t.agente_id);
  });

  if (profileIds.size === 0) {
    return tickets.map(t => ({ ...t, cliente: null, agente: null }));
  }

  const { data: perfiles, error } = await supabase
    .from("perfiles")
    .select(`
      id,
      nombre,
      telefono,
      empresa,
      avatar_url,
      rol_id,
      roles (nombre_rol)
    `)
    .in("id", [...profileIds]);

  if (error) {
    // Retornar tickets sin perfiles si ocurre un error, en vez de reventar la consulta
    console.error("Error consultando perfiles para tickets:", error.message);
    return tickets.map(t => ({ ...t, cliente: null, agente: null }));
  }

  const perfilesMap = {};
  perfiles.forEach(p => {
    perfilesMap[p.id] = p;
  });

  return tickets.map(t => ({
    ...t,
    cliente: perfilesMap[t.cliente_id] || null,
    agente: perfilesMap[t.agente_id] || null
  }));
}

/**
 * Obtiene todos los tickets creados por un cliente específico.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @param {string} clienteId - ID del cliente
 * @returns {Promise<Array<object>>} Lista de tickets del cliente
 */
export async function getTicketsByCliente(supabase, clienteId) {
  const { data, error } = await supabase
    .from("tickets")
    .select(`
      id,
      titulo,
      descripcion,
      fecha_creacion,
      cliente_id,
      agente_id,
      categoria_id,
      prioridad_id,
      estado_id,
      aplicacion_id,
      categorias (id, nombre_categoria),
      estados (id, nombre_estado),
      prioridades (id, nivel)
    `)
    .eq("cliente_id", clienteId)
    .order("fecha_creacion", { ascending: false });

  if (error) {
    throw error;
  }
  return joinPerfilesInMemory(supabase, data || []);
}

/**
 * Obtiene todos los tickets del sistema (para administradores o agentes de soporte).
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @returns {Promise<Array<object>>} Lista de todos los tickets
 */
export async function getAllTickets(supabase) {
  const { data, error } = await supabase
    .from("tickets")
    .select(`
      id,
      titulo,
      descripcion,
      fecha_creacion,
      cliente_id,
      agente_id,
      categoria_id,
      prioridad_id,
      estado_id,
      aplicacion_id,
      categorias (id, nombre_categoria),
      estados (id, nombre_estado),
      prioridades (id, nivel)
    `)
    .order("fecha_creacion", { ascending: false });

  if (error) {
    throw error;
  }
  return joinPerfilesInMemory(supabase, data || []);
}

/**
 * Crea un nuevo ticket en el sistema.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @param {object} ticketData - Objeto con titulo, descripcion, cliente_id, categoria_id, prioridad_id, estado_id
 * @returns {Promise<object>} El ticket creado
 */
export async function createTicket(supabase, ticketData) {
  const { data, error } = await supabase
    .from("tickets")
    .insert({
      titulo: ticketData.titulo,
      descripcion: ticketData.descripcion,
      cliente_id: ticketData.cliente_id,
      categoria_id: ticketData.categoria_id,
      prioridad_id: ticketData.prioridad_id,
      estado_id: ticketData.estado_id,
      aplicacion_id: ticketData.aplicacion_id
    })
    .select();

  if (error) {
    throw error;
  }
  
  if (!data || data.length === 0) {
    throw new Error("No se pudo crear el ticket.");
  }
  
  return data[0];
}

/**
 * Obtiene un ticket por su ID.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} ticketId - ID del ticket
 * @returns {Promise<object>} Información detallada del ticket
 */
export async function getTicketById(supabase, ticketId) {
  const { data, error } = await supabase
    .from("tickets")
    .select(`
      id,
      titulo,
      descripcion,
      fecha_creacion,
      cliente_id,
      agente_id,
      categoria_id,
      prioridad_id,
      estado_id,
      aplicacion_id,
      categorias (id, nombre_categoria),
      estados (id, nombre_estado),
      prioridades (id, nivel)
    `)
    .eq("id", ticketId)
    .single();

  if (error) {
    throw error;
  }
  const joined = await joinPerfilesInMemory(supabase, [data]);
  return joined[0];
}
