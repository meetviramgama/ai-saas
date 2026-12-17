# AI SaaS Boilerplate — Project Guide for Resume & Interviews

## One-line pitch

> Built a production-grade, full-stack AI SaaS platform (monorepo: Next.js 15 + FastAPI + PostgreSQL + local LLM inference via Ollama) with authentication & RBAC, streaming AI chat, a RAG-powered Knowledge Base with OCR fallback, and a trigger-based Automation engine — 20+ DB models, two backends, Dockerized local inference, zero dependence on paid external AI APIs.

## Architecture

```
┌─────────────────── Turborepo monorepo ───────────────────┐
│                                                          │
│  apps/web          Next.js 15 (App Router) + React 19    │
│   ├─ (marketing)   Landing page                          │
│   ├─ (auth)        Login / Register (NextAuth v5)        │
│   ├─ (dashboard)   Chat, Agents, Content, Automation,    │
│   │                Playground, Knowledge Base, Settings   │
│   ├─ (admin)       Admin panel (RBAC-protected)          │
│   └─ app/api/…     Route Handlers (auth, chat, KB, etc.) │
│                                                          │
│  apps/api          FastAPI (Python) — JWT, admin, agents,│
│                    billing, files endpoints               │
│                                                          │
│  packages/         database (Prisma), shared (types),    │
│                    ui, agents (tools/memory)              │
│                                                          │
│  Docker: PostgreSQL 16 :5434 · Redis :6381 · Ollama :11434│
└──────────────────────────────────────────────────────────┘
```

## Part-wise breakdown

### 1. Monorepo & tooling
**Tech:** Turborepo, npm workspaces, TypeScript 5.6, ESLint 9, Prettier, Husky, tsx.
One repo, two apps (TS web + Python API) + four shared packages, cached parallel builds, one-command DB tooling (`db:generate/migrate/push/studio/seed`).
**Impact:** shared types mean frontend/API contracts can't drift silently.

### 2. Frontend (Next.js 15 App Router)
**Tech:** Next.js 15, React 19, Tailwind CSS, shadcn/ui + Radix, lucide-react, sonner.
- Route groups (`(marketing)`, `(auth)`, `(dashboard)`, `(admin)`) each with dedicated layouts.
- Server Components for data-heavy pages (/admin queries Prisma directly server-side).
- Client components only where interactive (streaming chat, automation builder, uploads).
**Impact:** demonstrates the modern server-first React paradigm.

### 3. Auth, sessions & RBAC
**Tech:** NextAuth v5, credentials provider, bcrypt (12 rounds), JWT session cookies, middleware.
- `middleware.ts`: public paths pass, unauthenticated → /login (with callbackUrl), /admin/* → ADMIN/SUPER_ADMIN only.
- Hardened Route Handlers (structured JSON errors, no stack-trace leaks).
**Impact:** the #1 interview topic; enforced at middleware layer, not just UI.

### 4. Database & data modeling
**Tech:** PostgreSQL 16 (Docker), Prisma ORM, 20+ models.
Models: User, Account/Session, Team/TeamMember/TeamInvite, Subscription/Plan, ApiKey (SHA-256 hashed, prefix-only display), Conversation/Message, File/Chunk, Usage, AuditLog + enums.
**Key solved problem:** SQLAlchemy `Enum(...)` needed explicit `name="..."` to match Prisma's CamelCase PG enum types — two ORMs, one schema, no conflicts.

### 5. Python API (FastAPI)
**Tech:** FastAPI, Pydantic v2, SQLAlchemy 2 async, asyncpg, passlib/bcrypt (pinned 4.0.1 vs 5.x conflict), JWT bearer, DI via `CurrentUser`.
Endpoints: auth, users, agents, chat, files, api_keys, admin, billing.
**Impact:** proves backend breadth — async Python + typed schemas, the ML-serving standard.

### 6. AI layer (fully local)
**Tech:** Ollama (Docker), Llama 3.2 (generation), all-MiniLM (embeddings, 384-dim).
- Streaming chat: Ollama → Next.js /api/chat Route Handler → ReadableStream/TextDecoder client, assistant message persisted onFinish.
- Zero external API keys / per-token cost; on-prem privacy story.
**Impact:** "streamed LLM responses end-to-end with DB persistence" — strong, verifiable bullet.

### 7. Knowledge Base / RAG (standout)
**Tech:** server-side extraction (pypdf layout mode + Tesseract OCR/Poppler fallback), semantic chunking, 384-dim embeddings, cosine-similarity retrieval, Prisma persistence.
Pipeline: Upload → extract (OCR fallback for scans) → chunk → embed → vector search → RAG context → Ask-AI.
Bugs solved: identical-text-from-every-PDF (OCR fallback chain); vector(1536) schema vs 384-dim model (metadata storage trade-off).

### 8. Automation engine (mini Zapier)
**Tech:** React builder UI, Route-Handler execution engine, persisted execution logs.
Triggers: Schedule (cron), File Upload. Actions: ai_generate, run_agent, rag_index (reads real KB counts from DB).
**Impact:** decoupled trigger/action design with observability log; 6/6 combinations verified live.

### 9. Billing scaffolding (Stripe)
**Tech:** @stripe/react-stripe-js, Plan/Subscription models, webhook route, per-plan limits in schema.
**Honest scope:** scaffolded + feature-flagged (ENABLE_BILLING=false). Say "architected/scaffolded", NOT "processed payments".

### 10. Admin & analytics
**Tech:** Server Components + Prisma aggregations, RBAC-gated sidebar.
Platform stats (users, messages, conversations, tokens), full user-management table. Think "internal tooling", not just user-facing product.

### 11. Infrastructure
**Tech:** Docker Compose (Postgres 16, Redis, Ollama with persistent model volumes), 12-factor .env config shared by both apps, Redis rate-limit settings.
Reviewer experience: `docker compose up` + model pull = fully working.

## Engineering challenges (interview gold)

1. **Bcrypt/passlib conflict** — passlib 1.7.4 incompatible with bcrypt 5.x → pinned bcrypt==4.0.1.
2. **Dual-ORM enum collision** — SQLAlchemy lowercase PG enums vs Prisma CamelCase → explicit `name=` mapping.
3. **Vector dimensionality mismatch** — 1536-dim schema vs 384-dim local model → metadata storage + articulated trade-off.
4. **Scanned-PDF extraction** — two-stage: pypdf layout mode, then Tesseract/Poppler OCR fallback; verified with image-only PDF.
5. **Config root-causing** — diagnosed DB auth failures to `.env` path resolution rather than patching symptoms.
6. **Streaming + persistence ordering** — token stream to client while assistant message commits onFinish.

## Resume bullets (full version)

**AI SaaS Platform (Full-Stack, Local-LLM)** — Next.js 15, React 19, FastAPI, PostgreSQL, Prisma, Ollama
- Built a Turborepo monorepo housing a Next.js 15 frontend and async FastAPI backend sharing one PostgreSQL schema via Prisma + SQLAlchemy, with middleware-enforced RBAC (NextAuth v5, bcrypt).
- Implemented live token-streaming AI chat (Ollama/Llama 3.2 → Route Handler → ReadableStream) with conversation persistence in PostgreSQL.
- Engineered an end-to-end RAG pipeline — file upload, PDF extraction with Tesseract-OCR fallback for scanned docs, semantic chunking, 384-dim embeddings (all-MiniLM), cosine-similarity retrieval into LLM context.
- Designed a trigger–action Automation engine (Schedule/File-Upload × LLM-generate/Agent/RAG-index) with a persisted execution log; verified all workflow combinations end-to-end.
- Modeled 20+ Prisma entities (teams, plans/subscriptions, usage metering, files/chunks, audit logs) consumed by two ORMs without schema conflict; scaffolded Stripe billing behind a feature flag.
- Dockerized the stack (Postgres, Redis, Ollama) for one-command, zero-external-API startup.

## Resume bullets (ultra-short)
- Built a full-stack AI SaaS boilerplate (Next.js 15 + FastAPI + PostgreSQL) with JWT/RBAC auth, streaming local-LLM chat (Ollama), and a complete RAG knowledge base including OCR extraction for scanned PDFs.
- Designed a trigger-based automation engine and a 20+ model Prisma schema shared by dual ORMs, fully Dockerized with local inference for zero-cost, private operation.

## Interview framing checklist

| Say confidently | Frame carefully |
|---|---|
| bcrypt auth, JWT sessions, middleware RBAC | Stripe = "scaffolded/feature-flagged" |
| Token streaming, Ollama integration | Teams = "schema supports multi-tenancy, single-tenant mode enabled" |
| RAG: chunking, embeddings, cosine search, OCR | Billing page = "not configured in local deployment" |
| Dual-ORM schema coexistence | Usage analytics = "metering modeled" |

## Numbers
- 2 backend stacks (TS Route Handlers + async FastAPI) on 1 shared DB
- 20+ Prisma models; 8 dashboard + 4 auth + 3 admin pages
- 384-dim embeddings; zero external AI APIs
- 6/6 automation workflows verified live
- 100% runnable offline after `docker compose up`

## How to run (for anyone reviewing the project)
1. `docker compose up -d` (Postgres :5434, Redis :6381, Ollama :11434)
2. `ollama pull llama3.2 && ollama pull all-minilm` (first run only)
3. `npx prisma db push && npm run db:seed` (from packages/database)
4. FastAPI: from `apps/api/`, `../../venv/bin/uvicorn app.main:app --reload --env-file ../../.env --port 8000`
5. Web: `npm run dev` (Turborepo) → http://localhost:3000
6. Test accounts: demo@example.com / Demo1234! · admin@example.com / Admin123! (SUPER_ADMIN)
