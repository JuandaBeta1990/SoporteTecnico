import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { processDocument } from "./knowledge.js";
import { adminSupabase } from "./client.js";
import dotenv from "dotenv";

dotenv.config();

const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const MAX_RETRIES = 3;

let documentQueue = null;
let useRedis = false;
let redisConnection = null;

// Inicialización asíncrona en segundo plano para no bloquear el inicio del servidor
(async () => {
  try {
    redisConnection = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      connectTimeout: 1500, // Timeout rápido de 1.5s
      retryStrategy(times) {
        if (times > 1) return null; // Detener reintentos para fallback rápido
        return 500;
      }
    });

    // Silenciar errores durante el probe inicial
    redisConnection.on("error", () => {});

    await new Promise((resolve) => {
      redisConnection.once("ready", () => {
        useRedis = true;
        resolve();
      });
      redisConnection.once("error", () => {
        resolve();
      });
    });

    if (useRedis) {
      console.log("🚀 Redis detectado. Inicializando cola BullMQ para embeddings...");
      
      documentQueue = new Queue("document-processing", {
        connection: redisConnection,
        defaultJobOptions: {
          attempts: MAX_RETRIES,
          backoff: {
            type: "exponential",
            delay: 5000, // 5s, 10s, 20s...
          },
          removeOnComplete: true,
          removeOnFail: false
        }
      });

      const worker = new Worker("document-processing", async (job) => {
        const { documentId, textContent } = job.data;
        console.log(`[BullMQ] Procesando documento ${documentId} (intento ${job.attemptsMade + 1}/${MAX_RETRIES})...`);
        await processDocument(adminSupabase, documentId, textContent);
      }, {
        connection: new IORedis(REDIS_URL, { maxRetriesPerRequest: null }),
        concurrency: 2
      });

      worker.on("completed", (job) => {
        console.log(`[BullMQ] Documento ${job.data.documentId} completado con éxito.`);
      });

      worker.on("failed", (job, err) => {
        console.error(`[BullMQ] Documento ${job?.data?.documentId} falló permanentemente:`, err.message);
      });
    } else {
      console.log("⚠️ Redis no disponible. Usando cola en memoria local para embeddings con reintentos...");
      if (redisConnection) {
        redisConnection.disconnect();
      }
    }
  } catch (err) {
    console.log("⚠️ No se pudo inicializar la cola en segundo plano:", err.message);
  }
})();

// Cola en memoria local para fallback
const localQueue = [];
let localWorkerActive = false;

async function runLocalWorker() {
  if (localWorkerActive) return;
  localWorkerActive = true;

  while (localQueue.length > 0) {
    const job = localQueue.shift();
    const { documentId, textContent, attempts } = job;

    try {
      console.log(`[MemoryQueue] Procesando documento ${documentId} (intento ${attempts}/${MAX_RETRIES})...`);
      await processDocument(adminSupabase, documentId, textContent);
      console.log(`[MemoryQueue] Documento ${documentId} completado con éxito.`);
    } catch (err) {
      console.error(`[MemoryQueue] Error procesando documento ${documentId}:`, err.message);
      
      if (attempts < MAX_RETRIES) {
        const nextAttempts = attempts + 1;
        const delay = Math.pow(2, nextAttempts) * 1000 + 3000; // ~5s, 7s, 11s...
        console.log(`[MemoryQueue] Reintentando documento ${documentId} en ${delay / 1000}s...`);
        
        setTimeout(() => {
          localQueue.push({ documentId, textContent, attempts: nextAttempts });
          runLocalWorker();
        }, delay);
      } else {
        console.error(`[MemoryQueue] Documento ${documentId} falló permanentemente tras ${MAX_RETRIES} intentos.`);
      }
    }
  }

  localWorkerActive = false;
}

/**
 * Encola un documento para su procesamiento en segundo plano (embeddings y fragmentación).
 * @param {string} documentId - ID del documento en la base de datos
 * @param {string} textContent - Contenido de texto a procesar
 */
export async function enqueueDocumentProcessing(documentId, textContent) {
  // Asegurar que el estado inicial en la base de datos sea 'pending'
  await adminSupabase
    .from("knowledge_documents")
    .update({ status: "pending", error_message: null })
    .eq("id", documentId);

  if (useRedis && documentQueue) {
    await documentQueue.add("process-embeddings", { documentId, textContent });
    console.log(`[Queue] Documento ${documentId} encolado en BullMQ.`);
  } else {
    localQueue.push({ documentId, textContent, attempts: 1 });
    console.log(`[Queue] Documento ${documentId} encolado en memoria local.`);
    setTimeout(() => runLocalWorker(), 50);
  }
}
