import { globalSupabase, supabaseUrl } from "./client.js";
import dotenv from "dotenv";

dotenv.config();

const TABLAS = [
  "roles",
  "perfiles",
  "categorias",
  "prioridades",
  "estados",
  "aplicaciones",
  "tickets",
  "comentarios",
  "historial_tickets",
  "satisfaccion_ticket",
  "articulos_kb",
  "incidentes_masivos",
  "sesiones_chat",
  "mensajes_chat",
  "notificaciones"
];

async function testTableConnection(tableName) {
  try {
    const { data, error } = await globalSupabase
      .from(tableName)
      .select("*")
      .limit(1);

    if (error) {
      return { success: false, error: error.message, code: error.code };
    }

    return { success: true, count: data ? data.length : 0 };
  } catch (err) {
    return { success: false, error: err.message || String(err) };
  }
}

export async function runDiagnostic() {
  console.log("\n==================================================");
  console.log("🔍 DIAGNÓSTICO DE CONEXIÓN — Supabase DB");
  console.log("==================================================");

  const url = supabaseUrl || process.env.SUPABASE_URL || "";
  const key  = process.env.SUPABASE_ANON_KEY || "";

  console.log(`URL   : ${url || "NO CONFIGURADA"}`);
  console.log(`KEY   : ${key ? key.slice(0, 20) + "..." : "NO CONFIGURADA"}`);
  console.log("--------------------------------------------------");

  const credencialesInvalidas =
    !url || !key ||
    url.includes("tu-proyecto") ||
    key.includes("TU_ANON_KEY");

  if (credencialesInvalidas) {
    console.error("❌ ERROR CRÍTICO: Configura SUPABASE_URL y SUPABASE_ANON_KEY en backend/.env");
    console.log("==================================================\n");
    return { connected: false, error: "Credenciales no configuradas", tables: {} };
  }

  const results = {};
  let allOk = true;
  let okCount = 0;

  for (const tabla of TABLAS) {
    process.stdout.write(`  Tabla '${tabla.padEnd(22)}' → `);
    const res = await testTableConnection(tabla);

    if (res.success) {
      console.log(`🟢 OK`);
      results[tabla] = { status: "OK", records: res.count };
      okCount++;
    } else {
      console.log(`🔴 ERROR: ${res.error}${res.code ? ` (${res.code})` : ""}`);
      results[tabla] = { status: "ERROR", message: res.error };
      allOk = false;
    }
  }

  console.log("--------------------------------------------------");
  console.log(`Resultado: ${okCount}/${TABLAS.length} tablas OK`);

  if (allOk) {
    console.log("🎉 CONEXIÓN EXITOSA — Todas las tablas responden correctamente.");
  } else {
    console.warn("⚠️  ADVERTENCIA — Algunas tablas fallaron.");
    console.warn("    → Verifica que ejecutaste schema.sql en el SQL Editor de Supabase.");
    console.warn("    → URL: https://supabase.com/dashboard/project/wfkadaoipkusmdihumqp/sql/new");
  }
  console.log("==================================================\n");

  return { connected: allOk, tablas_ok: okCount, total: TABLAS.length, tables: results };
}

// Ejecutar directamente si se llama con: node db/test-connection.js
const isMain = process.argv[1] &&
  (process.argv[1].endsWith("test-connection.js") ||
   import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/")));

if (isMain) {
  runDiagnostic();
}
