# Tech Primer — How the AI SaaS Boilerplate Is Wired

> For someone with a coding background learning the web/fullstack + AI stack used here.

## Part A — The four roles everything builds on

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│  BROWSER     │  HTTP   │  SERVER      │  SQL    │  DATABASE   │
│  (runs UI)   │ ──────► │  (runs logic)│ ──────► │ (stores data)│
└─────────────┘  ◄────── └──────────────┘ ◄────── └─────────────┘
   React/Next      JSON      Next.js +          SQL         Postgres
   HTML/CSS/JS    responses  FastAPI          statements
```

1. **Frontend** — code running in the browser. Draws UI, holds local state.
2. **Backend** — code on a server. Verifies identity, applies business rules, touches DB. Never trusts the browser.
3. **Database** — persistent storage, queried in SQL.
4. **API** — the backend's published contract: URL + method + JSON in/out.

Every feature = browser sends HTTP request → server decides → DB reads/writes → response.

## Part B — Tech dictionary

### Frontend (apps/web)

| Tech | What it is | Why used |
|---|---|---|
| TypeScript | JS with compile-time types | Typos fail at build, not runtime |
| Node.js | JS runtime outside the browser (like JVM for Python) | Next.js runs on it |
| React | UI-as-components; `useState` changes re-run render | Every interactive page |
| Next.js | React framework = router + SSR + built-in HTTP server | One package = frontend AND backend |
| — App Router | Filesystem = URLs: `app/(dashboard)/files/page.tsx` → `/files`; `(…)` folders are groups, not URL parts | Clean URL architecture |
| — `"use client"` | Opt-in browser execution (state/interactivity) | Only interactive files are client |
| — Route Handlers | `app/api/**/route.ts` files = backend endpoints | /api/chat, /api/kb/* |
| — middleware.ts | Intercepts every request before routing | The RBAC bouncer |
| Tailwind CSS | Styling via utility classes | No CSS file management |
| shadcn/ui + Radix | Owned, accessible component sources | @/components/ui/* |
| lucide-react | Icons as components | <Sparkles /> etc. |
| sonner | Toast notifications | toast.error(...) |
| zod | Runtime JSON schema validation | Body validation in route handlers |
| NextAuth v5 | Login handlers + session cookies + auth() helper | Whole auth stack |

### Data layer

| Tech | What it is | Why used |
|---|---|---|
| PostgreSQL | Serious relational DB server | Source of truth |
| Prisma | TS ORM: `prisma.file.create(...)` → SQL; schema.prisma defines tables | Frontend server talks DB without SQL strings |
| SQLAlchemy async | Python's equivalent ORM | FastAPI → same DB |
| Docker | Isolated containers; `docker compose up` boots infra | Postgres/Redis/Ollama everywhere identical |
| Redis | In-memory key-value store | Cache + rate limiting |

### Python side (apps/api)

| Tech | What it is | Why used |
|---|---|---|
| venv | Isolated Python interpreter + deps | apps/api/.venv |
| FastAPI | Python web framework; typed functions → HTTP endpoints | Backend #2 |
| Pydantic | Type-hint validation | Request models |
| JWT / bcrypt | Signed identity token / password hashing | apps/api/core/security.py |

### AI layer

| Tech | What it is | Why used |
|---|---|---|
| Ollama | Local model server exposing HTTP on :11434 | All AI, zero external keys |
| llama3.2 | The generation model | Chat/content/automation |
| all-MiniLM | Embedding model (text → 384 floats) | KB vector search |
| ReadableStream | HTTP responses delivered in pieces | Live "typing" effect |

### Repo plumbing

| Tech | What it is |
|---|---|
| Turborepo | Multi-package build orchestrator |
| npm workspaces | Local packages importable as `@ai-saas/...` |

## Part C — The four wired flows

### Flow 1 — Login (trust chain)
```
login page → POST /api/auth/... (NextAuth)
  → lib/auth.ts credentials provider
     → prisma.user (Postgres) → bcrypt.compare
     → JWT in httpOnly cookie (browser sends it on every request)
→ later requests: middleware.ts runs FIRST
     auth() → session/user/role
     no session → /login?callbackUrl=…
     /admin/* wrong role → /dashboard
```

### Flow 2 — AI Chat (streaming chain)
```
chat-interface.tsx → useChat → fetch POST /api/chat
→ app/api/chat/route.ts:
     auth() check
     prisma: conversation + user message
     fetch http://localhost:11434 (Ollama | llama3.2)
     pipe stream → browser ReadableStream
     onFinish: prisma stores assistant message
browser: reader.read() loop → setOutput per chunk → re-render
```

### Flow 3 — KB upload (multi-tech chain)
```
files/page.tsx → FormData POST /api/kb/files
→ route.ts: auth, ≤25MB, prisma.file.create (UPLOADING)
  ① extractText: pdf/docx → spawn python3 ../../apps/api/extract_text.py
       pypdf layout mode → Tesseract OCR fallback
  ② chunkText → overlapping chunks
  ③ fetch Ollama /api/embeddings (all-MiniLM) → 384 floats/chunk
  ④ prisma.chunk.createMany (text + metadata.embedding) → Postgres
     status READY → delete cascades chunks
```

### Flow 4 — Automation (client-side engine)
```
automation/page.tsx (browser-only)
  localStorage = workflows + execution log
  triggers: schedule timer / file upload
  actions reuse server endpoints: /api/chat, /api/kb/*
  log entry per run (status/output)
```

## Part D — Self-study order
1. `docker-compose.yml` — the 3 containers
2. `apps/web/app/api/chat/route.ts` — best single file (auth + DB + Ollama + streaming)
3. `apps/web/app/(dashboard)/content/page.tsx` — config-driven UI
4. `apps/web/middleware.ts` + `lib/auth.ts` — trust chain
5. `apps/web/lib/kb.ts` — multi-tech flow
6. `packages/database/prisma/schema.prisma` — data model
7. `apps/api/app/main.py` — FastAPI structure

Name = role: `page.tsx` UI · `route.ts` endpoint · `lib/*` shared logic · `middleware.ts` bouncer · `schema.prisma` DB truth.
