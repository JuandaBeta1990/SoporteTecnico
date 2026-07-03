import { adminSupabase } from "./client.js";

async function seedTestData() {
  console.log("🚀 Iniciando el seed de datos de prueba basados en los documentos de soporte...");

  try {
    // 1. Obtener perfiles de clientes y agentes
    const { data: perfiles, error: perfError } = await adminSupabase
      .from("perfiles")
      .select("id, nombre, empresa, roles(nombre_rol)");

    if (perfError) throw perfError;

    const clientes = perfiles.filter(p => p.roles?.nombre_rol === "cliente");
    const agentes = perfiles.filter(p => p.roles?.nombre_rol === "agente");

    if (clientes.length === 0 || agentes.length === 0) {
      console.error("❌ Error: Se requieren perfiles de clientes y agentes creados. Ejecuta 'node db/seed-users.js' primero.");
      return;
    }

    const clienteJuan = clientes.find(c => c.nombre.includes("Juan")) || clientes[0];
    const cliente1 = clientes.find(c => c.nombre.includes("Carlos")) || clientes[1] || clientes[0];
    const cliente2 = clientes.find(c => c.nombre.includes("María")) || clientes[2] || clientes[0];
    const cliente3 = clientes.find(c => c.nombre.includes("Lucas")) || clientes[3] || clientes[0];
    const agenteDefault = agentes[0];

    console.log(`👤 Clientes seleccionados: ${clienteJuan.nombre}, ${cliente1.nombre}, ${cliente2.nombre}, ${cliente3.nombre}`);
    console.log(`👤 Agente seleccionado: ${agenteDefault.nombre}`);

    // 2. Obtener categorías, prioridades, estados y aplicaciones de la BD
    const { data: categorias, error: catError } = await adminSupabase.from("categorias").select("id, nombre_categoria");
    if (catError) throw catError;
    const catSoftware = categorias.find(c => c.nombre_categoria === "Software") || categorias[0];
    const catConectividad = categorias.find(c => c.nombre_categoria === "Conectividad") || categorias[0];

    const { data: prioridades, error: priError } = await adminSupabase.from("prioridades").select("id, nivel");
    if (priError) throw priError;
    const priCritica = prioridades.find(p => p.nivel.includes("Crít") || p.nivel.includes("1")) || prioridades[0];
    const priAlta = prioridades.find(p => p.nivel.includes("Alt") || p.nivel.includes("2")) || prioridades[1] || prioridades[0];

    const { data: estados, error: estError } = await adminSupabase.from("estados").select("id, nombre_estado");
    if (estError) throw estError;
    const estAbierto = estados.find(e => e.nombre_estado === "Abierto") || estados[0];
    const estProgreso = estados.find(e => e.nombre_estado === "En Progreso") || estados[1] || estados[0];

    const { data: aplicaciones, error: appError } = await adminSupabase.from("aplicaciones").select("id, nombre, slug");
    if (appError) throw appError;
    const appConecta = aplicaciones.find(a => a.slug === "conecta2") || aplicaciones[0];
    const appGestiona = aplicaciones.find(a => a.slug === "gestiona2") || aplicaciones[1] || aplicaciones[0];

    // 3. Insertar Tickets de Prueba
    console.log("\n--- Creando Tickets de Prueba ---");
    
    // Ticket 1: Falla de VPN (relacionado con el manual N1 e indicadores)
    const ticket1Data = {
      titulo: "Fallo de conexión VPN al intentar acceder a Detecta2",
      descripcion: "El usuario reporta que al iniciar el cliente FortiClient para conectar a la VPN de Detecta2, la autenticación se queda en bucle y arroja error de timeout. Se requiere revisión del perfil de red en el Firewall.",
      categoria_id: catConectividad.id,
      prioridad_id: priCritica.id,
      estado_id: estProgreso.id,
      cliente_id: clienteJuan.id,
      agente_id: agenteDefault.id,
      aplicacion_id: appConecta.id
    };

    // Ticket 2: Fallo de Integración API (fuera del alcance de N1, listo para escalamiento)
    const ticket2Data = {
      titulo: "Error de Webhook 500 en la integración de WhatsApp API",
      descripcion: "Al enviar mensajes masivos a través del CRM de Gestiona2, el webhook de WhatsApp devuelve constantemente código de estado 500. El agente de N1 ha validado credenciales y se requiere escalar a N2/N3 por fallo de backend.",
      categoria_id: catSoftware.id,
      prioridad_id: priAlta.id,
      estado_id: estAbierto.id,
      cliente_id: clienteJuan.id,
      agente_id: null,
      aplicacion_id: appGestiona.id
    };

    const { data: tData, error: tInsertError } = await adminSupabase
      .from("tickets")
      .insert([ticket1Data, ticket2Data])
      .select();

    if (tInsertError) throw tInsertError;
    console.log(`🟢 Creados ${tData.length} tickets de prueba.`);

    // 4. Insertar Conversaciones de Chat de Prueba
    console.log("\n--- Creando Chats de Prueba para RAG ---");

    // Chat 1: Pregunta sobre Guía de Usuario (Límite de archivos)
    const { data: chat1, error: ch1Err } = await adminSupabase
      .from("sesiones_chat")
      .insert({
        cliente_id: clienteJuan.id,
        nombre_cliente: `${clienteJuan.nombre} [${clienteJuan.empresa}]`,
        estado: "abierto",
        leido_agente: false,
        leido_cliente: true
      })
      .select()
      .single();

    if (ch1Err) throw ch1Err;

    const msgChat1 = {
      sesion_id: chat1.id,
      rol_remitente: "cliente",
      contenido: "¿Qué tipo de archivos puedo subir al portal para documentar mi ticket y cuál es el tamaño máximo permitido por la guía?",
      remitente_id: clienteJuan.id
    };
    await adminSupabase.from("mensajes_chat").insert(msgChat1);

    // Chat 2: Pregunta sobre Tiempos de SLA (Política de soporte)
    const { data: chat2, error: ch2Err } = await adminSupabase
      .from("sesiones_chat")
      .insert({
        cliente_id: cliente2.id,
        nombre_cliente: `${cliente2.nombre} [${cliente2.empresa}]`,
        estado: "abierto",
        leido_agente: false,
        leido_cliente: true
      })
      .select()
      .single();

    if (ch2Err) throw ch2Err;

    const msgChat2 = {
      sesion_id: chat2.id,
      rol_remitente: "cliente",
      contenido: "Hola, necesito saber cuáles son los tiempos máximos que tiene el equipo para dar una respuesta y resolver un ticket crítico P1 según sus políticas de SLA.",
      remitente_id: cliente2.id
    };
    await adminSupabase.from("mensajes_chat").insert(msgChat2);

    // Chat 3: Pregunta sobre Alcance de N1 (Manual de agente)
    const { data: chat3, error: ch3Err } = await adminSupabase
      .from("sesiones_chat")
      .insert({
        cliente_id: clienteJuan.id,
        nombre_cliente: `${clienteJuan.nombre} [${clienteJuan.empresa}]`,
        estado: "abierto",
        leido_agente: false,
        leido_cliente: true
      })
      .select()
      .single();

    if (ch3Err) throw ch3Err;

    const msgChat3 = {
      sesion_id: chat3.id,
      rol_remitente: "cliente",
      contenido: "Tengo un problema con la API del CRM de Gestiona2 y fallos en Webhooks. ¿El agente de nivel 1 me ayuda a solucionarlo de inmediato o estas fallas deben ser escaladas directamente?",
      remitente_id: clienteJuan.id
    };
    await adminSupabase.from("mensajes_chat").insert(msgChat3);

    console.log("🟢 Creadas 3 sesiones de chat de prueba con mensajes iniciales del cliente.");
    console.log("🏁 Proceso de seed de datos de prueba completado con éxito.");

  } catch (err) {
    console.error("❌ Error general al sembrar datos de prueba:", err.message || err);
  }
}

seedTestData();
