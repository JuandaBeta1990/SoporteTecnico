/**
 * Divide un bloque de texto en fragmentos (chunks) de longitud controlada con solapamiento (overlap)
 * para conservar coherencia semántica en los bordes de cada corte.
 * 
 * @param {string} text - El contenido de texto a trocear
 * @param {number} maxChunkSize - Límite aproximado de palabras por segmento (defecto: 450)
 * @param {number} overlap - Cantidad de palabras que se solapan entre segmentos contiguos (defecto: 70, ~15%)
 * @returns {Array<string>} Fragmentos resultantes
 */
export function chunkText(text, maxChunkSize = 450, overlap = 70) {
  if (!text || typeof text !== "string") return [];

  // Si el solapamiento es un float < 1, lo tratamos como porcentaje del tamaño del chunk
  const computedOverlap = overlap < 1 ? Math.floor(maxChunkSize * overlap) : Math.floor(overlap);

  // Normalizar espacios y saltos de línea para facilitar el procesamiento de palabras
  const normalizedText = text.replace(/\s+/g, " ").trim();
  const words = normalizedText.split(" ");
  
  if (words.length <= maxChunkSize) {
    return [normalizedText];
  }

  const chunks = [];
  let i = 0;
  
  while (i < words.length) {
    // Tomar un segmento de palabras
    const slice = words.slice(i, i + maxChunkSize);
    if (slice.length === 0) break;
    
    chunks.push(slice.join(" "));
    
    // Desplazar el puntero restando el solapamiento
    const step = maxChunkSize - computedOverlap;
    
    // Protección contra bucles infinitos en caso de solapamiento incorrecto
    if (step <= 0) {
      break;
    }

    if (i + maxChunkSize >= words.length) {
      break;
    }
    
    i += step;
  }
  
  return chunks;
}
