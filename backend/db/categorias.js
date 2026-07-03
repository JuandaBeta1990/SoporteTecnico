/**
 * Obtiene todas las categorías disponibles ordenadas por nombre.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @returns {Promise<Array<object>>} Lista de categorías
 */
export async function getCategorias(supabase) {
  const { data, error } = await supabase
    .from("categorias")
    .select("*")
    .order("nombre_categoria");

  if (error) {
    throw error;
  }
  return data || [];
}
