# InBFF — AI Ad Creative Platform

Generate, test, and scale ad creative with AI. 16 interconnected features covering the full ad creative pipeline from brand analysis to performance optimization.

## AI UGC Studio

The UGC flow now uses OpenAI script drafting, HeyGen Avatar IV presenters and Creatomate composition, with script approval, licensed creator curation, asynchronous jobs, private MP4 storage, previews, downloads and campaign association.

**Start here:** [AI UGC setup guide](docs/AI_UGC_SETUP.md) and [environment variable example](docs/ai-video.env.example). Provider credentials and a real-product acceptance test are required before launch. Configure Google OAuth: the former email-only credentials login has been removed.

## Quick Start

### Prerequisites
- Node.js 24+
- Docker (for Postgres, Redis, ComfyUI, Crawl4AI)
- Anthropic API key (Claude)
- Meta Ad Library API access
- Meta Marketing API access
- Reddit API credentials
- Stripe account
- Langfuse account (optional, for tracing)

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Copy and fill in environment variables:**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your API keys
   ```

3. **Start infrastructure (Postgres, Redis, etc.):**
   ```bash
   docker-compose up -d
   ```

4. **Run database migrations:**
   ```bash
   npm run db:push
   npx tsx src/lib/db/seed.ts  # Seeds built-in format templates
   ```

5. **Start the dev server:**
   ```bash
   npm run dev
   ```

6. **Start the background worker (separate terminal):**
   ```bash
   npm run worker:dev
   ```

7. Open [http://localhost:3000](http://localhost:3000)

## Features

| # | Feature | Description |
|---|---------|-------------|
| 1 | **Brand Learning** | Crawl a site → extract brand profile (products, tone, palette, audience) with Crawl4AI + Claude |
| 2 | **Ad Radar** | Pull competitor ads from Meta Ad Library API. Flag long-running ads as likely winners. pgvector similarity search. |
| 3 | **Audience Research** | Collect reviews from Reddit → Claude clusters into personas (pains, desires, language) and identifies gaps |
| 4 | **Campaign Planner** | AI agent reads brand profile, personas, Radar winners, and learnings → proposes a campaign. Vercel AI SDK + tool calling. |
| 5 | **Format Library** | YAML/JSON templates for each ad format (meme, tweet, billboard, etc.). Users can add their own. |
| 6 | **Static Ad Generator** | Claude writes copy → Qwen-Image renders ad with text inside the image via ComfyUI |
| 7 | **Remix Anything** | Vision model analyzes competitor ad → Qwen-Image-Edit rebuilds it for your brand (copies idea, not branding) |
| 8 | **AI Creator Studio** | Generate AI creator reference sheets with Qwen-Image. Same face reused across videos. |
| 9 | **AI UGC Studio** | Product → approved OpenAI script → licensed HeyGen Avatar IV presenter → Creatomate captions/branding → private vertical MP4 |
| 10 | **Approval Queue** | Swipe-style card queue. Approve, reject, or "make more like this". Rejections become learnings. |
| 11 | **Content Calendar** | Schedule approved assets to TikTok, Instagram, YouTube Shorts via Postiz. Auto-fill empty slots. |
| 12 | **Bulk Meta Launch** | Create campaigns, ad sets, and ads through Meta Marketing API. Records IDs for matching. |
| 13 | **Results & Winner Detection** | Scheduled job pulls insights per creative. Computes thumbstop, hold rate, CPA, ROAS. Flags winners/losers. |
| 14 | **Learning Loop** | Results and rejections become learnings (text + embeddings). Planner reads relevant ones. Winners spawn variations. |
| 15 | **Credits, Plans & Workspaces** | Credits charged before jobs start, refunded on failure. Stripe for plans. Auth.js for login. |
| 16 | **Chat with Agent** | Side chat using same Vercel AI SDK tools. Asks confirmation before spending budget. |

## Architecture

```
src/
├── app/
│   ├── (auth)/login/          # Login page
│   ├── dashboard/             # Feature UI pages
│   ├── api/                   # API routes (thin handlers)
│   └── storage/               # File serving route
├── lib/
│   ├── db/                    # Drizzle ORM + schema
│   ├── ai/                    # Claude client
│   ├── auth/                  # Auth.js config
│   ├── billing/               # Stripe + credit ledger
│   ├── tracing/               # Langfuse
│   ├── queue/                 # BullMQ
│   ├── crawlers/              # Crawl4AI
│   ├── meta/                  # Meta Ad Library + Marketing API
│   ├── reddit/                # Reddit API
│   ├── image/                 # rembg, ComfyUI, storage
│   ├── video/                 # Kokoro, Wan, LatentSync, FFmpeg
│   ├── brand-learning/       # Feature 1
│   ├── ad-radar/              # Feature 2 (in meta/)
│   ├── audience-research/    # Feature 3
│   ├── campaign-planner/     # Feature 4
│   ├── format-library/       # Feature 5
│   ├── static-ad/            # Feature 6
│   ├── remix/                # Feature 7
│   ├── ai-creators/          # Feature 8
│   ├── ugc-video/            # Feature 9
│   ├── approval-queue/       # Feature 10
│   ├── content-calendar/    # Feature 11
│   ├── results/              # Feature 13
│   ├── learning-loop/       # Feature 14
│   ├── billing/              # Feature 15
│   └── chat-agent/          # Feature 16
├── components/               # Shared UI components
└── types/                    # Shared types
worker/
└── index.ts                  # BullMQ workers for all background jobs
```

## Key Design Decisions

- **Credits before jobs:** Every generation charges credits in a DB transaction before starting. Failed jobs refund automatically.
- **Brand profile feeds everything:** Feature 1's output is read by Features 4, 6, 7, 9.
- **Learnings are bidirectional:** Rejections and performance results both create learnings. The Planner reads them before proposing campaigns.
- **Winner spawning:** When a creative wins (>1.5x account avg ROAS), the system automatically queues variations with different formats, creators, or openings.
- **Agent confirmation:** The chat agent (Feature 16) and campaign planner (Feature 4) must get user confirmation before spending credits or launching ads.
- **No real people:** AI Creator Studio only generates synthetic creators. Real likenesses require a licence.
