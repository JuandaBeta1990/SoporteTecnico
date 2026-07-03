import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";
import { Anthropic } from "@anthropic-ai/sdk";
import { decrypt } from "./crypto.js";
import dotenv from "dotenv";

dotenv.config();

const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
const encryptionKey = process.env.ENCRYPTION_KEY || "simplificalo-key-2026";

// Función de obtención/descifrado de clave API
function getDecryptedKey(envVarName) {
  const rawValue = process.env[envVarName];
  if (!rawValue) return null;
  try {
    if (rawValue.includes(":") && rawValue.split(":").length === 3) {
      console.log(`🔒 Descifrando clave de entorno ${envVarName} usando AES-256-GCM...`);
      return decrypt(rawValue, encryptionKey);
    }
  } catch (err) {
    console.error(`❌ Error al descifrar ${envVarName}:`, err.message);
    throw new Error(`No se pudo descifrar la clave de entorno ${envVarName}. Verifica tu ENCRYPTION_KEY.`);
  }
  return rawValue;
}

// Inicializar clientes según el proveedor activo
let activeProvider = provider;

console.log(`🤖 Proveedor de IA configurado: ${activeProvider.toUpperCase()}`);

// Resolver claves e inicializar SDKs
let geminiKey = getDecryptedKey("GEMINI_API_KEY");
let openaiKey = getDecryptedKey("OPENAI_API_KEY");
let anthropicKey = getDecryptedKey("CLAUDE_API_KEY") || getDecryptedKey("ANTHROPIC_API_KEY");

// Inicializador por defecto en base al proveedor
let genAI = null;
let openaiClient = null;
let anthropicClient = null;

if (geminiKey) {
  genAI = new GoogleGenerativeAI(geminiKey);
}
if (openaiKey) {
  openaiClient = new OpenAI({ apiKey: openaiKey });
}
if (anthropicKey) {
  anthropicClient = new Anthropic({ apiKey: anthropicKey });
}

/**
 * Genera un vector de embedding para un bloque de texto.
 * Mantiene la firma uniforme (1536 dimensiones) independientemente del proveedor.
 * @param {string} text - Texto de entrada
 * @returns {Promise<Array<number>>} El vector resultante
 */
export async function generateEmbedding(text) {
  const cleanText = text.replace(/\n/g, " ").trim();

  // Si el proveedor activo es OpenAI, usamos text-embedding-3-small
  if (activeProvider === "openai") {
    if (!openaiClient) throw new Error("OPENAI_API_KEY no configurada o no se pudo descifrar.");
    const response = await openaiClient.embeddings.create({
      model: "text-embedding-3-small",
      input: cleanText
    });
    return response.data[0].embedding;
  }

  // De lo contrario (Gemini o Claude que no tiene embeddings nativos), usamos gemini-embedding-2
  if (!genAI) throw new Error("GEMINI_API_KEY no configurada o no se pudo descifrar.");
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-2" });
  const result = await model.embedContent({
    content: { parts: [{ text: cleanText }] },
    outputDimensionality: 1536
  });
  if (!result.embedding || !result.embedding.values) {
    throw new Error("No se pudo obtener el vector de embedding desde la API de Gemini.");
  }
  return result.embedding.values;
}

/**
 * Genera vectores de embedding para un lote de textos de forma paralela.
 * @param {Array<string>} texts - Lista de textos
 * @returns {Promise<Array<Array<number>>>} Lista de vectores resultante
 */
export async function generateEmbeddings(texts) {
  if (texts.length === 0) return [];
  const promises = texts.map(t => generateEmbedding(t));
  return Promise.all(promises);
}

/**
 * Genera una respuesta conversacional factual basada en un system prompt (RAG).
 * @param {string} systemPrompt - Prompt del sistema
 * @param {string} question - Pregunta del usuario
 * @param {number} temperature - Temperatura del modelo
 * @returns {Promise<string>} La respuesta generada
 */
export async function generateChatResponse(systemPrompt, question, temperature = 0.2) {
  if (activeProvider === "openai") {
    if (!openaiClient) throw new Error("OPENAI_API_KEY no configurada o no se pudo descifrar.");
    const response = await openaiClient.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: question }
      ],
      temperature: temperature,
      max_tokens: 1024
    });
    return response.choices[0].message.content || "";
  }

  if (activeProvider === "claude") {
    if (!anthropicClient) throw new Error("CLAUDE_API_KEY o ANTHROPIC_API_KEY no configurada.");
    const response = await anthropicClient.messages.create({
      model: "claude-3-5-sonnet-latest",
      max_tokens: 1024,
      temperature: temperature,
      system: systemPrompt,
      messages: [{ role: "user", content: question }]
    });
    return response.content[0].text || "";
  }

  // Gemini (Por defecto)
  if (!genAI) throw new Error("GEMINI_API_KEY no configurada o no se pudo descifrar.");
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      temperature: temperature,
      maxOutputTokens: 1024
    },
    systemInstruction: systemPrompt
  });

  const chat = model.startChat();
  const result = await chat.sendMessage(question);
  return result.response.text() || "";
}
