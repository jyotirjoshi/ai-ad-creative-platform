# Project Standards — AI Ad Creative Platform

## Stack
- **Framework:** Next.js 15 (App Router) + TypeScript (strict)
- **Database:** PostgreSQL with pgvector extension, Drizzle ORM
- **Auth:** Auth.js (NextAuth v5) with credentials + OAuth providers
- **Billing:** Stripe + credit ledger table (double-entry style)
- **AI:** Anthropic Claude API via Vercel AI SDK (`ai` package)
- **Tracing:** Langfuse for all LLM calls and pipeline steps
- **Queues:** BullMQ (Redis-backed)
- **Image Gen:** ComfyUI running Qwen-Image models
- **Video Gen:** Kokoro (voice), Wan 2.x (video), LatentSync (lip-sync)
- **External APIs:** Meta Ad Library API, Meta Marketing API, Reddit API
- **Scheduler:** Postiz for organic posting
- **UI:** shadcn/ui + Tailwind CSS v4

## Conventions
- Use `src/` directory structure
- All database access through Drizzle ORM — no raw SQL in route handlers
- Every LLM call traced via Langfuse with cost tracking
- Credits charged BEFORE job starts; refunded on failure (DB transaction)
- API routes are thin — business logic in `src/lib/`
- Background jobs in `worker/` directory, processed by BullMQ
- Feature 1 (Brand Learning) output feeds every downstream step
- Never use real people's likenesses without a licence
- All env vars documented in `.env.example`

## Naming
- Files: `kebab-case.ts`
- Components: `PascalCase.tsx`
- DB tables: `snake_case`
- API routes: `kebab-case` directories
- Env vars: `UPPER_SNAKE_CASE`
