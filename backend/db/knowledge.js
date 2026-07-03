import { adminSupabase } from "./client.js";
import { generateEmbedding, generateEmbeddings, generateChatResponse } from "./ai.js";
import { chunkText } from "../middleware/chunking.js";

// ========== KNOWLEDGE BASES ==========

export async function getKnowledgeBases(supabase) {
  const { data, error } = await supabase
    .from("knowledge_bases")
    .select("*")
    .order("nombre", { ascending: true });
    
  if (error) throw error;
  return data || [];
}

export async function createKnowledgeBase(supabase, name, description) {
  const { data, error } = await supabase
    .from("knowledge_bases")
    .insert({
      nombre: name,
      descripcion: description
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteKnowledgeBase(supabase, id) {
  const { error } = await supabase
    .from("knowledge_bases")
    .delete()
    .eq("id", id);
    
  if (error) throw error;
  return { success: true };
}

// ========== DOCUMENTS ==========

export async function getDocuments(supabase, knowledgeBaseId) {
  const { data, error } = await supabase
    .from("knowledge_documents")
    .select("*")
    .eq("knowledge_base_id", knowledgeBaseId)
    .order("fecha_creacion", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createDocument(supabase, { knowledgeBaseId, nombre, fileType, fileUrl, fileSize, aplicacionId }) {
  const { data, error } = await supabase
    .from("knowledge_documents")
    .insert({
      knowledge_base_id: knowledgeBaseId,
      nombre,
      file_type: fileType,
      file_url: fileUrl || null,
      file_size: fileSize || null,
      status: "pending",
      aplicacion_id: aplicacionId || null
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteDocument(supabase, id) {
  const { error } = await supabase
    .from("knowledge_documents")
    .delete()
    .eq("id", id);

  if (error) throw error;
  return { success: true };
}

// ========== PROCESSING DOCUMENT CHUNKS & EMBEDDINGS ==========

export async function processDocument(supabase, documentId, textContent) {
  // 1. Set status to processing in admin context
  await adminSupabase
    .from("knowledge_documents")
    .update({ status: "processing", error_message: null })
    .eq("id", documentId);

  try {
    // Verify document exists
    const { data: doc, error: docError } = await adminSupabase
      .from("knowledge_documents")
      .select("id, nombre")
      .eq("id", documentId)
      .single();

    if (docError || !doc) {
      throw new Error("El documento no existe.");
    }

    // 2. Fragment text into chunks using overlapping chunking algorithm
    const chunks = chunkText(textContent, 450, 0.15); // ~450 words per chunk with 15% overlap
    
    if (chunks.length === 0) {
      throw new Error("El contenido del documento está vacío o no contiene texto legible.");
    }

    // 3. Generate embeddings in batches from OpenAI Model
    const embeddings = await generateEmbeddings(chunks);

    // 4. Batch insert chunks formatted for PGVector vector type
    const chunksToInsert = chunks.map((content, idx) => ({
      document_id: documentId,
      content: content,
      embedding: `[${embeddings[idx].join(",")}]`, // PGVector text representation format
      tokens: Math.ceil(content.length / 4), // Approximate character-based token length
      metadata: {
        index: idx,
        document_name: doc.nombre
      }
    }));

    const { error: insertError } = await adminSupabase
      .from("knowledge_chunks")
      .insert(chunksToInsert);

    if (insertError) throw insertError;

    // 5. Mark document processing as completed
    await adminSupabase
      .from("knowledge_documents")
      .update({
        status: "completed",
        chunks_count: chunks.length
      })
      .eq("id", documentId);

    return { success: true, chunksCount: chunks.length };

  } catch (err) {
    console.error(`Error procesando documento ${documentId}:`, err.message);

    // Mark document processing as error
    await adminSupabase
      .from("knowledge_documents")
      .update({
        status: "error",
        error_message: err.message || "Error desconocido durante la generación de embeddings"
      })
      .eq("id", documentId);

    throw err;
  }
}

// ========== VECTOR MATCHING SEARCH ==========

export async function searchKnowledge(supabase, knowledgeBaseId, query, limit = 5, aplicacionId = null) {
  // 1. Generate query vector embedding
  const queryEmbedding = await generateEmbedding(query);
  const embeddingString = `[${queryEmbedding.join(",")}]`;

  // 2. Call Supabase RPC similarity search
  const rpcName = aplicacionId ? "kb_buscar" : "search_knowledge";
  const rpcParams = {
    p_knowledge_base_id: knowledgeBaseId,
    p_embedding: embeddingString,
    p_limit: limit
  };
  if (aplicacionId) {
    rpcParams.p_aplicacion_id = aplicacionId;
  }

  const { data, error } = await supabase.rpc(rpcName, rpcParams);

  if (error) {
    console.error("RPC Search error:", error.message);
    throw error;
  }

  return data || [];
}

// ========== RAG QUERY WITH CONFIDENCE THRESHOLD & ESCALATION ==========

export async function queryWithContext(supabase, knowledgeBaseId, question, confidenceThreshold = 0.7, aplicacionId = null) {
  // 1. Fetch matching vector chunks
  const results = await searchKnowledge(supabase, knowledgeBaseId, question, 5, aplicacionId);

  // 2. Filter matching chunks based on similarity confidence threshold
  const filteredResults = results.filter(r => r.similarity >= confidenceThreshold);

  // 3. Escalation fallback if similarity is below the threshold (Anti-pattern correction #9 & #12)
  if (filteredResults.length === 0) {
    return {
      answer: "Lo siento, no encontré información con suficiente confianza en mi base de conocimientos para responder a tu pregunta. Procederé a transferir tu consulta a uno de nuestros agentes de soporte humano para atenderte directamente.",
      escalate: true,
      sources: []
    };
  }

  // 4. Construct context text from high-confidence sources
  const context = filteredResults
    .map((r, idx) => `[${idx + 1}] (Documento ID: ${r.metadata?.document_name || "Desconocido"}):\n${r.content}`)
    .join("\n\n");

  const systemPrompt = `Eres un asistente de soporte técnico automatizado inteligente para la plataforma Simplificalo.AI.
Tu tarea es responder a la pregunta del usuario utilizando ÚNICAMENTE la base de conocimiento provista en el CONTEXTO.

CONSTRICCIONES DE COMPORTAMIENTO:
1. Responde de forma precisa, directa y educada.
2. Si la respuesta no se puede deducir del CONTEXTO, di de forma amable que no dispones de esa información y no intentes inventar datos o alucinar respuestas.
3. Debes citar obligatoriamente las fuentes en tus oraciones indicando al final de cada afirmación el número de fuente correspondiente con su índice numérico entre corchetes, ej: "Las conexiones VPN deben usar el protocolo L2TP [1]".

CONTEXTO DISPONIBLE:
${context}`;

  // 5. Generate completion response with low-temperature (0.2)
  const answer = await generateChatResponse(systemPrompt, question, 0.2);

  const sources = filteredResults.map((r, idx) => ({
    index: idx + 1,
    documentName: r.metadata?.document_name || "Documento",
    similarity: Number(r.similarity.toFixed(4))
  }));

  // Append formatted source citations at the bottom of the answer for the client (Acceptance Criteria #1)
  let answerWithSources = answer;
  if (sources.length > 0) {
    const citationsText = sources.map(s => `[${s.index}] ${s.documentName}`).join("\n");
    answerWithSources += `\n\nFuentes:\n${citationsText}`;
  }

  return {
    answer: answerWithSources,
    escalate: false,
    sources
  };
}
