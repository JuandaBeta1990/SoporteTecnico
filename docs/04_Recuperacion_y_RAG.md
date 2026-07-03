# Épica E4: Recuperación y RAG (Retrieval-Augmented Generation)

Este documento detalla la implementación del pipeline de generación aumentada por recuperación, la parametrización de temperatura factual, el filtrado de confianza y la arquitectura de cifrado simétrico para llaves API de Inteligencia Artificial.

---

## 1. Endpoint de Búsqueda Semántica [KB-08]
Se expuso la ruta `POST /api/knowledge/search` para permitir búsquedas semánticas manuales y diagnósticas. 
- **Flujo**:
  1. Recibe la consulta en texto plano (`question`) junto con el `knowledgeBaseId` y el `confidenceThreshold`.
  2. Genera el vector de embedding correspondiente a la consulta del usuario invocando al driver unificado de IA.
  3. Llama a la función de base de datos `kb_buscar` pasando los parámetros correspondientes.
  4. Devuelve los fragmentos ordenados por porcentaje de similitud junto con el nombre del documento original.

---

## 2. Servicio RAG con Citación y Control de Umbrales [KB-09]
El pipeline de generación RAG implementado en [knowledge.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/knowledge.js) aplica controles estrictos para evitar alucinaciones en las respuestas del bot:

1. **Inyección de Contexto**: Se toman los fragmentos devueltos por `kb_buscar` que superaron el umbral de similitud configurado (por defecto `0.7` o 70%).
2. **Prompts del Sistema Estrictos**: Se instruye al modelo para que responda **únicamente** utilizando los fragmentos proporcionados en el contexto. Si no encuentra la respuesta, debe responder explícitamente que no sabe la respuesta y solicitar la derivación a un agente humano.
3. **Cita de Fuentes**: Cada fragmento inyectado en el contexto se etiqueta numéricamente (ej. `[1]`, `[2]`). El LLM escribe su respuesta citando al final de sus afirmaciones el número del documento fuente del cual extrajo el dato.
4. **Formateo de Fuentes**: Se añade al final de la respuesta un bloque legible con los nombres de los archivos correspondientes a cada índice:
   ```
   Para configurar tu correo en Android, ve a Ajustes > Cuentas y pulsa "Añadir cuenta" [1].

   Fuentes:
   [1] Manual de Configuración de Correo Móvil.txt
   ```
5. **Temperatura Factual**: Se configura la llamada al modelo con una temperatura baja de `0.2` para reducir la creatividad del LLM y forzarlo a ser estrictamente factual.
6. **Umbral de Confianza**: Si la similitud del fragmento con mayor puntuación es inferior al umbral mínimo, el servicio aborta la generación de texto y devuelve una bandera `{ escalate: true }`, evitando inventar respuestas erróneas.

---

## 3. Abstracción del Proveedor de IA [KB-10]
Para evitar el acoplamiento a una sola API (OpenAI / Claude / Gemini), se desarrolló un controlador unificado en [ai.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/ai.js).
- **Flexibilidad**: La elección del modelo se realiza dinámicamente mediante variables de configuración. Cambiar de Gemini a OpenAI o Claude solo requiere cambiar el valor de configuración en el panel, sin necesidad de modificar el código de ingesta o búsqueda.
- **Implementación actual**: Por defecto, utiliza el modelo `GEMINI` con soporte para generación de texto y embeddings pgvector de 1536 dimensiones.

---

## 4. Cifrado Real de API Keys (AES-256-GCM) [KB-10]
Para almacenar credenciales de modelos de IA de terceros en la base de datos de manera segura y confidencial, se desarrolló un servicio de cifrado simétrico en [crypto.js](file:///c:/Users/juand/OneDrive/Desktop/SoporteTecnicoSimplificalo/backend/db/crypto.js) que utiliza el estándar criptográfico **AES-256-GCM** (no codificación simple Base64).

### Detalles de la Implementación:
- **AES-256-GCM**: Proporciona confidencialidad y autenticación de integridad de datos (Authenticated Encryption con etiqueta de autenticación).
- **Formato de Almacenamiento**: Las cadenas cifradas se guardan en la base de datos bajo el formato unificado `iv:authTag:ciphertext` codificado en hexadecimal:
  - **IV (Vector de Inicialización)**: 12 bytes aleatorios únicos por cada operación de cifrado para garantizar que cifrar el mismo texto dos veces resulte en salidas completamente distintas.
  - **Auth Tag (Etiqueta de Autenticación)**: 16 bytes generados por GCM para verificar la autenticidad e integridad del mensaje cifrado al descifrarlo.
  - **Ciphertext (Texto Cifrado)**: El payload secreto cifrado.

### Código de Cifrado y Descifrado:
```javascript
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const SALT_LENGTH = 64;

export function encrypt(text, secretKey) {
  // Derivación de clave simétrica PBKDF2
  const key = crypto.pbkdf2Sync(secretKey, 'simplificalo-salt', 100000, 32, 'sha256');
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag().toString('hex');
  
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decrypt(encryptedText, secretKey) {
  const parts = encryptedText.split(':');
  if (parts.length !== 3) throw new Error('Formato cifrado inválido');
  
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  
  const key = crypto.pbkdf2Sync(secretKey, 'simplificalo-salt', 100000, 32, 'sha256');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
```
Esto asegura que si la base de datos de Supabase se ve comprometida, ningún atacante pueda obtener las claves API originales sin acceso a la clave maestra `ENCRYPTION_KEY` definida en el servidor.
