# Épica E5: Soporte Autónomo

Esta sección documenta la integración de los flujos finales de interacción autónoma del sistema: el modo copiloto para agentes, la lógica de derivación inteligente, la alimentación automática del conocimiento por tickets resueltos y la automatización final del modo autoservicio para el cliente.

---

## 1. Modo Copiloto para Agentes [KB-11]
El sistema asiste a los agentes humanos proporcionándoles respuestas automáticas basadas en la base de conocimientos que pueden revisar, editar o descartar.

- **Flujo**:
  1. Al abrir la interfaz de chats (`chats.astro`), se detecta el mensaje entrante del cliente.
  2. Se realiza una consulta semántica silenciosa en segundo plano. Si existe una respuesta con suficiente similitud, se carga en un panel lateral de sugerencias.
  3. El agente cuenta con botones rápidos para **Copiar** o **Insertar** la respuesta en el cuadro de texto.
  4. **Seguimiento**: Para medir el rendimiento del RAG, se registran las interacciones del agente en la tabla `copilot_suggestions`. Cuando el agente envía la respuesta sugerida, el estado se actualiza a `used` (utilizado); si decide escribir una respuesta distinta, cambia a `discarded` (descartado).

---

## 2. Lógica de Escalamiento a Humano [KB-12]
Si el modelo RAG no encuentra una respuesta adecuada con un nivel de confianza óptimo en la base de conocimientos, se activa el escalamiento a soporte humano en lugar de alucinar:

- **Detección**: Si la máxima similitud de coseno devuelta por `kb_buscar` es inferior al umbral (`0.7` o 70%), el motor retorna `{ escalate: true }`.
- **Acción**:
  1. Se le envía al cliente un mensaje predefinido y empático: *"Lo siento, no he podido encontrar una respuesta con la confianza suficiente en nuestra base de conocimientos. Estoy transfiriendo tu caso a uno de nuestros agentes de soporte..."*.
  2. La sesión de chat (`sesiones_chat`) se desasigna removiendo el `agente_id` (vuelve a quedar en `null`).
  3. Se marca la sesión como no leída para agentes (`leido_agente: false`), reincorporándola a la cola de atención prioritaria de la consola administrativa.
  4. Se crea un registro en la tabla `escalaciones_chat` guardando el historial de la pregunta que no pudo ser resuelta y la similitud del fragmento más cercano, permitiendo a los administradores identificar brechas de conocimiento.

---

## 3. Ingesta Automática de Tickets Resueltos [KB-13]
El sistema aprende continuamente del historial de tickets solucionados por humanos para enriquecer la base de datos de conocimiento de manera automática.

- **Mecanismo**:
  - Al cambiar el estado de un ticket a `resuelto` (`resolved`), el backend evalúa si cuenta con las características mínimas para ser ingerido.
- **Filtros de Calidad**:
  - **Longitud**: La solución redactada por el agente debe tener al menos 100 caracteres para evitar ingestas de saludos u oraciones cortas.
  - **Calificación**: Si el cliente califica el ticket, solo se procesan soluciones asociadas a calificaciones de satisfacción de 4 o 5 estrellas.
  - **Tipo de Fuente**: Los fragmentos ingeridos de esta forma se guardan en la base de datos etiquetados en la columna `tipo_fuente` como `ticket_resuelto`, diferenciándolos de los documentos oficiales cargados por la administración.

---

## 4. Modo Autoservicio al Cliente [KB-14]
El modo autoservicio permite exponer el motor RAG de forma directa al cliente final a través del chat en vivo, respondiendo de manera autónoma sin intervención humana inicial.

- **Control de Activación**: En el panel administrativo de la base de conocimientos (`kb.astro`), se añadió la interfaz de control de autoservicio que permite a los supervisores encender o apagar esta funcionalidad para cada base.
- **Validación del Estado**: Antes de emitir una respuesta automática a un mensaje de cliente en `server.js`, el backend consulta si la base de conocimientos por defecto tiene el flag `autoservicio_activo` habilitado. Si está inactivo, el bot permanece en silencio para el cliente, funcionando únicamente en modo Copiloto para el agente en el panel interno.
- **Visualización de Métricas de Calidad**: La interfaz de administración carga en tiempo real la tasa de aceptación del copiloto recuperada del endpoint `/api/knowledge/bases/:id/metrics`:
  $$\text{Tasa de Aceptación} = \frac{\text{Sugerencias Usadas}}{\text{Sugerencias Usadas} + \text{Sugerencias Descartadas}}$$
  - **Alta (Listo para Autoservicio)**: $\ge 70\%$. El sistema muestra un indicador visual en color verde, validando que la calidad del RAG es óptima para activarse directo al cliente.
  - **Media**: $40\% - 69\%$. Indicador naranja que sugiere seguir enriqueciendo la base con documentos.
  - **Baja**: $< 40\%$. Indicador rojo que desaconseja la activación automática.
  - **Sin datos**: Si no se han registrado sugerencias para evaluar.

- **Formateo de Burbujas**: La clase `whitespace-pre-wrap` agregada en `LiveChatWidget.astro` asegura que la respuesta autónoma mantenga la estructura de espaciado y saltos de línea para mostrar las citas de fuentes de forma organizada.
