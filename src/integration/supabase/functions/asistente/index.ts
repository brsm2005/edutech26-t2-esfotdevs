// Cerebro del asistente con avatar: responde solo con lo que hay en las memorias del estudiante.
// POST { mensaje, conversacion_id? } con Authorization: Bearer <token de sesion de Supabase>
// → { conversacion_id, respuesta, respuesta_voz, notas_usadas }
// Desplegar con: supabase functions deploy asistente --no-verify-jwt --use-api   (valida el token por su cuenta)
// Secret necesario: GEMINI_API_KEY. Opcional: N8N_MCP_URL, GEMINI_MODEL.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
// flash-lite responde en ~1 s; gemini-3.5-flash tardo ~50 s en pruebas, muy lento para voz.
const MODELO = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
const MODELO_EMBEDDING = "gemini-embedding-001";
const GEMINI = "https://generativelanguage.googleapis.com/v1beta/models";

const NOTAS_POR_PREGUNTA = 6;
const MENSAJES_DE_HISTORIAL = 10;
const MAX_MENSAJE = 2000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class ErrorHttp extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------- Supabase ----------

async function rpc<T>(nombre: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nombre}`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`rpc ${nombre}: ${res.status} ${await res.text()}`);
  return await res.json();
}

async function tabla<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
  });
  const texto = await res.text();
  if (!res.ok) throw new Error(`${ruta}: ${res.status} ${texto}`);
  // Con Prefer: return=minimal la respuesta viene vacia.
  return (texto ? JSON.parse(texto) : null) as T;
}

async function emailDeSesion(auth: string | null): Promise<string | null> {
  if (!auth?.startsWith("Bearer ")) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: auth } });
  if (!res.ok) return null;
  return (await res.json())?.email ?? null;
}

// Plan gratis: mensajes al asistente limitados por dia. Plus y Pro: ilimitado (mensajesDia = null).
type EstadoPlan = { plan: string; mensajesHoy: number; mensajesDia: number | null; renuevaEn: string };

async function limiteDeMensajes(estudiante: string): Promise<string | null> {
  const estado = await rpc<EstadoPlan>("estado_plan", { p_estudiante: estudiante }).catch(() => null);
  if (!estado || estado.mensajesDia === null || estado.mensajesHoy < estado.mensajesDia) return null;
  return `Usaste tus ${estado.mensajesDia} mensajes gratis de hoy con el asistente. Se renuevan a medianoche (hora de Ecuador), ` +
    "o puedes pasarte a Plus o Pro para conversar sin limite.";
}

type Conversacion = { id: string; estudiante: string };
type Mensaje = { rol: "estudiante" | "asistente"; contenido: string };

async function abrirConversacion(estudiante: string, id: unknown, mensaje: string): Promise<string> {
  if (typeof id === "string" && id) {
    const filas = await tabla<Conversacion[]>(
      `conversaciones?id=eq.${encodeURIComponent(id)}&estudiante=eq.${encodeURIComponent(estudiante)}&select=id,estudiante`,
    ).catch(() => []);
    if (filas.length === 0) throw new ErrorHttp(404, "Esa conversacion no existe o no es tuya.");
    return id;
  }
  const [nueva] = await tabla<Conversacion[]>("conversaciones", {
    method: "POST",
    body: JSON.stringify({ estudiante, titulo: mensaje.slice(0, 60) }),
  });
  return nueva!.id;
}

async function historial(conversacionId: string): Promise<Mensaje[]> {
  const filas = await tabla<Mensaje[]>(
    `mensajes?conversacion_id=eq.${conversacionId}&select=rol,contenido&order=creado_en.desc&limit=${MENSAJES_DE_HISTORIAL}`,
  );
  return filas.reverse();
}

async function guardarIntercambio(conversacionId: string, pregunta: string, respuesta: string, notasUsadas: unknown[]) {
  await tabla("mensajes", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify([
      // Las dos filas deben tener las mismas columnas: PostgREST rechaza inserciones mixtas.
      { conversacion_id: conversacionId, rol: "estudiante", contenido: pregunta, notas_usadas: [] },
      { conversacion_id: conversacionId, rol: "asistente", contenido: respuesta, notas_usadas: notasUsadas },
    ]),
  });
  await tabla(`conversaciones?id=eq.${conversacionId}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ actualizado_en: new Date().toISOString() }),
  });
}

// ---------- Memoria ----------

type NotaEncontrada = { id: number; content: string; metadata: Record<string, unknown>; similarity: number };

async function embedding(texto: string): Promise<number[]> {
  const res = await fetch(`${GEMINI}/${MODELO_EMBEDDING}:embedContent`, {
    method: "POST",
    headers: { "x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      content: { parts: [{ text: texto }] },
      taskType: "RETRIEVAL_QUERY",
      outputDimensionality: 1536,
    }),
  });
  if (!res.ok) throw new Error(`embedding: ${res.status} ${await res.text()}`);
  return (await res.json()).embedding.values;
}

// Con N8N_MCP_URL (proyecto original) la busqueda usa el caso buscar_memoria de n8n, que embebe con el
// mismo modelo que las notas guardadas (OpenAI). Sin ella (fork), embebe con Gemini y consulta pgvector.
// En el proyecto original se usa por defecto el mismo n8n que la funcion mcp, para no buscar nunca con
// embeddings de otro modelo aunque falte la variable.
const N8N_URL = Deno.env.get("N8N_MCP_URL") ??
  (SUPABASE_URL.includes("sxiooanldoifxvdjddsy") ? "https://drosherjc.app.n8n.cloud/webhook/openmind-mcp" : undefined);

type ResultadoN8n = { contenido: string; materia?: string; tipo?: string; conceptos?: unknown; fuente?: string; similitud?: number };

async function buscarEnN8n(auth: string, pregunta: string): Promise<NotaEncontrada[]> {
  const res = await fetch(N8N_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: auth },
    body: JSON.stringify({ herramienta: "buscar_memoria", argumentos: { consulta: pregunta, limite: NOTAS_POR_PREGUNTA } }),
  });
  const datos = await res.json().catch(() => null);
  if (!res.ok || datos?.ok === false) throw new Error(`buscar_memoria (n8n): ${res.status} ${JSON.stringify(datos)}`);
  return ((datos?.resultados ?? []) as ResultadoN8n[]).map((r, i) => ({
    id: -(i + 1),
    content: r.contenido,
    metadata: { materia: r.materia, tipo: r.tipo, conceptos: r.conceptos, fuente: r.fuente },
    similarity: r.similitud ?? 0,
  }));
}

async function buscarNotas(auth: string, estudiante: string, pregunta: string): Promise<NotaEncontrada[]> {
  if (N8N_URL) return await buscarEnN8n(auth, pregunta);
  const vector = await embedding(pregunta);
  return await rpc<NotaEncontrada[]>("buscar_notas", {
    query_embedding: `[${vector.join(",")}]`,
    match_count: NOTAS_POR_PREGUNTA,
    filter: { estudiante },
  });
}

const titulo = (n: NotaEncontrada) => n.content.split("\n")[0]!.replace(/^#\s*/, "").trim();

const resumenNota = (n: NotaEncontrada) => ({
  id: n.id > 0 ? n.id : null,
  titulo: titulo(n),
  materia: n.metadata.materia ?? null,
  tipo: n.metadata.tipo ?? null,
  fuente: n.metadata.fuente ?? null,
  ruta: n.metadata.ruta_vault ?? null,
  fecha: n.metadata.fecha ?? null,
});

// ---------- Modelo ----------

function instrucciones(materias: string[]): string {
  const hoy = new Date().toLocaleDateString("es-EC", {
    timeZone: "America/Guayaquil", weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
  return [
    "Eres el asistente de estudio de OpenMind. Conversas con el estudiante por voz y texto, en español, de forma cercana y breve.",
    `Hoy es ${hoy}.`,
    `Materias con notas en su memoria: ${materias.length ? materias.join(", ") : "ninguna todavía"}.`,
    "REGLA PRINCIPAL: todo contenido académico de tus respuestas sale SOLO de las NOTAS que se te entregan. No agregues datos, definiciones ni ejemplos que no estén en ellas.",
    "Si las notas no responden la pregunta, dilo con claridad (\"eso todavía no está en tus memorias\") y sugiere estudiarlo con su IA conectada a OpenMind para que quede guardado. Nunca inventes.",
    "Puedes saludar, animar y conversar de forma natural sin usar notas, siempre que no enseñes contenido.",
    "Cuando uses una nota, puedes mencionar de qué materia es o con qué fuente la guardó, para que el estudiante recuerde.",
    "Si te pide que le tomes lección, hazle preguntas sobre las notas, una a la vez.",
    "Devuelve JSON con: respuesta (puede usar Markdown), respuesta_voz (la misma idea en 1 a 3 oraciones, texto plano sin Markdown, sin código ni símbolos, para leer en voz alta) y notas_usadas (los números [n] de las notas que realmente usaste; vacío si ninguna).",
  ].join("\n");
}

const ESQUEMA_RESPUESTA = {
  type: "object",
  properties: {
    respuesta: { type: "string" },
    respuesta_voz: { type: "string" },
    notas_usadas: { type: "array", items: { type: "integer" } },
  },
  required: ["respuesta", "respuesta_voz", "notas_usadas"],
};

type Salida = { respuesta: string; respuesta_voz: string; notas_usadas: number[] };

async function responder(materias: string[], notas: NotaEncontrada[], previos: Mensaje[], pregunta: string): Promise<Salida> {
  const bloqueNotas = notas.length
    ? notas.map((n, i) => `[${i + 1}] (${n.metadata.materia ?? "sin materia"} · ${n.metadata.tipo ?? "nota"} · fuente: ${n.metadata.fuente ?? "?"})\n${n.content}`).join("\n\n")
    : "(no se encontraron notas relacionadas)";

  const contents = [
    ...previos.map((m) => ({ role: m.rol === "estudiante" ? "user" : "model", parts: [{ text: m.contenido }] })),
    { role: "user", parts: [{ text: `NOTAS:\n${bloqueNotas}\n\nPREGUNTA DEL ESTUDIANTE:\n${pregunta}` }] },
  ];

  const res = await fetch(`${GEMINI}/${MODELO}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instrucciones(materias) }] },
      contents,
      generationConfig: { temperature: 0.4, responseMimeType: "application/json", responseSchema: ESQUEMA_RESPUESTA },
    }),
  });
  if (!res.ok) throw new Error(`modelo: ${res.status} ${await res.text()}`);
  const texto = (await res.json())?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const salida = JSON.parse(texto) as Salida;
  // El modelo a veces cita las notas como [3]; eso es interno y no se muestra.
  const sinCitas = (t: unknown) => String(t ?? "").replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, "").trim();
  return {
    respuesta: sinCitas(salida.respuesta),
    respuesta_voz: sinCitas(salida.respuesta_voz ?? salida.respuesta),
    notas_usadas: Array.isArray(salida.notas_usadas) ? salida.notas_usadas : [],
  };
}

// ---------- Entrada ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Usa POST." }, 405);
  if (!GEMINI_KEY) return json({ error: "Falta configurar GEMINI_API_KEY en los secrets de la funcion." }, 503);

  try {
    const auth = req.headers.get("Authorization");
    const email = await emailDeSesion(auth);
    if (!email) return json({ error: "Inicia sesion en OpenMind." }, 401);

    const cuerpo = await req.json().catch(() => ({}));
    const mensaje = String(cuerpo?.mensaje ?? "").trim();
    if (!mensaje) return json({ error: "Falta el mensaje." }, 400);
    if (mensaje.length > MAX_MENSAJE) return json({ error: `El mensaje pasa de ${MAX_MENSAJE} caracteres.` }, 400);

    const estudiante = await rpc<string | null>("estudiante_de_email", { p_email: email });
    if (!estudiante) return json({ error: "Tu cuenta no esta activa." }, 403);

    const limite = await limiteDeMensajes(estudiante);
    if (limite) return json({ error: limite, limite_mensajes: true }, 429);

    const conversacionId = await abrirConversacion(estudiante, cuerpo?.conversacion_id, mensaje);
    const [notas, previos, temas] = await Promise.all([
      buscarNotas(auth!, estudiante, mensaje),
      historial(conversacionId),
      rpc<{ materia: string; total: number }[]>("listar_temas", { p_estudiante: estudiante }),
    ]);

    const salida = await responder(temas.map((t) => t.materia).filter(Boolean), notas, previos, mensaje);
    const notasUsadas = salida.notas_usadas
      .map((n) => notas[n - 1])
      .filter((n): n is NotaEncontrada => Boolean(n))
      .map(resumenNota);

    await guardarIntercambio(conversacionId, mensaje, salida.respuesta, notasUsadas);

    return json({
      conversacion_id: conversacionId,
      respuesta: salida.respuesta,
      respuesta_voz: salida.respuesta_voz,
      notas_usadas: notasUsadas,
    });
  } catch (e) {
    if (e instanceof ErrorHttp) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "El asistente no pudo responder. Intenta de nuevo." }, 500);
  }
});
