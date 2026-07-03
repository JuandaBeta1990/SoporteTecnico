import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("❌ Error: La variable de entorno DATABASE_URL no está configurada en backend/.env");
  console.error("Ejemplo: DATABASE_URL=postgresql://postgres:[PASSWORD]@db.wfkadaoipkusmdihumqp.supabase.co:5432/postgres");
  process.exit(1);
}

const pool = new Pool({
  connectionString: databaseUrl,
});

async function run() {
  const client = await pool.connect();
  try {
    // 1. Create control table if not exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        id serial PRIMARY KEY,
        name varchar(255) UNIQUE NOT NULL,
        executed_at timestamp with time zone DEFAULT now() NOT NULL
      );
    `);

    // 2. Scan migrations directory
    const migrationsDir = path.join(__dirname, 'migrations');
    if (!fs.existsSync(migrationsDir)) {
      console.log(`📁 Creando directorio de migraciones en ${migrationsDir}...`);
      fs.mkdirSync(migrationsDir, { recursive: true });
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort(); // Alphabetic sort (e.g. 0001, 0002)

    console.log(`🔍 Se encontraron ${files.length} archivo(s) de migración.`);

    // Get list of already executed migrations
    const { rows } = await client.query('SELECT name FROM public.schema_migrations');
    const executed = new Set(rows.map(r => r.name));

    for (const file of files) {
      if (executed.has(file)) {
        console.log(`⏭️  Migración ya ejecutada: ${file}`);
        continue;
      }

      console.log(`🚀 Ejecutando migración: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      // Start transaction
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO public.schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`🟢 Éxito al ejecutar: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`🔴 Error ejecutando migración ${file}:`, err.message);
        throw err;
      }
    }

    console.log("🏁 Proceso de migraciones finalizado correctamente.");
  } catch (err) {
    console.error("❌ Error durante la ejecución de migraciones:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
