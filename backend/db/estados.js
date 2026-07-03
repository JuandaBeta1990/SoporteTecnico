/**
 * Obtiene todos los estados posibles de un ticket.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @returns {Promise<Array<object>>} Lista de estados
 */
export async function getEstados(supabase) {
  const { data, error } = await supabase
    .from("estados")
    .select("*");

  if (error) {
    throw error;
  }
  return data || [];
}
