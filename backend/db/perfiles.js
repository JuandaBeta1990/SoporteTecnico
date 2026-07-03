/**
 * Obtiene el perfil de un usuario específico junto con el nombre de su rol.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Cliente de Supabase
 * @param {string} userId - ID del usuario a consultar
 * @returns {Promise<object>} Perfil del usuario
 */
export async function getPerfilById(supabase, userId) {
  const { data, error } = await supabase
    .from("perfiles")
    .select("nombre, rol_id, roles(nombre_rol)")
    .eq("id", userId)
    .single();

  if (error) {
    throw error;
  }
  return data;
}

/**
 * Obtiene todos los perfiles de la base de datos (útil para administradores y asignaciones).
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @returns {Promise<Array<object>>} Lista de perfiles
 */
export async function getAllPerfiles(supabase) {
  const { data, error } = await supabase
    .from("perfiles")
    .select("id, nombre, rol_id, roles(nombre_rol)")
    .order("nombre");

  if (error) {
    throw error;
  }
  return data || [];
}
