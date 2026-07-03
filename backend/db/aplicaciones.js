/**
 * Módulo de base de datos para aplicaciones/productos
 */

/**
 * Obtiene todas las aplicaciones activas.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 */
export async function getAplicaciones(supabase) {
  const { data, error } = await supabase
    .from("aplicaciones")
    .select("*")
    .order("nombre");

  if (error) throw error;
  return data || [];
}

/**
 * Obtiene solo las aplicaciones con un estado específico.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {'activo'|'mantenimiento'|'inactivo'} estado
 */
export async function getAplicacionesByEstado(supabase, estado = "activo") {
  const { data, error } = await supabase
    .from("aplicaciones")
    .select("*")
    .eq("estado", estado)
    .order("nombre");

  if (error) throw error;
  return data || [];
}

/**
 * Crea una nueva aplicación.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} appData
 */
export async function createAplicacion(supabase, appData) {
  const { data, error } = await supabase
    .from("aplicaciones")
    .insert(appData)
    .select();

  if (error) throw error;
  return data[0];
}

/**
 * Actualiza el estado de una aplicación.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} id
 * @param {'activo'|'mantenimiento'|'inactivo'} estado
 */
export async function updateEstadoAplicacion(supabase, id, estado) {
  const { data, error } = await supabase
    .from("aplicaciones")
    .update({ estado })
    .eq("id", id)
    .select();

  if (error) throw error;
  return data[0];
}
