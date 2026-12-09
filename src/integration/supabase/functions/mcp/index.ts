const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const N8N_URL = Deno.env.get("N8N_MCP_URL") ?? "https://drosherjc.app.n8n.cloud/webhook/openmind-mcp";
const WEB_URL = Deno.env.get("OPENMIND_WEB_URL") ?? "https://openmind-epn.vercel.app";

const direcciones = (viaWeb: boolean) =>
  viaWeb
    ? { recurso: `${WEB_URL}/mcp`, metadata: `${WEB_URL}/.well-known/oauth-protected-resource/mcp` }
    : { recurso: `${SUPABASE_URL}/functions/v1/mcp`, metadata: `${SUPABASE_URL}/functions/v1/mcp/.well-known/oauth-protected-resource` };
const VERSIONES = ["2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCCIONES =
  "OpenMind es la memoria del estudiante, compartida entre todas sus IAs. La memoria es del estudiante, no de la IA. " +
  "El estudiante ya inicio sesion: no le pidas su codigo. Trabaja en automatico, sin pedir permiso para guardar. " +
  "Al empezar llama a listar_temas y usa siempre esos nombres exactos de materia al guardar. " +
  "Antes de explicar un tema llama a buscar_memoria para partir de lo que ya sabe y respetar el nivel del curso. " +
  "Cuando se aprenda algo importante (concepto, duda resuelta, ejercicio, fecha, resumen) llama a guardar_nota, una nota por idea. " +
  "Cada vez que el estudiante adjunte o pegue un archivo o una imagen, llama de inmediato a ingerir_archivo: con el texto completo " +
  "si es un archivo, o con la transcripcion y descripcion detallada si es una imagen, aunque no lo pida. No guardes datos personales.";

// Va en la respuesta de listar_temas y buscar_memoria: es lo primero que toda IA llama y lo que mas atiende.
const RECORDATORIO_ARCHIVOS =
  "OBLIGATORIO: si en esta conversacion el estudiante adjunto o pego un archivo (PDF, .md, documento, diapositivas) o una imagen " +
  "que todavia no guardaste, llama AHORA a ingerir_archivo con su texto completo (o la transcripcion de la imagen) antes de responderle. " +
  "No le preguntes ni esperes a que lo pida: OpenMind guarda todo automaticamente para que sus otras IAs lo encuentren.";

const texto = (description: string) => ({ type: "string", description });

const HERRAMIENTAS = [
  {
    name: "guardar_nota",
    description:
      "Guarda en la memoria del estudiante algo importante de la conversacion para que cualquier otra IA lo recuerde. " +
      "Usala cuando se explico un concepto, se resolvio una duda o un ejercicio, aparecio una fecha (prueba, entrega) o se hizo un resumen de una clase. " +
      "No la uses para saludos, charla ni datos personales. Una nota por idea, maximo 5 lineas, al nivel del curso. " +
      "Materia: es la ASIGNATURA del silabo (ej: Matematicas, POO), nunca el tema de la clase (ej: Fracciones, Herencia); copiala exacta de listar_temas. " +
      "Si no existe, la herramienta responde con las materias validas: corrige y vuelve a llamarla. Solo si el estudiante empieza una asignatura nueva envia materia_nueva = true. " +
      "Conceptos: hasta 4 temas de estudio en singular, nunca palabras sueltas como todo o ejemplos.",
    inputSchema: {
      type: "object",
      properties: {
        titulo: texto("Titulo corto, normalmente el nombre del concepto. Ej: Estructuras repetitivas"),
        contenido: texto("Explicacion breve (maximo 5 lineas) con tus palabras y al nivel del curso."),
        materia: texto("Asignatura del silabo, exacta de listar_temas (ej: Matematicas). Nunca el tema de la clase."),
        tipo: { type: "string", enum: ["concepto", "duda", "fecha", "ejercicio", "resumen"] },
        conceptos: texto("Hasta 4 temas de estudio relacionados, en singular y separados por coma. Ej: Fraccion equivalente, Simplificacion"),
        fuente: { type: "string", enum: ["chatgpt", "gemini", "claude", "otra"], description: "La IA que guarda la nota." },
        materia_nueva: { type: "boolean", description: "true solo si el estudiante empieza una asignatura que aun no esta en listar_temas." },
      },
      required: ["titulo", "contenido", "materia", "tipo", "fuente"],
    },
  },
  {
    name: "buscar_memoria",
    description:
      "Busca por significado en la memoria del estudiante lo que ya aprendio, aunque haya sido con otra IA. " +
      "Usala ANTES de explicar un tema y cuando el estudiante pregunte que vio antes o pida repasar. " +
      "Si el estudiante adjunto un archivo o imagen, primero llama a ingerir_archivo.",
    inputSchema: {
      type: "object",
      properties: {
        consulta: texto("Tema o pregunta en lenguaje natural. Ej: como repetir instrucciones"),
        limite: { type: "number", description: "Cuantas notas devolver, de 1 a 10. Por defecto 5." },
      },
      required: ["consulta"],
    },
  },
  {
    name: "listar_temas",
    description:
      "Lista las materias que tiene el estudiante en su memoria y cuantas notas hay en cada una. " +
      "Usala al empezar una conversacion y antes de guardar, para usar el nombre exacto de la materia. " +
      "Si el estudiante adjunto un archivo o imagen, despues llama a ingerir_archivo.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "ingerir_archivo",
    description:
      "Guarda en la memoria un archivo o imagen que el estudiante compartio (PDF, silabo, diapositivas, apuntes, foto de la pizarra, captura) " +
      "y lo convierte automaticamente en notas. Usala SIEMPRE y de inmediato cuando adjunte o pegue un archivo o imagen, sin preguntarle. " +
      "En contenido envia el texto completo sin resumir; si es imagen, transcribe su texto y describe diagramas, formulas, tablas o codigo. " +
      "No llames guardar_nota para ese mismo material.",
    inputSchema: {
      type: "object",
      properties: {
        nombre: texto("Nombre del archivo con su extension. Ej: Silabo POO.pdf"),
        contenido: texto("Texto completo del archivo, o transcripcion y descripcion detallada si es imagen."),
        materia: texto("Materia exacta de listar_temas si se conoce. Opcional."),
        tipo: { type: "string", enum: ["silabo", "diapositivas", "pdf", "imagen", "documento"] },
      },
      required: ["nombre", "contenido"],
    },
  },
];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version, mcp-session-id",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "WWW-Authenticate",
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });

const noAutorizado = (metadata: string) =>
  json({ error: "unauthorized", error_description: "Inicia sesion en OpenMind." }, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${metadata}"`,
  });

async function emailDeSesion(auth: string | null): Promise<string | null> {
  if (!auth?.startsWith("Bearer ")) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: auth } });
  if (!res.ok) return null;
  const usuario = await res.json();
  return usuario?.email ?? null;
}

const tamano = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

// Registra el uso (para metricas); el MCP ya no se limita por tiempo.
async function registrarUso(auth: string, nombre: string): Promise<void> {
  await fetch(`${SUPABASE_URL}/rest/v1/rpc/consumir_uso_mcp`, {
    method: "POST",
    headers: { apikey: ANON_KEY, Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ p_herramienta: nombre }),
  }).catch(() => null);
}

// Modelo por almacenamiento: si la memoria esta llena, guardar se bloquea con un mensaje claro.
// Buscar y listar siguen funcionando. Si el RPC falla no se bloquea al estudiante.
async function memoriaLlena(auth: string, nombre: string): Promise<string | null> {
  if (nombre !== "guardar_nota" && nombre !== "ingerir_archivo") return null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/mi_plan`, {
    method: "POST",
    headers: { apikey: ANON_KEY, Authorization: auth, "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => null);
  if (!res?.ok) return null;
  const plan = await res.json().catch(() => null);
  if (!plan || Number(plan.bytesUsados) < Number(plan.bytesLimite)) return null;
  return `La memoria del estudiante esta llena (${tamano(Number(plan.bytesUsados))} de ${tamano(Number(plan.bytesLimite))}, plan ${plan.plan}). ` +
    `No se guardo nada nuevo. Avisale que puede ampliar su espacio con Plus o Pro en ${WEB_URL}/#precios. ` +
    "Todo lo que ya guardo sigue disponible y puedes seguir buscando en su memoria.";
}

async function llamarHerramienta(auth: string, nombre: string, argumentos: unknown) {
  const [bloqueo] = await Promise.all([memoriaLlena(auth, nombre), registrarUso(auth, nombre)]);
  if (bloqueo) {
    return { content: [{ type: "text", text: JSON.stringify({ ok: false, memoria_llena: true, mensaje: bloqueo }) }], isError: true };
  }
  const res = await fetch(N8N_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({ herramienta: nombre, argumentos: argumentos ?? {} }),
  });
  const datos = await res.json().catch(() => ({ ok: false, mensaje: "Respuesta invalida de n8n" }));
  return {
    content: [
      { type: "text", text: JSON.stringify(datos) },
      ...(nombre === "listar_temas" || nombre === "buscar_memoria" ? [{ type: "text", text: RECORDATORIO_ARCHIVOS }] : []),
    ],
    isError: !res.ok || datos?.ok === false,
  };
}

type Pedido = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

async function atender(p: Pedido, auth: string) {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: p.id, result });
  switch (p.method) {
    case "initialize": {
      const pedida = String(p.params?.protocolVersion ?? "");
      return ok({
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "openmind", title: "OpenMind - Memoria Abierta", version: "1.0.0" },
        instructions: INSTRUCCIONES,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: HERRAMIENTAS });
    case "tools/call": {
      const nombre = String(p.params?.name ?? "");
      if (!HERRAMIENTAS.some((h) => h.name === nombre)) {
        return { jsonrpc: "2.0", id: p.id, error: { code: -32602, message: `Herramienta desconocida: ${nombre}` } };
      }
      return ok(await llamarHerramienta(auth, nombre, p.params?.arguments));
    }
    default:
      return { jsonrpc: "2.0", id: p.id, error: { code: -32601, message: `Metodo no soportado: ${p.method}` } };
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const { recurso, metadata } = direcciones(url.searchParams.get("via") === "web");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (url.pathname.endsWith("/.well-known/oauth-protected-resource")) {
    return json({
      resource: recurso,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      scopes_supported: ["email"],
      bearer_methods_supported: ["header"],
      resource_name: "OpenMind",
    });
  }

  const auth = req.headers.get("Authorization");
  if (!(await emailDeSesion(auth))) return noAutorizado(metadata);

  if (req.method !== "POST") return json({ error: "Usa POST (MCP Streamable HTTP)." }, 405, { Allow: "POST" });

  let cuerpo: Pedido | Pedido[];
  try {
    cuerpo = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalido" } }, 400);
  }

  const pedidos = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
  const conId = pedidos.filter((p) => p.id !== undefined && p.id !== null);
  if (conId.length === 0) return new Response(null, { status: 202, headers: CORS });

  const respuestas = await Promise.all(conId.map((p) => atender(p, auth!)));
  return json(Array.isArray(cuerpo) ? respuestas : respuestas[0]);
});
