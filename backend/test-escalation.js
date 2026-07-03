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
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN: LÓGICA DE ESCALAMIENTO A HUMANO (KB-12)...");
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

  // 1. Obtener un cliente de la BD para crear una sesión de chat limpia
  let clientId = null;
  try {
    const { data: perfiles } = await globalSupabase.from("perfiles").select("id").limit(1);
    clientId = perfiles[0]?.id;
    if (!clientId) {
      console.error("❌ No hay perfiles sembrados en la base de datos.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error obteniendo perfil de cliente:", err.message);
    process.exit(1);
  }

  // 1.5 Obtener la primera base de conocimientos y activar el autoservicio para la prueba
  console.log("\n1.5 Activando provisionalmente el autoservicio en la base de conocimientos...");
  let baseToRestore = null;
  try {
    const { data: bases, error: kbErr } = await globalSupabase
      .from("knowledge_bases")
      .select("id, autoservicio_activo")
      .limit(1);
    if (kbErr) throw kbErr;
    if (bases && bases.length > 0) {
      baseToRestore = bases[0];
      const { error: updErr } = await globalSupabase
        .from("knowledge_bases")
        .update({ autoservicio_activo: true })
        .eq("id", baseToRestore.id);
      if (updErr) throw updErr;
      console.log(`🟢 Autoservicio activado para la base ${baseToRestore.id}`);
    } else {
      console.warn("⚠️ No se encontró ninguna base de conocimientos para activar.");
    }
  } catch (err) {
    console.error("🔴 Error configurando autoservicio para la prueba:", err.message);
  }

  // 2. Crear una nueva sesión de chat limpia
  console.log("\n2. Creando una nueva sesión de chat de prueba...");
  let chatSessionId = null;
  try {
    const { data: sessionData, error: sErr } = await globalSupabase
      .from("sesiones_chat")
      .insert({ cliente_id: clientId, estado: "abierto" })
      .select()
      .single();
    
    if (sErr) throw sErr;
    chatSessionId = sessionData.id;
    console.log(`🟢 Sesión de chat creada con éxito: ${chatSessionId}`);
  } catch (err) {
    console.error("❌ Error al crear sesión de chat:", err.message);
    process.exit(1);
  }

  // 3. Enviar una pregunta sin respuesta en la Base de Conocimientos para forzar escalamiento
  console.log("\n2. Enviando mensaje del cliente que forzará baja confianza y escalamiento...");
  const clientQuestion = "¿Dónde puedo comprar mangos maduros y piñas en almíbar a las 3 de la mañana?";
  try {
    const res = await fetch(`${API_URL}/api/chats/mensajes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        sesion_id: chatSessionId,
        rol_remitente: "cliente",
        contenido: clientQuestion
      })
    });

    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.ok) {
      console.log(`🟢 Mensaje del cliente enviado exitosamente.`);
    } else {
      console.error("🔴 Fallo al enviar mensaje del cliente:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // Esperar 4 segundos a que el flujo asíncrono en segundo plano complete la consulta semántica, inserte la transición y guarde el log
  console.log("⌛ Esperando 4 segundos a que el flujo asíncrono procese la derivación a humano...");
  await new Promise(r => setTimeout(r, 4000));

  // 4. Verificar que se envió el mensaje de transición del bot al cliente en la sesión
  console.log("\n3. Verificando mensajes en la sesión de chat...");
  try {
    const res = await fetch(`${API_URL}/api/chats/sesiones/${chatSessionId}/mensajes`, { headers });
    const mensajes = await res.json();
    
    console.log(`🟢 Cantidad de mensajes encontrados: ${mensajes.length}`);
    mensajes.forEach(m => {
      console.log(`   - Remitente: [${m.rol_remitente}] | Contenido: "${m.contenido.substring(0, 80)}..."`);
    });

    // Validar mensaje de transición
    const botTransitionMsg = mensajes.find(m => m.rol_remitente === 'sistema' && m.contenido.includes("derivando esta conversación a un agente humano"));
    if (botTransitionMsg) {
      console.log("   ✅ PRUEBA SUPERADA: El bot envió el mensaje de transición adecuado.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Mensaje de transición no encontrado.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error obteniendo mensajes de chat:", err.message);
    process.exit(1);
  }

  // 5. Verificar que la sesión de chat fue actualizada para enrutamiento a agentes
  console.log("\n4. Verificando estado y banderas de la sesión de chat...");
  try {
    const { data: session, error } = await globalSupabase
      .from("sesiones_chat")
      .select("agente_id, leido_agente, estado")
      .eq("id", chatSessionId)
      .single();

    if (!error && session) {
      console.log(`🟢 agente_id:     ${session.agente_id}`);
      console.log(`🟢 leido_agente:   ${session.leido_agente}`);
      console.log(`🟢 estado:         ${session.estado}`);
      
      if (session.agente_id === null && session.leido_agente === false) {
        console.log("   ✅ PRUEBA SUPERADA: La sesión se desasignó y marcó como no leída para agentes.");
      } else {
        console.error("   ❌ PRUEBA FALLIDA: Las banderas de la sesión no coinciden con una derivación limpia.");
        process.exit(1);
      }
    } else {
      console.error("🔴 Error obteniendo sesión de chat en BD:", error?.message);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // 6. Verificar que el evento de escalamiento quedó registrado en la tabla escalaciones_chat
  console.log("\n5. Verificando registro en la tabla 'escalaciones_chat'...");
  let escalationId = null;
  try {
    const { data: escList, error } = await globalSupabase
      .from("escalaciones_chat")
      .select("id, pregunta_cliente, similitud_maxima, fecha_escalamiento")
      .eq("sesion_id", chatSessionId);

    if (error) throw error;
    
    console.log(`🟢 Eventos registrados para esta sesión: ${escList.length}`);
    if (escList.length === 1) {
      const esc = escList[0];
      escalationId = esc.id;
      console.log(`🟢 ID del evento: ${esc.id}`);
      console.log(`🟢 Pregunta registrada: "${esc.pregunta_cliente}"`);
      console.log(`🟢 Similitud máxima:    ${esc.similitud_maxima}`);
      console.log(`🟢 Fecha:               ${esc.fecha_escalamiento}`);
      
      if (esc.pregunta_cliente === clientQuestion) {
        console.log("   ✅ PRUEBA SUPERADA: El evento de escalamiento se registró correctamente.");
      } else {
        console.error("   ❌ PRUEBA FALLIDA: La pregunta registrada no coincide.");
        process.exit(1);
      }
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Se esperaba exactamente 1 evento de escalamiento.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error consultando escalación en BD:", err.message);
    process.exit(1);
  }

  // 7. Limpieza de registros creados y restauración de autoservicio
  console.log("\n6. Limpiando registros de prueba...");
  try {
    if (escalationId) {
      await globalSupabase.from("escalaciones_chat").delete().eq("id", escalationId);
    }
    await globalSupabase.from("sesiones_chat").delete().eq("id", chatSessionId);
    
    if (baseToRestore) {
      await globalSupabase
        .from("knowledge_bases")
        .update({ autoservicio_activo: baseToRestore.autoservicio_activo })
        .eq("id", baseToRestore.id);
      console.log("🟢 Estado de autoservicio restaurado.");
    }
    console.log("🟢 Limpieza completada.");
  } catch (err) {
    console.error("🔴 Error durante limpieza:", err.message);
  }

  console.log("\n=========================================================================");
  console.log("🏁 TODAS LAS PRUEBAS DE ESCALAMIENTO A HUMANO COMPLETADAS CON ÉXITO.");
}

runTests();
