import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

export const supabaseUrl = process.env.SUPABASE_URL;
export const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey || supabaseUrl.includes("tu-proyecto") || supabaseAnonKey.includes("tu-anon-key-aqui")) {
  console.warn("⚠️ ADVERTENCIA: Las credenciales de Supabase en backend/.env no parecen estar configuradas o usan valores por defecto.");
}

// Cliente global por defecto
export const globalSupabase = createClient(supabaseUrl || "", supabaseAnonKey || "");

// Cliente administrativo (bypasses RLS)
export const adminSupabase = createClient(
  supabaseUrl || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

/**
 * Crea un cliente Supabase con el token JWT del usuario para respetar políticas RLS (Row Level Security).
 * @param {string} token - El token JWT del usuario (Bearer token)
 * @returns {import('@supabase/supabase-js').SupabaseClient}
 */
export function createScopedClient(token) {
  return createClient(supabaseUrl || "", supabaseAnonKey || "", {
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  });
}
