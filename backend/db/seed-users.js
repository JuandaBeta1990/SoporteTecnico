import { adminSupabase } from "./client.js";

const usersToCreate = [
  {
    email: "cliente@correo.com",
    password: "password123",
    nombre: "Juan Pérez",
    telefono: "+57 300 123 4567",
    empresa: "Constructora Los Andes",
    roleName: "cliente",
  },
  {
    email: "cliente.acme@correo.com",
    password: "password123",
    nombre: "Carlos Gómez",
    telefono: "+57 311 555 1234",
    empresa: "Acme Corporation",
    roleName: "cliente",
  },
  {
    email: "cliente.tech@correo.com",
    password: "password123",
    nombre: "María Rodríguez",
    telefono: "+57 322 444 5678",
    empresa: "Tech Solutions Inc.",
    roleName: "cliente",
  },
  {
    email: "cliente.nuevo@correo.com",
    password: "password123",
    nombre: "Lucas Silva",
    telefono: "+57 320 777 8899",
    empresa: "Empresa de Prueba",
    roleName: "cliente",
  },
  {
    email: "agente@correo.com",
    password: "password123",
    nombre: "Soporte Simplificalo (Agente Principal)",
    telefono: "+57 315 999 8888",
    empresa: "Simplificalo.AI",
    roleName: "agente",
  },
  {
    email: "agente.sofia@correo.com",
    password: "password123",
    nombre: "Sofía Pérez",
    telefono: "+57 315 111 2222",
    empresa: "Simplificalo.AI",
    roleName: "agente",
  },
  {
    email: "agente.diego@correo.com",
    password: "password123",
    nombre: "Diego López",
    telefono: "+57 315 333 4444",
    empresa: "Simplificalo.AI",
    roleName: "agente",
  },
  {
    email: "agente.nuevo@correo.com",
    password: "password123",
    nombre: "Laura Beltrán",
    telefono: "+57 316 444 5555",
    empresa: "Simplificalo.AI",
    roleName: "agente",
  }
];

async function seed() {
  console.log("🚀 Iniciando el proceso de seed de usuarios y perfiles en Supabase...");

  try {
    // 1. Obtener roles existentes de la BD para mapear los UUIDs
    const { data: roles, error: rolesError } = await adminSupabase
      .from("roles")
      .select("id, nombre_rol");

    if (rolesError) {
      throw new Error(`Error consultando roles: ${rolesError.message}`);
    }

    const roleMap = {};
    roles.forEach(r => {
      roleMap[r.nombre_rol.toLowerCase()] = r.id;
    });

    console.log("📋 Roles encontrados en la base de datos:", Object.keys(roleMap));

    // 2. Obtener lista de usuarios actuales en Supabase Auth
    const { data: { users }, error: listError } = await adminSupabase.auth.admin.listUsers();
    if (listError) {
      throw new Error(`Error listando usuarios de Auth: ${listError.message}`);
    }

    const existingUsersMap = {};
    users.forEach(u => {
      existingUsersMap[u.email.toLowerCase()] = u.id;
    });

    // 3. Crear/Actualizar cada usuario en la lista
    for (const u of usersToCreate) {
      const emailLower = u.email.toLowerCase();
      const roleId = roleMap[u.roleName.toLowerCase()];

      if (!roleId) {
        console.error(`❌ El rol '${u.roleName}' no existe en la BD. Saltando usuario ${u.email}.`);
        continue;
      }

      let userId = existingUsersMap[emailLower];

      if (userId) {
        console.log(`🔄 Usuario '${u.email}' ya existe en Auth (ID: ${userId}). Actualizando perfil...`);
      } else {
        console.log(`➕ Creando usuario '${u.email}' en Supabase Auth...`);
        const { data: createData, error: createError } = await adminSupabase.auth.admin.createUser({
          email: u.email,
          password: u.password,
          email_confirm: true,
          user_metadata: { nombre: u.nombre }
        });

        if (createError) {
          console.error(`❌ Error creando usuario ${u.email}:`, createError.message);
          continue;
        }

        userId = createData.user.id;
        console.log(`✨ Usuario creado exitosamente con ID: ${userId}`);
      }

      // Upsert perfil asociado
      const avatarUrl = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(u.nombre)}`;
      const { error: profileError } = await adminSupabase
        .from("perfiles")
        .upsert({
          id: userId,
          nombre: u.nombre,
          rol_id: roleId,
          telefono: u.telefono,
          empresa: u.empresa,
          avatar_url: avatarUrl,
          fecha_actualizacion: new Date().toISOString()
        });

      if (profileError) {
        console.error(`❌ Error guardando perfil de ${u.email}:`, profileError.message);
      } else {
        console.log(`✅ Perfil guardado correctamente para ${u.nombre} (${u.roleName})`);
      }
    }

    console.log("🏁 Proceso de seed de usuarios y perfiles completado con éxito.");
  } catch (err) {
    console.error("❌ Ocurrió un error general en el script de seed:", err.message || err);
  }
}

seed();
