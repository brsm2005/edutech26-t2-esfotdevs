---
materia: OpenMind
tipo: resumen
fuente: otra
fecha: 2026-12-09
---
# OpenMindContexto

> **Principio rector:** *La memoria es del estudiante, no de la IA.*  
> **Evento:** Hackathon EduTech Eight Academy by n8n · Track T2 – Infraestructura de sistemas estudiantiles  
> **Equipo:** ESFOTDEVS · Escuela Politécnica Nacional (EPN)  
> **Rama actual de trabajo:** `feat/asistente-buho-voz` (basada en `upstream/asistente` de `brsm2005/edutech26-t2-esfotdevs`)

---

## 1. Problema y Propuesta de Valor

Los estudiantes ya utilizan múltiples IAs (ChatGPT, Gemini, Claude, Grok) para reforzar sus clases, pero su conocimiento queda fragmentado:
- Cada IA mantiene su propio historial aislado: al cambiar de IA (o al agotarse la cuota gratuita), el contexto se pierde.
- Los apuntes están dispersos entre PDFs, diapositivas, fotos de pizarra, aulas virtuales y chats.
- Las IAs suelen responder fuera del nivel o progresión del curso.

**OpenMind** resuelve esto creando una **capa de infraestructura de memoria abierta y compartida**:
- Cualquier IA compatible con **MCP** se conecta a una sola URL (`https://openmind-epn.vercel.app/mcp`) con la cuenta propia del estudiante (OAuth 2.1).
- Todas las IAs consultan y guardan sobre la **misma memoria semántica** (PostgreSQL + `pgvector`) y sincronizan un grafo Markdown en **Obsidian**.
- El estudiante además cuenta en la web (instalable como **PWA**) con **Mis Memorias**: un grafo 2D/3D interactivo, documentos organizados de lo general a lo específico, subida directa de archivos `.md` y un **asistente de estudio por voz con avatar 3D (Búho)** que responde estrictamente con sus apuntes.

### Evidencia de validación
- Entrevista a docente universitario de Desarrollo de Software (`DOC-001`, 27/11/2026, transcripción en `docs/entrevista/DOC-001.md`).
- Hallazgos clave: ~100% de estudiantes refuerzan con IA, ~90% no puede pagar una IA de pago, cambian de IA perdiendo contexto y necesitan que la IA siga el sílabo y nivel del curso.

---

## 2. Arquitectura General

Todo el proyecto aplica **Clean Architecture**, tanto en los workflows de **n8n** como en el frontend **React + Vite**:

```mermaid
flowchart LR
    subgraph Entradas
        IA[ChatGPT · Gemini · Claude · Grok] -->|OAuth 2.1 / MCP| MCP[Edge Function mcp]
        WEB[Web + PWA OpenMind] -->|JWT Sesión| SB[(Supabase PostgreSQL + pgvector)]
        WEB -->|Subir .md| MCP
        WEB -->|Voz entrada| STT[/api/stt · Groq Whisper]
        WEB -->|Chat rápido / fallback| AST[/api/assistant · Groq<br/>fallback → Edge Function asistente]
        WEB -->|Voz salida| TTS[/api/tts · Colab F5-Spanish]
        WEB -->|Suscripciones| STR[/api/create-checkout-session · Stripe]
    end

    MCP --> N8N[n8n Cloud · Clean Architecture]
    N8N --> SB
    N8N --> GH[GitHub Vaults .md]
    GH -->|Obsidian Git| OBS[Obsidian · Grafo local]
```

### Stack Tecnológico

| Capa | Tecnología |
|---|---|
| **Frontend + PWA** | React 19, TypeScript, Vite 8, Tailwind CSS v4, `motion` (Framer Motion), Three.js (`@react-three/fiber`, `@react-three/drei`), `react-force-graph-2d/3d` |
| **Backend Serverless (Web)** | Vercel Serverless Functions + middlewares locales en `vite.config.ts` (`/api/tts`, `/api/stt`, `/api/assistant`, `/api/create-checkout-session`) |
| **Base de datos y Auth** | Supabase (`sxiooanldoifxvdjddsy`): PostgreSQL + `pgvector` (1536 dims), Storage (`material`), RLS estricta, OAuth 2.1 + Google + Magic Link (SMTP Brevo) |
| **Edge Functions (Deno)** | `mcp` (servidor MCP + control de almacenamiento) y `asistente` (cerebro oficial con n8n + `gemini-3.5-flash-lite`) |
| **Automatización** | n8n Cloud (11 workflows por capas: `entrada_*`, `caso_*`, `adaptador_*`) |
| **Voz (STT / TTS)** | STT: `MediaRecorder` nativo + Groq `whisper-large-v3-turbo` · TTS: `jpgallegoar/F5-Spanish` en Google Colab vía ngrok (`audio/wav` 24 kHz) |
| **Avatar 3D** | Modelo `cabeza_animada.glb` (`KHR_materials_unlit`, 4 animaciones NLA: `Idle`, `Escuchar`, `Hablar_Normal`, `Dormir`) |
| **Pagos** | Stripe Checkout (`mode=subscription` mensual) |

---

## 3. Modelo de Negocio (Almacenamiento)

Definido en la migración `016_planes_almacenamiento.sql`, `src/domain/entities/StoragePlan.ts` y `api/create-checkout-session.ts`:

| Característica | Gratis | Plus | Pro |
|---|---|---|---|
| **Precio** | $0 | **$2 / mes** | **$5 / mes** |
| **Almacenamiento** | 100 MB | 2 GB | 10 GB |
| **Asistente con avatar** | 20 mensajes / día | Sin límite | Sin límite |
| **Conectar IAs (MCP)** | Sin límite de tiempo | Sin límite de tiempo | Sin límite de tiempo |

- Si la memoria se llena, las IAs avisan al guardar pero **buscar y listar siguen funcionando** y nada se borra.

---

## 4. Funcionalidades Clave en `Mis Memorias` (Rama Actual)

### A) Asistente de Voz con Búho 3D (Columna Izquierda)
- **Interfaz limpia:** recuadro transparente con la cabeza 3D del búho (`OwlAvatar.tsx`, lazy-loaded y montado solo cuando **Mis Memorias** está activa), indicador circular de estado del servidor TTS (verde/rojo) y un único botón circular reactivo (**Micrófono ↔ Stop**).
- **Estados automáticos (`useAvatarState.ts`):**
  - `listening` (`Escuchar`): mientras grabas con el micrófono.
  - `speaking` (`Hablar_Normal`): sincronizado con la reproducción de voz TTS.
  - `idle` (`Idle`): listo o pensando.
  - `sleeping` (`Dormir`): tras 20 s de inactividad (muestra párpados azules y globo `zZZ...`; despierta al hacer clic o hablar).
- **Pipeline de voz optimizado (~3–3.5 s hasta empezar a hablar):**
  1. **STT (`/api/stt`):** `MediaRecorder` → Groq `whisper-large-v3-turbo` (`language: 'es'`).
  2. **Cerebro híbrido (`SupabaseAssistantRepository`):** intenta primero `/api/assistant` (Groq `openai/gpt-oss-120b` sobre las notas reales ya cargadas en memoria, 0 viajes a n8n) y, si falta `GROQ_API_KEY`, hace **fallback automático** a la Edge Function oficial `functions/v1/asistente`.
  3. **TTS por bloques (`/api/tts`):** divide `respuesta_voz` en bloques de ~150–170 caracteres, reproduce el bloque 1 al instante mientras precarga el bloque 2 en paralelo, usa `AbortController` al interrumpir y caché LRU por SHA-256 en el servidor.

### B) Grafo de Conocimiento 2D/3D (Columna Derecha)
- Contenedor transparente con borde y desenfoque suave (`backdrop-filter: blur(2.5px)`).
- Paletas pastel independientes para modo oscuro (`PALETTE.dark`) y modo claro (`PALETTE.light`).
- **Memoria de estado:** al cambiar a **Contenido**, abrir un MD o cambiar de pestaña, el grafo pausa su loop (`pauseAnimation()`) sin desmontarse y retoma (`resumeAnimation()`) en la **misma posición, zoom, ángulo 3D y modo 2D/3D**.

### C) Vista «Contenido» (Navegación Progresiva + MD Consolidados + Subir `.md`)
- Transición **Fade** con `motion/react` desde el botón **Contenido** arriba a la izquierda del grafo.
- **3 niveles progresivos (`BuildMemoryHierarchyUseCase`):**
  1. **Materias / Temas** (vista general por asignatura)
  2. **Temas núcleo** (agrupados automáticamente por conceptos compartidos)
  3. **Detalles específicos** (ordenados de general a práctico: `Resumen → Concepto → Duda → Ejercicio → Fecha`)
- **Clic en cualquier card:** abre el documento **MD completo** en `NoteDocumentView.tsx` (las cards de Materia/Tema generan un MD consolidado con todos sus apuntes; el botón **Más específico →** permite bajar de nivel).
- **Lector MD mejorado:** barra superior fija al hacer scroll (`← Volver` + ruta), formato de encabezados `##`/`###`, listas, detección y auto-indentación de bloques de código con resaltado de sintaxis y botón **Copiar**.
- **«+ Agregar contenido»:** formulario inline dentro de **Contenido** para crear una Materia / Tema nueva o existente, escribir apuntes o **adjuntar un archivo `.md`** local; lo guarda vía `guardar_nota` en `/functions/v1/mcp` (generando embedding en Supabase + Obsidian) y refresca silenciosamente el grafo y las cards.

### D) Navegación y PWA
- **Menú de cuenta (`AccountMenu.tsx`):** ícono de persona en la barra superior junto a *Conectar mi IA* que despliega el correo activo y **Cerrar sesión**.
- **Footer oculto en Mis Memorias** para maximizar el espacio de trabajo.
- **PWA completa:** `manifest.webmanifest`, `sw.js` (cachea interfaz estática; deja pasar `/api/`, `/mcp`, OAuth y Supabase por red) y botón `InstallAppButton.tsx`.

---

## 5. Estructura Principal del Código

```text
esfotdevs/
├── README.md · .env.example · package.json · tsconfig.json
├── docs/
│   ├── entrevista/DOC-001.md
│   └── CONTEXTO_PROYECTO_OPENMIND.md
├── n8n/                             # Workflows exportados (entrada_*, caso_*, adaptador_*)
├── vaults/vault-01..10/             # Vaults de Obsidian por estudiante
└── src/
    ├── integration/supabase/
    │   ├── schema.sql               # Esquema base completo
    │   ├── migraciones/             # 001 a 016 (014 conversaciones, 016 planes almacenamiento)
    │   └── functions/
    │       ├── mcp/index.ts         # Servidor MCP OAuth 2.1
    │       └── asistente/index.ts   # Cerebro oficial (n8n + Gemini + límite por plan)
    └── web/OpenMind/
        ├── api/
        │   ├── assistant.ts         # Motor rápido con Groq sobre notas reales
        │   ├── stt.ts               # Proxy STT (Groq whisper-large-v3-turbo)
        │   ├── tts.ts               # Proxy TTS (Colab F5-Spanish + caché SHA-256)
        │   └── create-checkout-session.ts # Suscripciones Stripe
        ├── public/
        │   ├── models/cabeza_animada.glb  # Modelo 3D del búho
        │   ├── icons/ · manifest.webmanifest · sw.js
        │   └── oauth/consent/index.html
        └── src/
            ├── domain/              # Entidades (MemoryNote, MemoryHierarchy, AssistantChat, AssistantAvatar, StoragePlan...) y puertos
            ├── application/         # Casos de uso (GetStudentMemory, SaveMemoryNote, BuildKnowledgeGraph, BuildMemoryHierarchy, AssistantChat, SynthesizeSpeech, TranscribeSpeech...)
            ├── infrastructure/      # Adaptadores Supabase, MCP, Stripe, ApiTextToSpeechGateway, ApiSpeechToTextGateway
            └── presentation/        # HomePage, MyMemoriesSection, MemoryDashboard, KnowledgeGraph, MemoryContentPanel, NoteDocumentView, AssistantSection, OwlAvatar, AccountMenu, PricingSection
```

---

## 6. Configuración y Comandos

### Variables de entorno (`.env` en la raíz, nunca subir a Git)
```env
# Opcionales (por defecto usa la instancia oficial sxiooanldoifxvdjddsy)
VITE_SUPABASE_URL=https://sxiooanldoifxvdjddsy.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...

# Servidor TTS en Google Colab (solo servidor / Vercel)
TTS_API_URL=https://quintuple-dork-depravity.ngrok-free.dev

# Groq para STT (/api/stt) y motor rápido de voz (/api/assistant) (solo servidor / Vercel)
GROQ_API_KEY=gsk_...

# Stripe suscripciones (solo en despliegue con pagos)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
VITE_STRIPE_CHECKOUT_URL=/api/create-checkout-session
VITE_STRIPE_CURRENCY=usd
STRIPE_SECRET_KEY=sk_test_...
SUPABASE_SERVICE_ROLE_KEY=
```

### Comandos principales (desde la raíz `esfotdevs`)
```powershell
npm install
npm --prefix src/web/OpenMind install
npm run dev:web        # Levanta la web + middlewares /api/* en http://localhost:5173
npm run lint:web       # ESLint de src/web/OpenMind
npm run build:web      # TypeScript (tsc -b) + Vite build
```

---

## 7. Estado de Ramas y Pendientes de Despliegue

- **`brsm2005/edutech26-t2-esfotdevs` (`upstream`):**
  - `main`: versión base original.
  - `asistente` (PR #31 abierto): PWA + cerebro oficial + modelo de almacenamiento (migración `016`).
- **Tu rama local (`feat/asistente-buho-voz`):**
  - Basada en `upstream/asistente` con todo el búho 3D, STT, TTS optimizado, motor rápido híbrido, menú de cuenta, Mis Memorias transparente, vista **Contenido** jerárquica con MD consolidados, resaltado de código y subida directa de `.md`.
- **Antes de abrir tu PR hacia `asistente`:**
  - Confirmar que `USE_MOCK_MEMORIES = false` en `src/web/OpenMind/src/App.tsx` (ya está en `false`).
  - Configurar `TTS_API_URL` y `GROQ_API_KEY` en las variables de entorno de Vercel.
  - En Supabase (`sxiooanldoifxvdjddsy`), recordar correr la migración `016_planes_almacenamiento.sql` y redesplegar `mcp` y `asistente` según el checklist del equipo.

## Conceptos relacionados
- [[silabo-openmind|OpenMind]]