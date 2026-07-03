import { encrypt } from "./db/crypto.js";
import dotenv from "dotenv";

dotenv.config();

const keyMaterial = process.env.ENCRYPTION_KEY || "simplificalo-key-2026";
const textToEncrypt = process.argv[2];

if (!textToEncrypt) {
  console.log("\n❌ Uso: node encrypt-key.js \"<TEXTO_A_CIFRAR>\"");
  console.log("Puedes configurar ENCRYPTION_KEY en .env como tu contraseña maestra de cifrado.\n");
  process.exit(1);
}

try {
  const encrypted = encrypt(textToEncrypt, keyMaterial);
  console.log("\n==========================================================");
  console.log("🔒 TEXTO CIFRADO CON ÉXITO (AES-256-GCM):");
  console.log("----------------------------------------------------------");
  console.log(encrypted);
  console.log("==========================================================\n");
  if (!process.env.ENCRYPTION_KEY) {
    console.log("⚠️ NOTA: Usando contraseña de respaldo por defecto.");
    console.log("Te recomendamos configurar ENCRYPTION_KEY en tu archivo .env para producción.\n");
  }
} catch (err) {
  console.error("❌ Error cifrando el texto:", err.message);
}
