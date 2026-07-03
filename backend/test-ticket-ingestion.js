import { globalSupabase, adminSupabase } from "./db/client.js";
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
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN: INGESTA AUTOMÁTICA DE TICKETS RESUELTOS (KB-13)...");
  console.log("==================================================================================");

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

  // 1. Obtener estados de la base de datos (uno final y uno no final)
  console.log("\n1. Resolviendo estados final (Cerrado/Resuelto) y no final...");
  let finalStateId = null;
  let nonFinalStateId = null;
  try {
    // Asegurar que Cerrado y Resuelto estén configurados como es_final = true usando el cliente administrador
    const { error: updErr } = await adminSupabase.from("estados").update({ es_final: true }).in("nombre_estado", ["Cerrado", "Resuelto"]);
    if (updErr) {
      console.warn("⚠️ Advertencia al actualizar estados con adminSupabase:", updErr.message);
    }

    const { data: estados, error: estErr } = await globalSupabase.from("estados").select("id, nombre_estado, es_final");
    console.log("🔍 Estados en BD:", estados, "Error:", estErr?.message);
    const finalState = estados?.find(e => e.es_final === true);
    const nonFinalState = estados?.find(e => e.es_final === false);
    
    if (!finalState || !nonFinalState) {
      console.error("❌ La base de datos requiere estados finales e intermedios configurados.");
      process.exit(1);
    }
    
    finalStateId = finalState.id;
    nonFinalStateId = nonFinalState.id;
    console.log(`🟢 Estado final:     ${finalState.nombre_estado} (ID: ${finalStateId})`);
    console.log(`🟢 Estado intermedio: ${nonFinalState.nombre_estado} (ID: ${nonFinalStateId})`);
  } catch (err) {
    console.error("🔴 Error obteniendo/actualizando estados:", err.message);
    process.exit(1);
  }

  // 2. Obtener datos de soporte (perfiles, categorías, aplicaciones)
  let clientId = null;
  let catId = null;
  let appId = null;
  let prioId = null;
  try {
    const { data: perfiles } = await globalSupabase.from("perfiles").select("id").limit(1);
    clientId = perfiles[0]?.id;
    
    const { data: cats } = await globalSupabase.from("categorias").select("id").limit(1);
    catId = cats[0]?.id;

    const { data: prios } = await globalSupabase.from("prioridades").select("id").limit(1);
    prioId = prios[0]?.id;
    
    const { data: apps } = await globalSupabase.from("aplicaciones").select("id").limit(1);
    appId = apps[0]?.id;
    
    if (!clientId || !catId || !prioId) {
      console.error("❌ Faltan catálogos requeridos (perfiles, categorías, prioridades).");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error cargando catálogos iniciales:", err.message);
    process.exit(1);
  }

  // 3. Crear un ticket de prueba
  console.log("\n2. Creando ticket de prueba...");
  let ticketId = null;
  try {
    const { data: ticket, error: tErr } = await globalSupabase
      .from("tickets")
      .insert({
        titulo: "Falla de acceso VPN a Conecta2",
        descripcion: "No puedo acceder al puerto corporativo desde el nodo regional norte.",
        cliente_id: clientId,
        categoria_id: catId,
        prioridad_id: prioId,
        estado_id: nonFinalStateId, // Empezar no resuelto
        aplicacion_id: appId
      })
      .select()
      .single();
    
    if (tErr) throw tErr;
    ticketId = ticket.id;
    console.log(`🟢 Ticket de prueba creado: ${ticketId}`);
  } catch (err) {
    console.error("❌ Error al crear ticket de prueba:", err.message);
    process.exit(1);
  }

  // 4. Probar control de calidad: Intento de alimentar KB sin cambiar a estado cerrado/final
  console.log("\n3. Probando restricción: Alimentar KB sin estar en estado resuelto/cerrado...");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${ticketId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        estado_id: nonFinalStateId,
        alimentar_kb: true,
        solucion_texto: "Solución de prueba con longitud suficiente para calificar."
      })
    });
    
    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.status === 400 && data.error.includes("estado resuelto/cerrado")) {
      console.log("   ✅ PRUEBA SUPERADA: Bloqueó correctamente la ingesta en un estado no final.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Se esperaba error de validación de estado.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // 5. Probar control de calidad: Intento de alimentar KB con solución demasiado corta
  console.log("\n4. Probando restricción: Alimentar KB con solución corta (menos de 15 caracteres)...");
  try {
    const res = await fetch(`${API_URL}/api/tickets/${ticketId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        estado_id: finalStateId,
        alimentar_kb: true,
        solucion_texto: "Muy corta"
      })
    });
    
    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.status === 400 && data.error.includes("al menos 15 caracteres")) {
      console.log("   ✅ PRUEBA SUPERADA: Bloqueó correctamente la ingesta por baja calidad de solución.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Se esperaba error de validación de longitud.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // 6. Cerrar el ticket con éxito alimentando la base de conocimientos
  console.log("\n5. Resolviendo ticket con solución válida y activando ingesta automática a la KB...");
  const validSolution = "Se autorizó el puerto 9001 en el grupo de seguridad de red regional y se validó el handshake SSL con éxito.";
  try {
    const res = await fetch(`${API_URL}/api/tickets/${ticketId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        estado_id: finalStateId,
        alimentar_kb: true,
        solucion_texto: validSolution
      })
    });
    
    const data = await res.json();
    console.log(`Status: ${res.status}`);
    if (res.ok) {
      console.log("🟢 Ticket cerrado exitosamente.");
    } else {
      console.error("🔴 Error cerrando ticket:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // Esperar 4 segundos para que se procese la ingesta en la cola en segundo plano
  console.log("⌛ Esperando 4 segundos a que se procese la ingesta y vectorización en segundo plano...");
  await new Promise(r => setTimeout(r, 4000));

  // 7. Verificar que el documento fue creado con el tipo de fuente correcto y asociado al producto
  console.log("\n6. Verificando documento creado en la base de datos de conocimiento...");
  let docId = null;
  try {
    const { data: docs, error } = await globalSupabase
      .from("knowledge_documents")
      .select("id, nombre, tipo_fuente, aplicacion_id, status")
      .eq("tipo_fuente", "ticket_resuelto")
      .order("fecha_creacion", { ascending: false });

    if (error) throw error;
    
    console.log(`🟢 Documentos encontrados con tipo_fuente = ticket_resuelto: ${docs.length}`);
    if (docs.length > 0) {
      const matchDoc = docs.find(d => d.nombre.includes("Falla de acceso VPN"));
      if (matchDoc) {
        docId = matchDoc.id;
        console.log(`🟢 ID del documento: ${matchDoc.id}`);
        console.log(`🟢 Nombre:           ${matchDoc.nombre}`);
        console.log(`🟢 Tipo Fuente:      ${matchDoc.tipo_fuente}`);
        console.log(`🟢 Producto ID:       ${matchDoc.aplicacion_id}`);
        console.log(`🟢 Estado Ingesta:   ${matchDoc.status}`);
        
        if (matchDoc.tipo_fuente === "ticket_resuelto" && matchDoc.aplicacion_id === appId) {
          console.log("   ✅ PRUEBA SUPERADA: El documento se creó con tipo_fuente y producto correctos.");
        } else {
          console.error("   ❌ PRUEBA FALLIDA: Metadatos o asociación de producto incorrectos.");
          process.exit(1);
        }
      } else {
        console.error("   ❌ PRUEBA FALLIDA: No se encontró el documento correspondiente al ticket de prueba.");
        process.exit(1);
      }
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Ningún documento con tipo_fuente = ticket_resuelto.");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error consultando documentos KB en BD:", err.message);
    process.exit(1);
  }

  // 8. Limpieza de registros creados
  console.log("\n7. Limpiando registros de prueba...");
  try {
    if (docId) {
      await globalSupabase.from("knowledge_documents").delete().eq("id", docId);
    }
    await globalSupabase.from("tickets").delete().eq("id", ticketId);
    console.log("🟢 Limpieza completada.");
  } catch (err) {
    console.error("🔴 Error durante limpieza:", err.message);
  }

  console.log("\n==================================================================================");
  console.log("🏁 TODAS LAS PRUEBAS DE INGESTA AUTOMÁTICA DE TICKETS COMPLETADAS CON ÉXITO.");
}

runTests();
