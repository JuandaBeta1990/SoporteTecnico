import { adminSupabase } from "./client.js";

const faqs = [
  {
    titulo: "¿Cómo restablezco mi contraseña?",
    categoria: "Acceso y Permisos",
    resumen: "Instrucciones detalladas para restablecer o cambiar tu contraseña de acceso al portal.",
    contenido: "Haz clic en <b>\"Olvidé mi contraseña\"</b> en la página de inicio de sesión y sigue las instrucciones enviadas a tu correo registrado. Si no recibes el correo en 5 minutos, revisa tu carpeta de spam. Si el problema persiste, crea un ticket de soporte con la categoría <b>\"Acceso y cuenta\"</b>."
  },
  {
    titulo: "¿Cuánto tiempo tarda en responder el soporte?",
    categoria: "Otro",
    resumen: "Conoce los niveles de acuerdo de nivel de servicio (SLA) para cada nivel de prioridad.",
    contenido: "Los tiempos dependen de la prioridad asignada a tu ticket (según política <b>TEC-SOP-POL-011</b>):<br/>- P1 CRÍTICA (Sistema inoperante): 1h respuesta / 4h resolución.<br/>- P2 ALTA (Falla principal): 4h respuesta / 8h resolución.<br/>- P3 MEDIA (Degradación parcial): 8h respuesta / 24h resolución.<br/>- P4 BAJA (Consultas generales): 24h respuesta / 72h resolución.<br/>* Los tiempos corren en horario hábil UTC-5 (Colombia), Lunes a Viernes de 8:00 AM a 6:00 PM."
  },
  {
    titulo: "¿Cómo actualizo mi plan de suscripción?",
    categoria: "Otro",
    resumen: "Pasos para cambiar tu plan de suscripción o solicitar modificaciones contractuales.",
    contenido: "Para actualizar, cambiar o cancelar tu plan de suscripción, crea un ticket de soporte con la categoría <b>\"Facturación y Planes\"</b> e indica el cambio que deseas realizar. Nuestro equipo te contactará para gestionar el proceso. Los cambios de plan tienen una vigencia de hasta <b>72 horas hábiles</b> para su procesamiento. Nota: los cambios de alcance que impliquen nuevas funcionalidades se gestionan como proyectos independientes."
  },
  {
    titulo: "¿Puedo compartir mi cuenta con otros usuarios?",
    categoria: "Seguridad",
    resumen: "Política de seguridad referente al uso compartido de cuentas y credenciales del portal.",
    contenido: "<b>No.</b> Según nuestra política de soporte (TEC-SOP-POL-011, §10), el cliente se compromete a <b>no compartir las credenciales del portal con personas no autorizadas</b>. Cada empresa debe designar un punto de contacto técnico oficial. Si necesitas habilitar acceso para múltiples personas de tu equipo, contáctanos para configurar usuarios adicionales según tu plan."
  },
  {
    titulo: "¿Qué información debo incluir al abrir un ticket?",
    categoria: "Otro",
    resumen: "Guía de los datos requeridos para que tu solicitud sea atendida rápidamente.",
    contenido: "Para que tu ticket sea atendido sin demoras, incluye: <b>(1)</b> Descripción detallada del problema. <b>(2)</b> Servicio o funcionalidad afectada. <b>(3)</b> Nivel de impacto estimado (¿afecta toda la operación o solo parte?). <b>(4)</b> Pasos para reproducir el error. <b>(5)</b> Capturas de pantalla o logs cuando aplique. Los tickets incompletos pueden generar demoras en la asignación de prioridad."
  },
  {
    titulo: "¿Cómo sé si mi ticket fue escalado a un nivel superior?",
    categoria: "Otro",
    resumen: "Flujo de notificaciones y asignación para tickets que requieren atención especializada.",
    contenido: "Recibirás una <b>notificación automática por correo electrónico</b> cada vez que tu ticket sea escalado. El correo incluirá el nombre del nuevo responsable asignado (Técnico Especializado N2 o Gerencia Técnica N3) y el nuevo tiempo estimado de resolución. También podrás ver el historial de escalamientos haciendo clic en <b>\"Trazabilidad\"</b> desde la vista de tu ticket."
  },
  {
    titulo: "¿Cómo puedo adjuntar archivos o logs a mi solicitud?",
    categoria: "Software",
    resumen: "Límites y formatos soportados para subir archivos y evidencias gráficas en tus tickets.",
    contenido: "Puedes adjuntar capturas de pantalla, archivos LOG o documentos PDF directamente en el formulario de creación o en la sección de <b>\"Comentarios\"</b> de un ticket ya abierto. Límite por archivo es de <b>10MB</b>. Para archivos más pesados, te recomendamos compartir un enlace seguro de nube."
  },
  {
    titulo: "¿Qué sucede si necesito soporte fuera del horario hábil?",
    categoria: "Otro",
    resumen: "Procedimiento de atención para solicitudes registradas en fines de semana o días festivos.",
    contenido: "Nuestro horario estándar es de <b>Lunes a Viernes de 8:00 AM a 6:00 PM (GMT-5)</b>. Las solicitudes registradas fuera de este horario serán procesadas al inicio del siguiente día hábil. Para clientes con contratos de <b>Soporte 24/7</b>, los tickets críticos (P1) son atendidos de forma inmediata por el equipo de guardia."
  },
  {
    titulo: "¿Ofrecen soporte presencial en mis instalaciones?",
    categoria: "Otro",
    resumen: "Condiciones y políticas sobre la atención presencial de técnicos de soporte.",
    contenido: "Nuestra política prioriza el <b>soporte remoto</b> por eficiencia y trazabilidad. El soporte presencial está sujeto a los términos de tu contrato y se gestiona únicamente para incidentes que no puedan resolverse de forma virtual. Los costos de desplazamiento no están incluidos en la póliza estándar de soporte."
  },
  {
    titulo: "¿Cómo puedo calificar la calidad del soporte?",
    categoria: "Otro",
    resumen: "Cómo completar las encuestas de satisfacción al cierre de cada ticket.",
    contenido: "Al cerrarse cada ticket, el sistema te enviará una <b>encuesta rápida de satisfacción</b>. Tu calificación es fundamental para nuestros indicadores internos de calidad y nos ayuda a mejorar continuamente el servicio que te brindamos."
  }
];

async function seedFAQ() {
  console.log("🚀 Iniciando seed de artículos de preguntas frecuentes (FAQ)...");

  try {
    // 1. Verificar si ya existen artículos en articulos_kb
    const { count, error: countError } = await adminSupabase
      .from("articulos_kb")
      .select("*", { count: "exact", head: true });

    if (countError) throw countError;

    // Delete previous test articles to ensure clean seed
    const { error: delError } = await adminSupabase
      .from("articulos_kb")
      .delete()
      .like("titulo", "%Artículo de Integración%");

    if (delError) throw delError;

    // 2. Obtener un autor (Agente o Administrador)
    const { data: roles, error: rolesError } = await adminSupabase
      .from("roles")
      .select("id, nombre_rol")
      .in("nombre_rol", ["agente", "administrador"]);

    if (rolesError) throw rolesError;
    const roleIds = roles.map(r => r.id);

    const { data: perfiles, error: perfError } = await adminSupabase
      .from("perfiles")
      .select("id, nombre")
      .in("rol_id", roleIds)
      .limit(1);

    if (perfError) throw perfError;

    let autorId = perfiles && perfiles[0]?.id;

    if (!autorId) {
      // Intentar obtener cualquier perfil si no hay agentes/admins
      const { data: todosPerfiles, error: allError } = await adminSupabase
        .from("perfiles")
        .select("id, nombre")
        .limit(1);
      
      if (allError) throw allError;
      autorId = todosPerfiles && todosPerfiles[0]?.id;
    }

    if (!autorId) {
      console.error("❌ Error: No se encontró ningún perfil de usuario en la base de datos para asignar como autor. Ejecuta 'node db/seed-users.js' primero.");
      return;
    }

    console.log(`👤 Autor asignado para artículos: (ID: ${autorId})`);

    // 3. Obtener categorías
    const { data: categorias, error: catError } = await adminSupabase
      .from("categorias")
      .select("id, nombre_categoria");

    if (catError) throw catError;

    const catMap = {};
    categorias.forEach(c => {
      catMap[c.nombre_categoria] = c.id;
    });

    // 4. Preparar inserciones
    const insertData = faqs.map(faq => {
      const catId = catMap[faq.categoria] || catMap["Otro"] || null;
      return {
        titulo: faq.titulo,
        resumen: faq.resumen,
        contenido: faq.contenido,
        categoria_id: catId,
        autor_id: autorId,
        publicado: true,
        vistas: Math.floor(Math.random() * 50) + 5,
        util_count: Math.floor(Math.random() * 10),
        etiquetas: ["faq", faq.categoria.toLowerCase()]
      };
    });

    // 5. Insertar artículos
    const { data, error: insertError } = await adminSupabase
      .from("articulos_kb")
      .insert(insertData)
      .select();

    if (insertError) throw insertError;

    console.log(`🟢 Éxito: Se han creado ${data.length} artículos de Preguntas Frecuentes en la tabla 'articulos_kb'.`);
  } catch (err) {
    console.error("❌ Error durante el seed de artículos:", err.message || err);
  }
}

seedFAQ();
