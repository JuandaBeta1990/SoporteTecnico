import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getDeriveKey(keyMaterial) {
  if (!keyMaterial) {
    throw new Error("ENCRYPTION_KEY no configurada. Por favor define ENCRYPTION_KEY en tu archivo .env");
  }
  return crypto.scryptSync(keyMaterial, "salt-simplificalo-rag", 32);
}

/**
 * Cifra un texto plano utilizando AES-256-GCM.
 * Retorna un string en formato: ivHex:authTagHex:ciphertextHex
 * @param {string} text - Texto a cifrar
 * @param {string} keyMaterial - Contraseña o llave para derivación de 32 bytes
 * @returns {string} Texto cifrado
 */
export function encrypt(text, keyMaterial) {
  const key = getDeriveKey(keyMaterial);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  
  const authTag = cipher.getAuthTag().toString("hex");
  
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

/**
 * Descifra un texto cifrado con AES-256-GCM.
 * @param {string} encryptedText - Texto cifrado en formato ivHex:authTagHex:ciphertextHex
 * @param {string} keyMaterial - Contraseña o llave para derivación de 32 bytes
 * @returns {string} Texto plano original
 */
export function decrypt(encryptedText, keyMaterial) {
  const key = getDeriveKey(keyMaterial);
  const parts = encryptedText.split(":");
  if (parts.length !== 3) {
    throw new Error("Formato de cifrado inválido. Se esperaba iv:authTag:ciphertext");
  }
  
  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  
  return decrypted;
}
