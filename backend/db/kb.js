/**
 * Módulo de base de datos para la base de conocimientos
 */

/**
 * Obtiene todos los artículos publicados.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} [categoriaId] - Filtra por categoría si se provee
 */
export async function getArticulosPublicados(supabase, categoriaId = null) {
  let query = supabase
    .from("articulos_kb")
    .select(`
      id,
      titulo,
      resumen,
      contenido,
      vistas,
      util_count,
      etiquetas,
      fecha_creacion,
      categorias (id, nombre_categoria),
      perfiles (nombre)
    `)
    .eq("publicado", true)
    .order("vistas", { ascending: false });

  if (categoriaId) {
    query = query.eq("categoria_id", categoriaId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Obtiene un artículo por ID (con contenido completo).
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {string} id
 */
export async function getArticuloById(supabase, id) {
  const { data, error } = await supabase
    .from("articulos_kb")
    .select(`
      *,
      categorias (id, nombre_categoria),
      perfiles (nombre)
    `)
    .eq("id", id)
    .single();

  if (error) throw error;

  // Incrementar vistas (best effort, no falla si no puede)
  await supabase
    .from("articulos_kb")
    .update({ vistas: (data.vistas || 0) + 1 })
    .eq("id", id);

  return data;
}

/**
 * Crea un nuevo artículo de KB.
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {object} articuloData
 */
export async function createArticulo(supabase, articuloData) {
  const { data, error } = await supabase
    .from("articulos_kb")
    .insert({
      titulo: articuloData.titulo,
      contenido: articuloData.contenido,
      resumen: articuloData.resumen || null,
      categoria_id: articuloData.categoria_id || null,
      autor_id: articuloData.autor_id,
      publicado: articuloData.publicado || false,
      etiquetas: articuloData.etiquetas || null
    })
    .select();

  if (error) throw error;
  return data[0];
}
