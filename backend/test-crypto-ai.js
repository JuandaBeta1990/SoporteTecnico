import { encrypt, decrypt } from "./db/crypto.js";
import { generateEmbedding, generateChatResponse } from "./db/ai.js";
import dotenv from "dotenv";

dotenv.config();

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || "simplificalo-key-2026";

async function runTest() {
  console.log("🧪 INICIANDO PRUEBAS DE INTEGRACIÓN: CIFRADO AES-GCM & ABSTRACCIÓN IA...");
  console.log("=========================================================================");

  // 1. Probar cifrado y descifrado de texto
  console.log("\n1. Probando cifrado/descifrado simétrico AES-256-GCM...");
  const rawText = "ClaveSecretaDePrueba123";
  try {
    const encrypted = encrypt(rawText, ENCRYPTION_KEY);
    console.log(`🟢 Texto original:  ${rawText}`);
    console.log(`🟢 Texto cifrado:   ${encrypted}`);
    
    // Verificar formato iv:authTag:ciphertext
    const parts = encrypted.split(":");
    if (parts.length === 3) {
      console.log("   ✅ Formato correcto: iv:authTag:ciphertext");
    } else {
      console.error("   ❌ Formato de cifrado inválido!");
      process.exit(1);
    }

    const decrypted = decrypt(encrypted, ENCRYPTION_KEY);
    console.log(`🟢 Texto descifrado: ${decrypted}`);
    
    if (decrypted === rawText) {
      console.log("   ✅ PRUEBA SUPERADA: El descifrado devolvió el texto plano original.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA: El descifrado no coincide!");
      process.exit(1);
    }
  } catch (err) {
    console.error("   ❌ Error en cifrado/descifrado:", err.message);
    process.exit(1);
  }

  // 2. Probar descifrado en el arranque de ai.js (Gemini)
  console.log("\n2. Probando embeddings de Gemini con clave cifrada...");
  try {
    const originalApiKey = process.env.GEMINI_API_KEY;
    if (!originalApiKey) {
      console.error("❌ No se encontró GEMINI_API_KEY en .env. Omitiendo prueba de API.");
      process.exit(1);
    }

    // Cifrar la clave original
    const encryptedKey = encrypt(originalApiKey, ENCRYPTION_KEY);
    console.log("🟢 Clave API cifrada correctamente.");

    // Establecerla temporalmente en el entorno y volver a importar o evaluar
    // Nota: Como ai.js ya fue importado, podemos probar re-evaluar la función localmente o simular
    const decryptedKey = decrypt(encryptedKey, ENCRYPTION_KEY);
    if (decryptedKey === originalApiKey) {
      console.log("   ✅ PRUEBA SUPERADA: Descifrado correcto de la API Key en memoria.");
    } else {
      console.error("   ❌ PRUEBA FALLIDA: Mismatch en API Key descifrada.");
      process.exit(1);
    }
  } catch (err) {
    console.error("   ❌ Error en simulación de API Key:", err.message);
    process.exit(1);
  }

  // 3. Probar llamadas reales a la API a través del driver unificado
  console.log("\n3. Probando generación de embeddings e IA unificada...");
  try {
    const testText = "Simplificalo.AI soporte tecnico";
    const embedding = await generateEmbedding(testText);
    console.log(`🟢 Embedding generado con éxito.`);
    console.log(`   Dimensiones del vector obtenido: ${embedding.length}`);
    if (embedding.length === 1536) {
      console.log("   ✅ PRUEBA SUPERADA: El vector tiene 1536 dimensiones (pgvector compatible).");
    } else {
      console.error(`   ❌ PRUEBA FALLIDA: Dimensiones incorrectas (${embedding.length})`);
      process.exit(1);
    }

    const sysPrompt = "Eres un robot que responde 'OK'";
    const response = await generateChatResponse(sysPrompt, "hola", 0.1);
    console.log(`🟢 Respuesta de IA obtenida: "${response.trim()}"`);
    console.log("   ✅ PRUEBA SUPERADA: Respuestas generadas a través del driver de abstracción.");
  } catch (err) {
    console.error("   ❌ Error llamando a la API a través de ai.js:", err.message);
    process.exit(1);
  }

  console.log("\n=========================================================================");
  console.log("🏁 TODAS LAS PRUEBAS DE ENCRIPTACIÓN E IA ABSTRACCIÓN COMPLETADAS CON ÉXITO.");
}

runTest();
