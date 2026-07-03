import { globalSupabase } from "./db/client.js";
import dotenv from "dotenv";

dotenv.config();

const API_URL = "http://localhost:5000";

async function login(email, password) {
  const { data, error } = await globalSupabase.auth.signInWithPassword({
    email,
    password
  });
  if (error) throw new Error(`Login failed for ${email}: ${error.message}`);
  return data.session.access_token;
}

async function handleResponse(res, label) {
  const status = res.status;
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json() : await res.text();
  
  if (res.ok) {
    console.log(`🟢 [${label}] Status: ${status}`);
    return body;
  } else {
    console.log(`🔴 [${label}] Status: ${status}`);
    console.log(`   Error body:`, JSON.stringify(body, null, 2));
    return body;
  }
}

async function runTests() {
  console.log("⚡ INICIANDO PRUEBAS DE INTEGRACIÓN DE ENDPOINTS...");
  console.log("==================================================");

  let clientToken, agentToken;
  try {
    clientToken = await login("cliente@correo.com", "password123");
    console.log("🟢 Autenticado como Cliente");
    agentToken = await login("agente@correo.com", "password123");
    console.log("🟢 Autenticado como Agente");
  } catch (err) {
    console.error("🔴 Error de autenticación inicial:", err.message);
    process.exit(1);
  }

  const clientHeaders = {
    "Authorization": `Bearer ${clientToken}`,
    "Content-Type": "application/json"
  };

  const agentHeaders = {
    "Authorization": `Bearer ${agentToken}`,
    "Content-Type": "application/json"
  };

  let testTicketId = null;
  let testAppId = null;
  let testArticleId = null;

  // 1. GET /api/tickets (Client)
  console.log("\n--- Prueba 1: GET /api/tickets (Cliente) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets`, { headers: clientHeaders });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Tickets obtenidos: ${data.length}`);
    if (data.length > 0) {
      testTicketId = data[0].id;
      console.log(`Usando Ticket ID existente para pruebas: ${testTicketId}`);
    }
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 2. GET /api/tickets (Agent)
  console.log("\n--- Prueba 2: GET /api/tickets (Agente) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets`, { headers: agentHeaders });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Tickets obtenidos (todos): ${data.length}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 3. POST /api/tickets (Cliente) - Crear ticket temporal si no hay o para aislar
  console.log("\n--- Prueba 3: POST /api/tickets (Cliente) ---");
  try {
    // Obtener categorias, prioridades y estados primero para usar IDs válidos
    const catRes = await fetch(`${API_URL}/api/categorias`, { headers: clientHeaders });
    const priRes = await fetch(`${API_URL}/api/prioridades`, { headers: clientHeaders });
    const estRes = await fetch(`${API_URL}/api/estados`, { headers: clientHeaders });
    
    const cats = await catRes.json();
    const pris = await priRes.json();
    const ests = await estRes.json();

    if (cats.length && pris.length && ests.length) {
      const res = await fetch(`${API_URL}/api/tickets`, {
        method: "POST",
        headers: clientHeaders,
        body: JSON.stringify({
          titulo: "Ticket de prueba de integración",
          descripcion: "Descripción de prueba para endpoints",
          categoria_id: cats[0].id,
          prioridad_id: pris[0].id,
          estado_id: ests[0].id
        })
      });
      console.log(`Status: ${res.status}`);
      const data = await res.json();
      testTicketId = data.id;
      console.log(`Ticket de prueba creado con ID: ${testTicketId}`);
    } else {
      console.log("⚠️ Faltan categorías, prioridades o estados para crear ticket.");
    }
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  if (!testTicketId) {
    console.error("❌ No se pudo establecer un Ticket ID para continuar las pruebas.");
    process.exit(1);
  }

  // 4. GET /api/tickets/:id
  console.log("\n--- Prueba 4: GET /api/tickets/:id (Cliente y Agente) ---");
  try {
    const resClient = await fetch(`${API_URL}/api/tickets/${testTicketId}`, { headers: clientHeaders });
    console.log(`Cliente Status: ${resClient.status}`);
    const dataClient = await resClient.json();
    console.log(`Título obtenido por Cliente: ${dataClient.titulo}`);

    const resAgent = await fetch(`${API_URL}/api/tickets/${testTicketId}`, { headers: agentHeaders });
    console.log(`Agente Status: ${resAgent.status}`);
    const dataAgent = await resAgent.json();
    console.log(`Título obtenido por Agente: ${dataAgent.titulo}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 5. POST /api/tickets/:id/comentarios (Cliente - Público)
  console.log("\n--- Prueba 5: POST /api/tickets/:id/comentarios (Cliente -> Público) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/comentarios`, {
      method: "POST",
      headers: clientHeaders,
      body: JSON.stringify({
        mensaje: "Comentario público de prueba por cliente",
        es_interno: false
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Comentario creado ID: ${data.id}, es_interno: ${data.es_interno}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 6. POST /api/tickets/:id/comentarios (Cliente - Intenta Interno)
  console.log("\n--- Prueba 6: POST /api/tickets/:id/comentarios (Cliente intenta Interno -> Debe forzarse a Público) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/comentarios`, {
      method: "POST",
      headers: clientHeaders,
      body: JSON.stringify({
        mensaje: "Comentario interno fallido por cliente",
        es_interno: true
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Comentario creado ID: ${data.id}, es_interno: ${data.es_interno} (Debe ser false)`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 7. POST /api/tickets/:id/comentarios (Agente - Interno)
  console.log("\n--- Prueba 7: POST /api/tickets/:id/comentarios (Agente -> Interno) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/comentarios`, {
      method: "POST",
      headers: agentHeaders,
      body: JSON.stringify({
        mensaje: "Comentario interno confidencial del Agente",
        es_interno: true
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Comentario creado ID: ${data.id}, es_interno: ${data.es_interno}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 8. GET /api/tickets/:id/comentarios (Cliente - Debe ver solo públicos)
  console.log("\n--- Prueba 8: GET /api/tickets/:id/comentarios (Cliente) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/comentarios`, { headers: clientHeaders });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("Comentarios visibles para Cliente:");
    data.forEach(c => console.log(` - ID: ${c.id}, Msg: "${c.mensaje}", Interno: ${c.es_interno}`));
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 9. GET /api/tickets/:id/comentarios (Agente - Debe ver internos también)
  console.log("\n--- Prueba 9: GET /api/tickets/:id/comentarios (Agente) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/comentarios`, { headers: agentHeaders });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log("Comentarios visibles para Agente:");
    data.forEach(c => console.log(` - ID: ${c.id}, Msg: "${c.mensaje}", Interno: ${c.es_interno}`));
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 10. GET /api/tickets/:id/historial
  console.log("\n--- Prueba 10: GET /api/tickets/:id/historial (Cliente y Agente) ---");
  try {
    const resClient = await fetch(`${API_URL}/api/tickets/${testTicketId}/historial`, { headers: clientHeaders });
    console.log(`Cliente Status: ${resClient.status}`);
    const clientHist = await resClient.json();
    console.log(`Registros de historial (Cliente): ${clientHist.length}`);

    const resAgent = await fetch(`${API_URL}/api/tickets/${testTicketId}/historial`, { headers: agentHeaders });
    console.log(`Agente Status: ${resAgent.status}`);
    const agentHist = await resAgent.json();
    console.log(`Registros de historial (Agente): ${agentHist.length}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 11. POST /api/tickets/:id/historial (Manual logging)
  console.log("\n--- Prueba 11: POST /api/tickets/:id/historial (Registro de auditoría) ---");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${testTicketId}/historial`, {
      method: "POST",
      headers: clientHeaders,
      body: JSON.stringify({
        tipo_cambio: "actualizacion",
        campo_modificado: "descripcion",
        valor_anterior: "Descripción original",
        valor_nuevo: "Nueva descripción editada",
        descripcion: "Modificación de prueba"
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Historial registrado ID: ${data.id}, Tipo: ${data.tipo_cambio}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 12. GET /api/aplicaciones
  console.log("\n--- Prueba 12: GET /api/aplicaciones ---");
  try {
    const res = await fetch(`${API_URL}/api/aplicaciones`, { headers: clientHeaders });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Aplicaciones disponibles: ${data.length}`);
    data.forEach(a => console.log(` - ${a.nombre} [Estado: ${a.estado}]`));
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 13. POST /api/aplicaciones (Cliente -> Debe fallar 403)
  console.log("\n--- Prueba 13: POST /api/aplicaciones (Cliente -> Espera 403) ---");
  try {
    const res = await fetch(`${API_URL}/api/aplicaciones`, {
      method: "POST",
      headers: clientHeaders,
      body: JSON.stringify({
        nombre: "App Prohibida Cliente",
        estado: "activo",
        url_documentacion: "http://example.com"
      })
    });
    console.log(`Status (esperado 403): ${res.status}`);
    const data = await res.json();
    console.log("Cuerpo:", data);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 14. POST /api/aplicaciones (Agente -> Éxito)
  console.log("\n--- Prueba 14: POST /api/aplicaciones (Agente -> Espera 201) ---");
  try {
    const randSuffix = Math.floor(Math.random() * 1000);
    const res = await fetch(`${API_URL}/api/aplicaciones`, {
      method: "POST",
      headers: agentHeaders,
      body: JSON.stringify({
        nombre: `App Integracion ${randSuffix}`,
        slug: `app-integracion-${randSuffix}`,
        estado: "activo",
        url_app: "http://example.com"
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    testAppId = data.id;
    console.log(`Aplicación creada con ID: ${testAppId}, Nombre: ${data.nombre}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 15. PUT /api/aplicaciones/:id/estado (Agente -> Éxito)
  if (testAppId) {
    console.log("\n--- Prueba 15: PUT /api/aplicaciones/:id/estado (Agente) ---");
    try {
      const res = await fetch(`${API_URL}/api/aplicaciones/${testAppId}/estado`, {
        method: "PUT",
        headers: agentHeaders,
        body: JSON.stringify({
          estado: "mantenimiento"
        })
      });
      console.log(`Status: ${res.status}`);
      const data = await res.json();
      console.log(`Aplicación estado actualizado: ${data.estado}`);
    } catch (err) {
      console.error("🔴 Falló:", err.message);
    }
  }

  // 16. GET /api/kb/articulos (Público/Anon)
  console.log("\n--- Prueba 16: GET /api/kb/articulos (Anónimo) ---");
  try {
    const res = await fetch(`${API_URL}/api/kb/articulos`);
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    console.log(`Artículos publicados: ${data.length}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 17. POST /api/kb/articulos (Cliente -> Debe fallar 403)
  console.log("\n--- Prueba 17: POST /api/kb/articulos (Cliente -> Espera 403) ---");
  try {
    const res = await fetch(`${API_URL}/api/kb/articulos`, {
      method: "POST",
      headers: clientHeaders,
      body: JSON.stringify({
        titulo: "Hackeo por cliente",
        contenido: "Contenido no autorizado",
        publicado: true
      })
    });
    console.log(`Status (esperado 403): ${res.status}`);
    const data = await res.json();
    console.log("Cuerpo:", data);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 18. POST /api/kb/articulos (Agente -> Éxito)
  console.log("\n--- Prueba 18: POST /api/kb/articulos (Agente -> Espera 201) ---");
  try {
    const randSuffix = Math.floor(Math.random() * 1000);
    const res = await fetch(`${API_URL}/api/kb/articulos`, {
      method: "POST",
      headers: agentHeaders,
      body: JSON.stringify({
        titulo: `Artículo de Integración ${randSuffix}`,
        contenido: "Este es el contenido detallado del artículo de prueba de integración de endpoints de base de conocimientos.",
        resumen: "Resumen de prueba",
        publicado: true,
        etiquetas: ["test", "api"]
      })
    });
    console.log(`Status: ${res.status}`);
    const data = await res.json();
    testArticleId = data.id;
    console.log(`Artículo creado con ID: ${testArticleId}, Título: ${data.titulo}`);
  } catch (err) {
    console.error("🔴 Falló:", err.message);
  }

  // 19. GET /api/kb/articulos/:id (Detalle de Artículo + Incremento Vistas)
  if (testArticleId) {
    console.log("\n--- Prueba 19: GET /api/kb/articulos/:id (Detalle y vistas) ---");
    try {
      const res1 = await fetch(`${API_URL}/api/kb/articulos/${testArticleId}`);
      const data1 = await res1.json();
      console.log(`Vistas iniciales: ${data1.vistas}`);

      // Hacer segunda llamada para verificar incremento
      const res2 = await fetch(`${API_URL}/api/kb/articulos/${testArticleId}`);
      const data2 = await res2.json();
      console.log(`Vistas finales (incrementadas): ${data2.vistas}`);
    } catch (err) {
      console.error("🔴 Falló:", err.message);
    }
  }

  console.log("\n==================================================");
  console.log("🏁 PRUEBAS DE INTEGRACIÓN FINALIZADAS.");
  process.exit(0);
}

runTests();
