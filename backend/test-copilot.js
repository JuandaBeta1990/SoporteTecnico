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
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN: SEGUIMIENTO DE COPILOTO AI (KB-11)...");
  console.log("=========================================================================");

  let agentToken;
  try {
    agentToken = await login("agente@correo.com", "password123");
    console.log("🟢 Autenticado como Agente");
  } catch (err) {
    console.error("🔴 Error de autenticación:", err.message);
    process.exit(1);
  }

  const headers = {
    "Authorization": `Bearer ${agentToken}`,
    "Content-Type": "application/json"
  };

  // 1. Obtener o crear una base de conocimientos
  console.log("\n1. Obteniendo o creando base de conocimientos para prueba...");
  let kbId = null;
  try {
    const { data: kbData } = await globalSupabase.from("knowledge_bases").select("id").limit(1);
    if (kbData && kbData.length > 0) {
      kbId = kbData[0].id;
      console.log(`🟢 Usando base de conocimientos existente: ${kbId}`);
    } else {
      const { data: newKb, error: kbErr } = await globalSupabase
        .from("knowledge_bases")
        .insert({ nombre: "Base Copiloto Prueba", descripcion: "Base para pruebas de KB-11" })
        .select()
        .single();
      if (kbErr) throw kbErr;
      kbId = newKb.id;
      console.log(`🟢 Creada base de conocimientos para prueba: ${kbId}`);
    }
  } catch (err) {
    console.error("🔴 Error obteniendo/creando base de conocimientos:", err.message);
    process.exit(1);
  }

  // 2. Obtener una aplicación/producto
  console.log("\n2. Obteniendo una aplicación/producto...");
  let appId = null;
  try {
    const { data: apps } = await globalSupabase.from("aplicaciones").select("id").limit(1);
    if (apps && apps.length > 0) {
      appId = apps[0].id;
      console.log(`🟢 Usando aplicación: ${appId}`);
    }
  } catch (err) {
    console.error("🔴 Error obteniendo aplicación:", err.message);
  }

  // 3. Crear un documento de prueba e ingestar contenido
  console.log("\n3. Creando e ingestado documento de prueba para asegurar fragmentos de RAG...");
  let docId = null;
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases/${kbId}/documents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: "Guía de Contraseñas",
        fileType: "texto",
        textContent: "Como restablezco mi contraseña? Para restablecer tu contraseña ve al perfil de usuario y haz clic en cambiar contraseña.",
        aplicacion_id: appId
      })
    });
    const data = await res.json();
    if (res.ok) {
      docId = data.id;
      console.log(`🟢 Documento creado para procesamiento: ${docId}`);
      console.log("⌛ Esperando 3 segundos a que la cola genere los embeddings y complete el documento...");
      await new Promise(r => setTimeout(r, 3000));
    } else {
      console.error("🔴 Error al crear documento:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red ingestado documento:", err.message);
    process.exit(1);
  }

  // 4. Obtener/crear sesión de chat y mensaje de cliente
  console.log("\n4. Resolviendo sesión de chat y mensaje de cliente...");
  let chatSessionId = null;
  let clientMessageId = null;
  try {
    // Intentar buscar sesión existente
    const { data: sessions } = await globalSupabase.from("sesiones_chat").select("id").limit(1);
    if (sessions && sessions.length > 0) {
      chatSessionId = sessions[0].id;
      const { data: messages } = await globalSupabase
        .from("mensajes_chat")
        .select("id")
        .eq("sesion_id", chatSessionId)
        .eq("rol_remitente", "cliente")
        .limit(1);
      if (messages && messages.length > 0) {
        clientMessageId = messages[0].id;
      }
    }

    if (!chatSessionId || !clientMessageId) {
      console.log("⚠️ No se encontraron registros de chat en la BD. Sembrando registros ficticios...");
      const { data: perfiles } = await globalSupabase.from("perfiles").select("id").limit(1);
      const testClientId = perfiles[0]?.id;
      if (!testClientId) {
        console.error("❌ No hay perfiles sembrados en la base de datos.");
        process.exit(1);
      }

      const { data: sessionData, error: sErr } = await globalSupabase
        .from("sesiones_chat")
        .insert({ cliente_id: testClientId, estado: "abierto" })
        .select()
        .single();
      if (sErr) throw sErr;
      chatSessionId = sessionData.id;

      const { data: msgData, error: mErr } = await globalSupabase
        .from("mensajes_chat")
        .insert({
          sesion_id: chatSessionId,
          remitente_id: testClientId,
          rol_remitente: "cliente",
          contenido: "Como restablezco mi contraseña?"
        })
        .select()
        .single();
      if (mErr) throw mErr;
      clientMessageId = msgData.id;
      console.log(`🟢 Sembrado ficticio exitoso: Sesión ${chatSessionId}, Mensaje ${clientMessageId}`);
    } else {
      console.log(`🟢 Usando sesión: ${chatSessionId}, Mensaje: ${clientMessageId}`);
    }
  } catch (err) {
    console.error("🔴 Error resolviendo chats:", err.message);
    process.exit(1);
  }

  // 5. Ejecutar búsqueda RAG pasando sesión de chat y mensaje para registrar la sugerencia
  console.log("\n5. Ejecutando búsqueda semántica para generar y registrar sugerencia en la base de datos...");
  let suggestionId = null;
  try {
    const res = await fetch(`${API_URL}/api/knowledge/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        knowledgeBaseId: kbId,
        question: "Como restablezco mi contraseña?",
        confidenceThreshold: 0.1, // Umbral bajo para asegurar coincidencia
        aplicacion_id: appId,
        chat_session_id: chatSessionId,
        client_message_id: clientMessageId
      })
    });

    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.ok && data.suggestion_id) {
      suggestionId = data.suggestion_id;
      console.log(`🟢 Sugerencia registrada exitosamente en la BD. ID: ${suggestionId}`);
      console.log(`   Texto sugerido: "${data.answer}"`);
    } else {
      console.error("🔴 Fallo al registrar sugerencia o respuesta sin ID:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // 6. Consultar estado inicial 'pending' de la sugerencia en la base de datos
  console.log("\n6. Verificando estado inicial 'pending' en la base de datos...");
  try {
    const { data, error } = await globalSupabase
      .from("copilot_suggestions")
      .select("estado, sugerencia, fuentes")
      .eq("id", suggestionId)
      .single();

    if (!error && data) {
      console.log(`🟢 Estado en BD: ${data.estado}`);
      console.log(`🟢 Fuentes asociadas:`, JSON.stringify(data.fuentes));
      if (data.estado === "pending") {
        console.log("   ✅ PRUEBA SUPERADA: El estado inicial registrado es 'pending'.");
      } else {
        console.error(`   ❌ PRUEBA FALLIDA: Estado esperado 'pending', obtenido '${data.estado}'`);
        process.exit(1);
      }
    } else {
      console.error("❌ No se pudo consultar la sugerencia en la base de datos:", error?.message);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red en consulta de BD:", err.message);
    process.exit(1);
  }

  // 7. Actualizar sugerencia a 'used' (Simula que el agente hace clic en USAR SUGERENCIA)
  console.log("\n7. Actualizando sugerencia a estado 'used' (Uso de sugerencia)...");
  try {
    const res = await fetch(`${API_URL}/api/copilot/suggestions/${suggestionId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ estado: "used" })
    });

    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.ok && data.estado === "used") {
      console.log("   ✅ PRUEBA SUPERADA: Sugerencia actualizada a 'used' con éxito.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red al actualizar sugerencia:", err.message);
    process.exit(1);
  }

  // 8. Actualizar sugerencia a 'discarded' (Simula que el agente hace clic en DESCARTAR)
  console.log("\n8. Actualizando sugerencia a estado 'discarded' (Descarte de sugerencia)...");
  try {
    const res = await fetch(`${API_URL}/api/copilot/suggestions/${suggestionId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ estado: "discarded" })
    });

    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.ok && data.estado === "discarded") {
      console.log("   ✅ PRUEBA SUPERADA: Sugerencia actualizada a 'discarded' con éxito.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red al actualizar sugerencia:", err.message);
    process.exit(1);
  }

  // 9. Eliminar registros de prueba creados
  console.log("\n9. Limpiando registros de prueba...");
  try {
    await globalSupabase.from("copilot_suggestions").delete().eq("id", suggestionId);
    if (docId) {
      await globalSupabase.from("knowledge_documents").delete().eq("id", docId);
    }
    console.log("🟢 Limpieza completada.");
  } catch (err) {
    console.error("🔴 Error durante limpieza:", err.message);
  }

  console.log("\n=========================================================================");
  console.log("🏁 TODAS LAS PRUEBAS DE COPILOTO REALIZADAS CON ÉXITO.");
}

runTests();
