/**
 * Obtiene todos los roles de usuario definidos en la base de datos.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @returns {Promise<Array<object>>} Lista de roles
 */
export async function getRoles(supabase) {
  const { data, error } = await supabase
    .from("roles")
    .select("*");

  if (error) {
    throw error;
  }
  return data || [];
}
