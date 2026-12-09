# OpenMind · Memoria Abierta 🧠

> La memoria es del estudiante, no de la IA.

**Hackathon EduTech Eight Academy by n8n · Track T2 – Infraestructura de sistemas estudiantiles**

Una capa de memoria abierta y compartida para estudiantes: estudian con la IA que prefieran (ChatGPT, Gemini, Claude, Grok) y lo importante se guarda en **su** memoria, consultable desde cualquier otra IA y organizada como grafo en Obsidian.

> **Pruébalo:** web [openmind-epn.vercel.app](https://openmind-epn.vercel.app) · servidor MCP `https://openmind-epn.vercel.app/mcp` (pasos en la [sección 6](#6-cómo-correrlo)).

---

## 1. Problema

Los estudiantes ya estudian con IA, pero su conocimiento queda fragmentado:

- Los apuntes están dispersos en PDFs, fotos de pizarra, documentos y chats.
- Cada IA guarda su propio historial aislado: lo que aprendiste en ChatGPT no existe para Gemini ni para Claude.
- Quien no paga una IA se queda sin acceso cuando se agota la cuota gratuita.
- No existe una **capa de infraestructura común** donde viva el conocimiento del estudiante, independiente del proveedor.

## 2. Usuario

Estudiante de colegio o universidad que:

- Usa una o varias IAs para estudiar (gratis o de pago).
- Acumula material en distintos formatos y luego no lo encuentra.
- Necesita repasar lo aprendido antes de evaluaciones.

## 3. Evidencia (entrevista)

Entrevista realizada el 27/11/2026 (videollamada, 7 min). 🎥 [Ver video de la entrevista](https://youtu.be/c_6Go-8H-sc) · Transcripción en `docs/entrevista/`.

| Código | Perfil |
|---|---|
| DOC-001 | Docente universitario de Desarrollo de Software (2.º a 5.º nivel): programación, POO, móviles, sistemas operativos e IA |

### Hallazgos

| # | Hallazgo | Cita |
|---|---|---|
| 1 | Casi todos los estudiantes refuerzan en casa con IA; sobre todo ChatGPT, Gemini y Claude | "los chicos, casi yo diría en su 100%… reforzarlo en su casa con… inteligencia artificial" |
| 2 | El material está disperso: aula virtual, descargas, carpetas del laboratorio, OneDrive | "a veces… todo metido en una sola [carpeta]" |
| 3 | La IA responde fuera del contexto del curso (nivel y temas que aún no se ven) | "le pido a la IA… pero no me lo da en el contexto que usted me da" |
| 4 | Riesgo de quedarse con la respuesta de una sola IA sin contrastar, porque alucinan | "no contraste con lo que dice otra IA" |
| 5 | Para recomendarla: subir sílabo, diapositivas y material para que la IA siga la progresión del curso | "ya no ejercicios aleatorios, sino muy personalizados" |
| 6 | La mayoría no puede pagar una IA y sufre por los límites de tokens | "un 90% no tiene para una inteligencia artificial pagada" |
| 7 | Al cambiar de IA en IA pierden el contexto | "andan de IA en IA y normalmente pierden el contexto" |

### Qué validó y qué cambió

- **Validó** la memoria compartida entre IAs (hallazgos 4 y 7) y que el conocimiento no dependa de una sola IA: si se agota la cuota gratuita de una, el estudiante sigue en otra sin perder su contexto (hallazgo 6).
- **Agregamos** la carga del **sílabo y las diapositivas del docente** como contexto prioritario, para que las respuestas respeten el nivel y la progresión de la materia (hallazgos 3 y 5).
- **Oportunidad futura:** un adaptador para OneDrive institucional, donde los estudiantes ya guardan su material (hallazgo 2).

> Por privacidad, no registramos nombres ni datos sensibles; usamos códigos.

## 4. Solución: lo que funciona hoy

OpenMind es un **servidor MCP**: cualquier IA compatible con MCP (ChatGPT, Gemini, Claude, Grok, Cursor…) se conecta con una sola URL y comparte la misma memoria del estudiante. Si se le acaba la cuota gratuita de una IA, sigue en otra con el mismo contexto.

| Herramienta | Qué hace |
|---|---|
| `guardar_nota` | Guarda lo importante (concepto, duda resuelta, ejercicio, fecha, resumen de clase) como nota corta, enlazada a lo que el estudiante ya sabe |
| `buscar_memoria` | Busca por significado (pgvector) lo que el estudiante aprendió, aunque haya sido con otra IA |
| `listar_temas` | Lista sus materias y cuántas notas tiene en cada una |
| `ingerir_archivo` | Convierte un sílabo, unas diapositivas, un PDF o una foto de la pizarra en notas con sus fechas y conceptos |

- **Automático:** las instrucciones del servidor le piden a la IA consultar la memoria antes de explicar y guardar lo importante sin pedir permiso.
- **Archivos, a pedido:** al adjuntar un sílabo, PDF o imagen, el estudiante escribe *«Guarda este archivo en OpenMind»* y la IA llama a `ingerir_archivo`. El servidor también se lo recuerda en cada respuesta, pero algunas IAs no lo envían si no se les pide. En Gemini, además, hay que configurar el permiso de OpenMind manualmente en «Permitir siempre».
- **Al nivel del curso:** el sílabo y el material del docente quedan en la memoria, así la IA parte de la progresión real de la materia (hallazgos 3 y 5).
- **Cuenta propia, sin fricción:** al conectar, la IA abre la página de OpenMind; el estudiante entra con Google o con un enlace a su correo y pulsa **Permitir** (OAuth 2.1 de Supabase). Su código `EST-xxx` se crea solo. Nadie necesita cuenta de n8n.
- **Un grafo que crece solo:** cada estudiante tiene su vault de Obsidian. Cada concepto se enlaza a la nota que ya existe; si aún no hay nota, se crea una **por estudiar**, así el grafo muestra lo que sabe y lo que le falta.
- **Web:** [openmind-epn.vercel.app](https://openmind-epn.vercel.app) explica cómo conectar cada IA y tiene **Mis memorias**, con el grafo 2D/3D, el explorador y las notas del estudiante.
- **Se paga por almacenamiento, no por tiempo:** el MCP se usa sin límite de horas con cualquier IA; lo que cambia según el plan es cuánta memoria guarda el estudiante (el texto de sus notas más los archivos que sube):

  | Plan | Precio | Memoria | Asistente |
  |---|---|---|---|
  | Gratis | $0 | 100 MB | 20 mensajes al día |
  | Plus | $2 al mes | 2 GB | Sin límite |
  | Pro | $5 al mes | 10 GB | Sin límite |

  Al llenarse la memoria, `guardar_nota` e `ingerir_archivo` responden que está llena y la IA se lo dice al estudiante; buscar y listar siguen funcionando y la memoria nunca se pierde. La suscripción es mensual con Stripe. **Precios** y **Mis memorias** muestran el plan y cuánto espacio queda (hallazgo 6: la mayoría no puede pagar una IA).
- **Asistente con voz:** en **Mis memorias**, un búho 3D conversa con el estudiante y responde **solo con sus memorias** (si algo no está en sus notas, lo dice), citando las notas que usó. Se le puede escribir o hablar por micrófono, y responde en voz alta.
- **Agregar notas desde la web:** en **Mis memorias** el estudiante puede escribir una nota o adjuntar un archivo `.md` o `.txt`; se guarda con `guardar_nota`, igual que desde una IA.
- **App instalable (PWA):** la web se instala en el celular o la computadora desde el botón **Instalar**, sin pasar por una tienda de apps.
- **Reglas de calidad en el servidor:** la materia se valida contra las del estudiante (si la IA manda el tema en vez de la asignatura, se le responde con las materias válidas para que corrija), máximo 4 conceptos por nota y una nota con el mismo título reemplaza a la anterior en vez de duplicarse.

### Recorrido de una nota

1. En Claude, el estudiante pregunta por los ciclos. Claude llama a `buscar_memoria` y explica a partir de lo que ya vio.
2. Al terminar, Claude llama a `guardar_nota`. n8n valida la materia, enlaza los conceptos y guarda la nota en Supabase (con su embedding) y en `vaults/vault-01/materias/programacion-basica/conceptos/`.
3. Obsidian Git baja la nota y aparece en el grafo, conectada al sílabo y a las notas relacionadas.
4. Al día siguiente, en Gemini, `buscar_memoria` encuentra esa nota: el contexto no se perdió al cambiar de IA (hallazgo 7).

## 5. Arquitectura (Clean Architecture sobre n8n)

Cada capa es un conjunto de workflows y las dependencias apuntan hacia adentro: las entradas solo llaman casos de uso y los casos de uso solo hablan con adaptadores.

![Arquitectura de OpenMind](docs/arquitectura.png)

```mermaid
flowchart TB
    subgraph E[Entradas]
        IA[ChatGPT · Gemini · Claude · Grok] -->|OAuth 2.1| WM[openmind-epn.vercel.app/mcp]
        WM --> EF[Edge Function mcp<br/>Supabase]
        EF -->|token del estudiante| WH[mcp_supabase<br/>webhook n8n]
        IA2[IA con cuenta n8n] --> MT[mcp_servidor<br/>MCP Server Trigger]
        WEB[Web · PWA · Mis memorias y Precios] -->|mi_memoria · mi_plan| SB
        WEB -->|suscripción Plus o Pro| ST[api/create-checkout-session<br/>Vercel + Stripe]
        ST -->|activar_suscripcion| SB
        CHAT[Asistente · búho 3D con voz] -->|pregunta| AF[api/assistant<br/>Groq, motor rápido]
        CHAT -->|si el motor rápido falla| AS[Edge Function asistente<br/>Gemini]
        AF -->|mi_memoria| SB
        CHAT -->|voz| VZ[api/stt · api/tts<br/>Whisper en Groq · voz en Colab]
        AS -->|buscar_memoria| WH
        AS -->|conversaciones · estado_plan| SB
        EF -->|mi_plan · consumir_uso_mcp| SB
    end

    subgraph C[Casos de uso]
        CU1[guardar_nota]
        CU2[buscar_memoria]
        CU3[listar_temas]
        CU4[ingerir_archivo]
    end

    subgraph A[Adaptadores]
        RN[repo_notas → Supabase pgvector]
        RU[repo_usuarios → registro EST-xxx]
        RA[repo_archivos → Supabase Storage]
        PL[proveedor_llm → gpt-5-mini · Gemini]
        VA[vault → GitHub .md]
    end

    WH & MT --> CU1 & CU2 & CU3 & CU4
    CU1 & CU2 & CU3 & CU4 --> RU
    CU1 & CU2 & CU3 --> RN
    CU1 --> VA
    CU4 --> RA & PL
    CU4 -->|cada nota| CU1
    RN & RU & RA --> SB[(Supabase)]
    VA -->|Obsidian Git| OB[Obsidian · grafo]
```

| Capa | En el proyecto |
|---|---|
| **Dominio** | Nota, Materia, Concepto, Sílabo. Reglas: qué guardar, máximo 4 conceptos, materia = asignatura, ruta `materias/<materia>/<tipo>/<titulo>.md`, enlaces `[[slug\|Nombre]]` |
| **Casos de uso** | `guardar_nota`, `buscar_memoria`, `listar_temas`, `ingerir_archivo` |
| **Adaptadores** | `repo_notas`, `repo_usuarios`, `repo_archivos` (Supabase), `proveedor_llm` (modelos), `vault` (GitHub) |
| **Entradas** | `openmind-epn.vercel.app/mcp` → Edge Function `mcp` (login de Supabase y aviso de memoria llena) → webhook `mcp_supabase`; `mcp_servidor` (MCP Server Trigger de n8n); web |

**Por qué importa:**
- **Cambiar de modelo no toca la lógica:** el modelo de respaldo vive solo en `proveedor_llm`. Los embeddings usan siempre un único modelo (`text-embedding-3-small`) para que las búsquedas sean comparables.
- **Cambiar de infraestructura no toca la lógica:** migrar de Supabase a otro PostgreSQL es reemplazar los adaptadores `repo_*`.
- **Agregar una IA o un canal** (Telegram, aula virtual) es agregar una entrada que reutiliza los mismos casos de uso.
- **Excepción consciente:** `ingerir_archivo` reutiliza `guardar_nota` para no duplicar las reglas del dominio.

### Estructura del código

```
README.md · AI_USAGE.md · PRIOR_WORK.md · LICENSE · .env.example
package.json · eslint.config.js · tsconfig.json   lint y tipos para el código de src/
docs/entrevista/           transcripción de la entrevista DOC-001
data/                      datos sintéticos
n8n/                       workflows exportados, con su capa en el nombre
├── entrada_*.json         mcp_servidor, mcp_supabase
├── caso_*.json            guardar_nota, buscar_memoria, listar_temas, ingerir_archivo
└── adaptador_*.json       repo_notas, repo_usuarios, repo_archivos, proveedor_llm, vault
src/
├── integration/
│   ├── supabase/
│   │   ├── schema.sql     esquema completo (tablas, funciones, triggers, RLS)
│   │   ├── migraciones/   cambios aplicados en orden (001 a 016; 014 historial del asistente, 016 planes de almacenamiento)
│   │   └── functions/
│   │       ├── mcp/       servidor MCP con login OAuth 2.1 y aviso de memoria llena (Edge Function)
│   │       └── asistente/ asistente que responde solo con las memorias del estudiante (Edge Function)
│   ├── vault/             vault de ejemplo (POO)
│   └── info.md            notas de integración
└── web/OpenMind/          web en React + Vite, también con Clean Architecture
    ├── api/               endpoints serverless: Stripe (crea la suscripción y activa el plan), assistant (motor rápido del asistente), stt y tts (voz)
    ├── src/domain/        entidades (MemoryNote, StudentMemory, KnowledgeGraph…) y contratos de repositorios
    ├── src/application/   casos de uso (GetStudentMemory, StudentSession, GetPlanStatus, StartPlanCheckout…)
    ├── src/infrastructure/  repositorios de Supabase (sesión, mi_memoria, mi_plan), pasarela de Stripe, datos estáticos
    ├── src/presentation/  páginas y componentes: guía de conexión, Mis memorias, grafo 2D/3D, Precios, botón Instalar
    ├── public/            manifest.webmanifest, sw.js e íconos de la PWA; models/ con el búho 3D
    └── public/oauth/consent/  página de inicio de sesión y consentimiento OAuth
vaults/vault-01..10/       un vault de Obsidian por estudiante, donde n8n escribe las notas
```

### Stack

| Capa | Tecnología |
|---|---|
| Automatización | n8n Cloud (MCP Server Trigger, Webhook, Execute Workflow, Basic LLM Chain) |
| Base de datos y búsqueda | Supabase: PostgreSQL + pgvector, Storage |
| Identidad | Supabase Auth como servidor OAuth 2.1 + Edge Function; correos por SMTP de Brevo |
| Modelos | Embeddings `text-embedding-3-small`; `gpt-5-mini` con Gemini de respaldo (Gateway credits de n8n); asistente: `openai/gpt-oss-120b` en Groq, con la Edge Function y `gemini-3.5-flash-lite` de respaldo |
| Voz del asistente | Transcripción con `whisper-large-v3-turbo` en Groq; voz clonada servida desde Google Colab |
| Notas y grafo | Repositorio GitHub (Markdown) + Obsidian con Obsidian Git |
| Web | React + Vite en Vercel, que además publica el MCP en `/mcp` y sus metadatos OAuth en la raíz |
| Pagos | Stripe Checkout en modo suscripción mensual, desde un endpoint serverless de Vercel |

## 6. Cómo correrlo

### Probar la demo

1. Copia la URL del MCP: `https://openmind-epn.vercel.app/mcp`
2. Agrégala como conector en tu IA. Los pasos para **ChatGPT, Gemini, Claude y Grok** (y para Gemini CLI, Cursor o VS Code) están en la pestaña **Conectar** de [la web](https://openmind-epn.vercel.app).
3. Se abre OpenMind: entra con Google o con el enlace que llega a tu correo y pulsa **Permitir**.
4. Estudia como siempre, o comparte un sílabo. Luego revisa **Mis memorias** en la web, o abre tu vault en Obsidian.

### Montarlo desde cero

1. **Supabase:** crear el proyecto y ejecutar `src/integration/supabase/schema.sql` (crea tablas, funciones, triggers, RLS y el bucket `material`); luego las migraciones `014_conversaciones.sql` y `016_planes_almacenamiento.sql`.
2. **Auth de Supabase:**
   - *URL Configuration:* Site URL = URL de la web; en Redirect URLs, `<web>/**` y `http://localhost:5173/**`.
   - *OAuth Server:* activarlo, Authorization Path = `/oauth/consent/` y registro dinámico de clientes.
   - *Emails → SMTP:* SMTP propio (Brevo: `smtp-relay.brevo.com:587`) y subir el límite de correos por hora.
   - *Providers → Google:* cliente OAuth web de Google Cloud con redirect `https://<ref>.supabase.co/auth/v1/callback`; publicar la app en Google para que entre cualquier cuenta.
3. **Edge Functions:** `supabase functions deploy mcp --no-verify-jwt` y `supabase functions deploy asistente --no-verify-jwt` desde `src/integration/`. Ambas validan el token por su cuenta; `mcp` debe responder sin token durante el descubrimiento OAuth. El asistente necesita el secreto `GEMINI_API_KEY` (y opcionalmente `N8N_MCP_URL`, la URL del webhook `mcp_supabase`, para buscar con los mismos embeddings que las notas).
   La web la publica en `<web>/mcp` (ver `src/web/OpenMind/vercel.json`): así los metadatos OAuth quedan en la raíz del dominio, donde los buscan Gemini, Grok y el SDK oficial de MCP.
4. **n8n:**
   - Importar los workflows de `n8n/` en orden según su prefijo: primero `adaptador_*`, luego `caso_*` y al final `entrada_*`.
   - Actualizar los IDs de los nodos *Execute Workflow*, que cambian al importar.
   - Credenciales: *Supabase API* (service role) y *GitHub API* (token clásico con `public_repo`); los modelos usan Gateway credits.
   - Publicar los workflows.
5. **Web:** `cd src/web/OpenMind && npm install && npm run dev`. Opcional: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Para producción, desplegar en Vercel (framework Vite).
   - *Pagos:* en Vercel, `VITE_STRIPE_PUBLISHABLE_KEY`, `VITE_STRIPE_CHECKOUT_URL` (`/api/create-checkout-session`) y `VITE_STRIPE_CURRENCY`; y solo en el servidor `STRIPE_SECRET_KEY` y `SUPABASE_SERVICE_ROLE_KEY` (para activar el plan). Ver `.env.example`.
   - *Asistente y voz:* solo en el servidor, `GROQ_API_KEY` (motor rápido y transcripción) y `TTS_API_URL` (servidor de voz en Colab). Sin `GROQ_API_KEY`, el asistente usa la Edge Function.
6. **Obsidian:** clonar el repo, abrir `vaults/vault-XX` como vault e instalar el plugin Obsidian Git, que baja las notas nuevas cada minuto.

## 7. Datos y privacidad

- Solo usamos datos sintéticos (ver `data/README.md`) y códigos en vez de nombres (EST-001, DOC-001).
- La memoria de cada estudiante está separada por su código. Las tablas tienen RLS sin políticas públicas; n8n entra con la clave de servicio y la web solo lee mediante `mi_memoria()`, que toma el correo del token de sesión, nunca de un parámetro.
- Las IAs reciben tokens OAuth que guardan y renuevan por su cuenta; ningún token queda a la vista del estudiante.
- Para las métricas de uso solo se guarda el correo y la herramienta usada (`uso_mcp`), nunca el contenido. El espacio usado se calcula sumando el tamaño de las notas y archivos, sin leerlos.
- La voz del estudiante se envía a Groq solo para transcribirla; OpenMind no guarda el audio.
- El historial del asistente (`conversaciones`, `mensajes`) solo lo ve su dueño (RLS por el correo del token).
- Pagos: los datos de la tarjeta los maneja Stripe. El servidor toma el correo del token de sesión y fija el precio de cada plan él mismo; nunca confía en lo que manda el navegador.
- **Atención:** en esta demo los vaults viven en un repositorio público, así que las notas son visibles en GitHub. En una implementación real, cada vault iría en un repositorio privado.
- Para menores de edad: sin datos personales identificables, consentimiento del representante y opción de borrar toda la memoria.

## 8. Limitaciones conocidas y próximos pasos

- MCP no lee el chat completo: solo recibe lo que la IA decide enviar a las herramientas.
- De los archivos se guarda el texto que la IA extrae, no el archivo original: MCP no transporta archivos binarios.
- El servidor no ve los archivos del chat: solo recibe lo que la IA decide enviar. Por eso hay que pedirle que guarde cada archivo; en las pruebas, Gemini no lo hizo por su cuenta aunque el servidor se lo indicara, y solo envió archivos tras configurar su permiso en «Permitir siempre».
- Hay 10 vaults; desde la cuenta 11 las notas se guardan en Supabase y se ven en la web, pero no en Obsidian.
- Los conectores personalizados dependen del plan de cada IA (en ChatGPT, modo desarrollador).
- El plan se activa cuando Stripe devuelve al estudiante a la web; si cierra la pestaña antes de volver, el cobro queda en Stripe pero el plan no se activa solo. Tampoco se registran aún las renovaciones ni las cancelaciones (falta el webhook).
- La voz del asistente depende de un servidor en Google Colab: si está apagado, el asistente sigue respondiendo por texto.

**Próximos pasos:**
- Formulario para que el docente suba el sílabo y las diapositivas originales.
- Adaptador para OneDrive institucional (hallazgo 2).
- Vaults privados por estudiante.
- Webhook de Stripe (`invoice.paid`, `customer.subscription.deleted`) para activar, renovar y cancelar planes aunque el estudiante no vuelva a la web.
- Subir PDF e imágenes directamente desde la web (hoy se aceptan notas escritas y archivos `.md` o `.txt`).

## 9. Equipo

| Integrante | GitHub | Rol |
|---|---|---|
| Bryan Rodrigo Salvador Martínez (capitán) | [@bryan13092005](https://github.com/bryan13092005) | Producto |
| Milka Elizabeth Borja Quinto | [@Milka-Borja](https://github.com/Milka-Borja) | Automatización (n8n, MCP) |
| Carlos Daniel Puente Castro | [@mangodev-hub](https://github.com/mangodev-hub) | Construcción |
| José Eduardo Buñay Cóndor | [@DrosherJC](https://github.com/DrosherJC) | Datos e IA (Supabase, pgvector, prompts) |
| Lubswer Catagña | [@Lubswer](https://github.com/Lubswer) | Pitch |

## Licencia

MIT
