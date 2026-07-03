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
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN: FILTRADO RAG POR PRODUCTO (KB_BUSCAR) & COLA DE PROCESAMIENTO...");
  console.log("=================================================================================================");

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

  // 1. Obtener aplicaciones
  console.log("\n1. Obteniendo aplicaciones para filtrado...");
  let apps = [];
  try {
    const res = await fetch(`${API_URL}/api/aplicaciones`, { headers });
    if (res.ok) {
      apps = await res.json();
      console.log(`Aplicaciones encontradas: ${apps.length}`);
    } else {
      console.error("🔴 Error al obtener aplicaciones");
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  if (apps.length < 2) {
    console.error("❌ Se necesitan al menos 2 aplicaciones sembradas en la base de datos para realizar la prueba de aislamiento.");
    process.exit(1);
  }

  const appA = apps[0];
  const appB = apps[1];
  console.log(`🟢 Usando para prueba:`);
  console.log(`   - Producto A: ${appA.nombre} (ID: ${appA.id})`);
  console.log(`   - Producto B: ${appB.nombre} (ID: ${appB.id})`);

  let testBaseId = null;

  // 2. Crear Base de Conocimientos
  console.log("\n2. Creando Base de Conocimiento de Prueba...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: `Base Aislamiento ${Math.floor(Math.random() * 10000)}`,
        descripcion: "Base de conocimientos para pruebas de aislamiento de productos RAG"
      })
    });
    const data = await res.json();
    if (res.ok) {
      testBaseId = data.id;
      console.log(`🟢 Base de conocimientos creada: ${testBaseId}`);
    } else {
      console.error("🔴 Error al crear base:", data);
      process.exit(1);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
    process.exit(1);
  }

  // 3. Ingestar Documento del Producto A
  console.log(`\n3. Ingestando Documento asociado a Producto A (${appA.nombre})...`);
  let docAId = null;
  const contentA = `
  MANUAL DE CONFIGURACIÓN DE RED - PRODUCTO A:
  Para realizar conexiones seguras al portal corporativo de ${appA.nombre}, se debe configurar el puerto de acceso 9001.
  Cualquier otro puerto de red será bloqueado por el firewall perimetral.
  El protocolo de encriptación obligatorio para ${appA.nombre} es TLS 1.3 de extremo a extremo.
  `;
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}/documents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: `Politica_Red_${appA.nombre.replace(/\s+/g, "_")}.txt`,
        fileType: "text/plain",
        fileSize: contentA.length,
        textContent: contentA,
        aplicacion_id: appA.id
      })
    });
    const data = await res.json();
    if (res.ok) {
      docAId = data.id;
      console.log(`🟢 Documento A registrado (Estado inicial: ${data.status}).`);
    } else {
      console.error("🔴 Error al cargar Documento A:", data);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  // 4. Ingestar Documento del Producto B
  console.log(`\n4. Ingestando Documento asociado a Producto B (${appB.nombre})...`);
  let docBId = null;
  const contentB = `
  MANUAL DE CONFIGURACIÓN DE RED - PRODUCTO B:
  Para realizar conexiones seguras al portal corporativo de ${appB.nombre}, se debe configurar el puerto de acceso 9999.
  Cualquier otro puerto de red será bloqueado por el firewall perimetral.
  El protocolo de encriptación obligatorio para ${appB.nombre} es SSH-2 utilizando llaves RSA de 4096 bits.
  `;
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}/documents`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        nombre: `Politica_Red_${appB.nombre.replace(/\s+/g, "_")}.txt`,
        fileType: "text/plain",
        fileSize: contentB.length,
        textContent: contentB,
        aplicacion_id: appB.id
      })
    });
    const data = await res.json();
    if (res.ok) {
      docBId = data.id;
      console.log(`🟢 Documento B registrado (Estado inicial: ${data.status}).`);
    } else {
      console.error("🔴 Error al cargar Documento B:", data);
    }
  } catch (err) {
    console.error("🔴 Error de red:", err.message);
  }

  // 5. Esperar que finalice el procesamiento asíncrono
  console.log("\n⏳ Esperando 8 segundos para dar tiempo a la cola de procesamiento en segundo plano...");
  await new Promise(resolve => setTimeout(resolve, 8000));

  // Verificar estados finales
  console.log("\n5. Verificando procesamiento completado...");
  try {
    const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}/documents`, { headers });
    const docs = await res.json();
    
    const checkA = docs.find(d => d.id === docAId);
    const checkB = docs.find(d => d.id === docBId);

    console.log(`   - Documento A: ${checkA ? checkA.status : 'no encontrado'} (chunks: ${checkA?.chunks_count})`);
    console.log(`   - Documento B: ${checkB ? checkB.status : 'no encontrado'} (chunks: ${checkB?.chunks_count})`);

    if (checkA?.status !== "completed" || checkB?.status !== "completed") {
      console.error("⚠️ Uno o ambos documentos no terminaron de procesarse. Intentaremos la búsqueda de todos modos.");
    }
  } catch (err) {
    console.error("🔴 Error verificando documentos:", err.message);
  }

  // 6. Prueba de Búsqueda RAG filtrada por Producto A
  console.log(`\n6. Ejecutando búsqueda semántica para Producto A (${appA.nombre}) sobre "puerto de acceso"...`);
  try {
    const res = await fetch(`${API_URL}/api/knowledge/search`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        knowledgeBaseId: testBaseId,
        question: "puerto de acceso seguro",
        confidenceThreshold: 0.5,
        aplicacion_id: appA.id
      })
    });

    const result = await res.json();
    console.log(`Status: ${res.status}`);
    console.log(`Respuesta del Asistente:`, result.answer);
    console.log(`Fuentes citadas:`, JSON.stringify(result.sources, null, 2));

    // Aserciones de aceptación
    const referencesB = result.sources.some(s => s.documentName.includes(appB.nombre.replace(/\s+/g, "_")));
    const referencesA = result.sources.some(s => s.documentName.includes(appA.nombre.replace(/\s+/g, "_")));

    if (referencesA && !referencesB) {
      console.log(`\n✅ PRUEBA SUPERADA: Se retornaron únicamente fragmentos del Producto A (${appA.nombre}).`);
      console.log(`✅ PRUEBA SUPERADA: Aislamiento estricto de productos correcto (Documento B ignorado).`);
    } else {
      console.log(`\n❌ PRUEBA FALLIDA: Fuga de contexto de otro producto detectada o fuentes ausentes.`);
    }

    if (result.sources.length > 0 && result.sources[0].similarity !== undefined) {
      console.log(`✅ PRUEBA SUPERADA: El resultado contiene el puntaje de similitud (${result.sources[0].similarity}).`);
    } else {
      console.log(`❌ PRUEBA FALLIDA: El resultado no incluye el puntaje de similitud.`);
    }

  } catch (err) {
    console.error("🔴 Error de red en búsqueda:", err.message);
  }

  // 7. Limpieza
  if (testBaseId) {
    console.log("\n7. Limpiando Base de Conocimiento de Prueba...");
    try {
      const res = await fetch(`${API_URL}/api/knowledge/bases/${testBaseId}`, {
        method: "DELETE",
        headers
      });
      console.log(`Limpieza Status: ${res.status}`);
    } catch (err) {
      console.error("🔴 Error al limpiar:", err.message);
    }
  }

  console.log("\n=================================================================================================");
  console.log("🏁 PRUEBAS DE INTEGRACIÓN FINALIZADAS.");
}

runTests();
