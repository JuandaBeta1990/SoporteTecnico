import { globalSupabase } from "./db/client.js";

const usersToTest = [
  { email: "cliente@correo.com", password: "password123" },
  { email: "cliente.acme@correo.com", password: "password123" },
  { email: "cliente.tech@correo.com", password: "password123" },
  { email: "cliente.nuevo@correo.com", password: "password123" },
  { email: "agente@correo.com", password: "password123" },
  { email: "agente.sofia@correo.com", password: "password123" },
  { email: "agente.diego@correo.com", password: "password123" },
  { email: "agente.nuevo@correo.com", password: "password123" }
];

async function runTests() {
  console.log("⚡ INICIANDO DIAGNÓSTICO DE INICIO DE SESIÓN...");
  console.log("==================================================");

  for (const user of usersToTest) {
    process.stdout.write(`Probando login para: ${user.email.padEnd(30)} -> `);
    try {
      const { data, error } = await globalSupabase.auth.signInWithPassword({
        email: user.email,
        password: user.password
      });

      if (error) {
        console.log(`🔴 FALLÓ: ${error.message}`);
      } else {
        console.log(`🟢 ÉXITO (ID de Sesión: ${data.session ? "VÁLIDA" : "NULA"})`);
        // Cerrar sesión después de probar para no dejar sesiones abiertas en memoria
        await globalSupabase.auth.signOut();
      }
    } catch (err) {
      console.log(`🔴 ERROR INESPERADO: ${err.message || err}`);
    }
  }
  console.log("==================================================\n");
}

runTests();
