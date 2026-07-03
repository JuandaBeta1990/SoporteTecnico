/**
 * Obtiene todos los niveles de prioridad.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @returns {Promise<Array<object>>} Lista de prioridades
 */
export async function getPrioridades(supabase) {
  const { data, error } = await supabase
    .from("prioridades")
    .select("*");

  if (error) {
    throw error;
  }
  return data || [];
}
