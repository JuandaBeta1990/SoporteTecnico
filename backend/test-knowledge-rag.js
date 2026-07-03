import { globalSupabase } from "./db/client.js";
import dotenv from "dotenv";

dotenv.config();

const API_URL = "http://localhost:5000";

async function login(email, password) {
  const { data, error } = await globalSupabase.auth.signInWithPassword({
    email,
    password
  });
  if (error) throw new Error(`Login fallido para ${email}: ${error.message}`);
  return data.session.access_token;
}

async function runTests() {
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN DE BASE DE CONOCIMIENTOS (RAG)...");
  console.log("=====================================================================");

  let agentToken;
  try {
    agentToken = await login("agente@correo.com", "password123");
    console.log("🟢 Autenticado como Agente");
  } catch (err) {
    console.error("🔴 Error de autenticación inicial:", err.message);
    console.log("Asegúrate de que la base de datos esté activa y con los usuarios semilla creados.");
    process.exit(1);
  }

  const headers = {
    "Authorization": `Bearer ${agentToken}`,
    "Content-Type": "application/json"
  };

  let testBaseId = null;

  // 1. POST /api/knowledge/bases (Crear base de conocimiento)
  console.log("\n1. Creando Base de Conocimiento de Prueba...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: `Base de Prueba ${Math.floor(Math.random() * 10000)}`,
        descripcion: "Base de conocimientos de integración para pruebas RAG"
      })
    });

    console.log(`Status: ${res.status}`);
    const data = await res.json();
    if (res.ok) {
      testBaseId = data.id;
      console.log(`🟢 Base creada con ID: ${testBaseId}`);
    } else {
      console.log("🔴 Error:", JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  if (!testBaseId) {
    console.error("❌ No se pudo continuar con las pruebas debido a que no se pudo registrar la base.");
    process.exit(1);
  }

  // 2. GET /api/knowledge/bases (Obtener bases de conocimiento)
  console.log("\n2. Listando Bases de Conocimiento...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases`, { headers });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Bases encontradas: ${data.length}`);
    console.log(data.map(b => `- ${b.nombre} (ID: ${b.id})`).join("\n"));
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  // 2b. Fetch applications to test product association
  let testAppId = null;
  try {
    const res = await fetch(`${API_URL}/api/aplicaciones`, { headers });
    if (res.ok) {
      const apps = await res.json();
      if (apps && apps.length > 0) {
        testAppId = apps[0].id;
        console.log(`🟢 Encontrada aplicación para prueba de asociación: ${apps[0].nombre} (ID: ${testAppId})`);
      }
    }
  } catch (err) {
    console.error("🔴 Error obteniendo aplicaciones:", err.message);
  }

  // 3. POST /api/knowledge/bases/:id/documents (Ingesta de documento de prueba)
  console.log("\n3. Cargando e Ingestando Documento de Conocimiento (Procesamiento asíncrono)...");
  let testDocId = null;
  try {
    const textContent = `
    POLÍTICA DE SOPORTE Simplificalo.AI - SOP-100:
    Las conexiones VPN para la intranet corporativa deben realizarse exclusivamente utilizando el cliente FortiClient.
    El puerto de conexión predeterminado para el servidor de VPN es el puerto 8443.
    Las contraseñas de red corporativas expiran automáticamente cada 90 días calendario.
    Si el usuario experimenta problemas de red locales (ej. Wi-Fi doméstico), debe reiniciar su módem antes de contactar a soporte técnico.
    Si un ticket de VPN no se puede resolver en menos de 2 horas hábiles, se escalará inmediatamente al equipo de Infraestructura de Redes (Nivel 3).
    `;

    const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}/documents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: "Politica_VPN_SOP-100.txt",
        fileType: "text/plain",
        fileSize: textContent.length,
        textContent: textContent,
        aplicacion_id: testAppId
      })
    });

    console.log(`Status: ${res.status}`);
    const data = await res.json();
    if (res.ok) {
      testDocId = data.id;
      console.log(`🟢 Documento registrado en base de datos. Estado inicial: ${data.status}`);
      console.log(`Procesando chunks semánticos y embeddings en segundo plano...`);
    } else {
      console.log("🔴 Error:", JSON.stringify(data, null, 2));
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  // Esperar unos segundos para permitir que el procesamiento en segundo plano (chunks + embeddings) finalice
  console.log("\n⏳ Esperando 6 segundos para dar tiempo a la generación de embeddings en segundo plano...");
  await new Promise(resolve => setTimeout(resolve, 6000));

  // 4. GET /api/knowledge/bases/:id/documents (Verificar estado del documento)
  if (testDocId) {
    console.log("\n4. Verificando estado del documento procesado...");
    try {
      const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}/documents`, { headers });
      console.log(`Status: ${res.status}`);
      const data = await res.json();
      const doc = data.find(d => d.id === testDocId);
      if (doc) {
        console.log(`🟢 Estado final: ${doc.status}`);
        console.log(`   Asociación de Producto (aplicacion_id): ${doc.aplicacion_id}`);
        console.log(`   Chunks creados: ${doc.chunks_count}`);
        if (doc.status === "error") {
          console.log(`   ❌ Mensaje de error: ${doc.error_message}`);
        }
      } else {
        console.log("🔴 El documento registrado no se encontró en la lista.");
      }
    } catch (err) {
      console.error("🔴 Error de red:", err.message);
    }
  }

  // 5. POST /api/knowledge/search (Query semántica + RAG)
  console.log("\n5. Realizando consulta semántica (RAG) sobre el contexto VPN...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        knowledgeBaseId: testBaseId,
        question: "¿Qué cliente de VPN se debe usar y a qué puerto nos conectamos?",
        confidenceThreshold: 0.5 // Umbral bajo para pruebas
      })
    });

    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("\nRespuesta RAG:");
    console.log(data.answer);
    console.log("\nFuentes citadas:");
    console.log(JSON.stringify(data.sources, null, 2));
    if (data.escalate) {
      console.log("⚠️ ESCALAMIENTO ACTIVO: La confianza fue baja o no se hallaron fuentes.");
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  // 6. DELETE /api/knowledge/bases/:id (Limpiar base de prueba)
  console.log("\n6. Limpiando Base de Conocimiento de Prueba...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}`, {
      method: "DELETE",
      headers
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("Limpieza:", JSON.stringify(data));
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  console.log("\n=====================================================================");
  console.log("🏁 PRUEBAS DE INTEGRACIÓN FINALIZADAS.");
}

runTests();
