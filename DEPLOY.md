# Deployment Guide — Vercel + Neon + Upstash + Cloudflare R2

## Prerequisites installed
- Node.js 22 ✅
- GitHub CLI (`gh`) ✅  
- Vercel CLI (`vercel`) ✅
- Git ✅

---

## Step 1 — Set up external services (do this first)

### A. Neon (serverless Postgres with pgvector)
1. Go to https://neon.tech → Sign up → New Project
2. Region: `us-east-1` (matches Vercel `iad1`)
3. Copy the **connection string** — looks like:  
   `postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech/adcreative?sslmode=require`
4. In the Neon SQL editor, run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```

### B. Upstash QStash (serverless job queue)
1. Go to https://console.upstash.com → QStash tab
2. Copy these three values:
   - `QSTASH_TOKEN`
   - `QSTASH_CURRENT_SIGNING_KEY`
   - `QSTASH_NEXT_SIGNING_KEY`

### C. Cloudflare R2 (object storage)
1. Go to https://dash.cloudflare.com → R2 → Create bucket → name it `adcreative`
2. R2 → Manage R2 API Tokens → Create token (Object Read & Write)
3. Copy `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`
4. On the bucket → Settings → Public access → Allow → copy the `r2.dev` URL as `STORAGE_PUBLIC_URL`

### D. Other services (fill in as you go)
- **Anthropic**: https://console.anthropic.com → API Keys
- **Langfuse**: https://cloud.langfuse.com → Settings → API Keys
- **Stripe**: https://dashboard.stripe.com → Developers → API Keys
- **Google OAuth**: https://console.cloud.google.com → Credentials → OAuth 2.0
- **Meta Ad Library / Marketing API**: https://developers.facebook.com
- **Reddit API**: https://www.reddit.com/prefs/apps → Create app (script type)

---

## Quick Deploy (3 commands after services are set up)

```bash
# 1. Install dependencies (run in c:\Users\spars\OneDrive\Desktop\marketing)
npm install

# 2. Push to GitHub
gh auth login   # only needed once
gh repo create ai-ad-creative --private --source=. --remote=origin --push

# 3. Deploy to Vercel
vercel login    # only needed once
vercel --prod
```

---

## Step 4 — Set environment variables in Vercel

After deploy, go to https://vercel.com → Your project → Settings → Environment Variables.

Add ALL variables from `.env.example`. The minimum required to boot:

```
DATABASE_URL          = (Neon connection string)
AUTH_SECRET           = (run: openssl rand -base64 32)
AUTH_URL              = https://your-project.vercel.app
ANTHROPIC_API_KEY     = sk-ant-...
QSTASH_TOKEN          = (from Upstash)
QSTASH_CURRENT_SIGNING_KEY = (from Upstash)
QSTASH_NEXT_SIGNING_KEY    = (from Upstash)
STORAGE_PROVIDER      = r2
R2_ACCOUNT_ID         = (from Cloudflare)
R2_BUCKET             = adcreative
R2_ACCESS_KEY_ID      = (from Cloudflare)
R2_SECRET_ACCESS_KEY  = (from Cloudflare)
STORAGE_PUBLIC_URL    = https://pub-xxx.r2.dev
NEXT_PUBLIC_APP_URL   = https://your-project.vercel.app
CRON_SECRET           = (any random string)
```

---

## Step 5 — Run database migrations

After setting env vars in Vercel, run from your local machine (with `.env.local` set):

```bash
# Push schema to Neon
npm run db:push

# Seed built-in format templates
npm run db:seed
```

---

## Step 6 — Redeploy with env vars active

```bash
vercel --prod
```

Or trigger a redeploy from the Vercel dashboard.

---

## Step 7 — Configure Stripe webhook

1. Stripe Dashboard → Webhooks → Add endpoint
2. URL: `https://your-project.vercel.app/api/stripe-webhook`
3. Events: `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`
4. Copy the signing secret → set as `STRIPE_WEBHOOK_SECRET` in Vercel

---

## Step 8 — Configure Google OAuth callback

In Google Cloud Console → OAuth 2.0 → Authorized redirect URIs, add:
```
https://your-project.vercel.app/api/auth/callback/google
```

---

## Step 9 — Verify deployment

```bash
# Check the app is live
curl https://your-project.vercel.app/api/auth/session

# Check cron jobs are configured
vercel crons list
```

Expected crons:
- `0 * * * *` → `/api/cron/pull-results` (every hour)
- `0 0 1 * *` → `/api/cron/reset-credits` (1st of month)

---

## Architecture on Vercel

```
Browser → Vercel Edge (Next.js)
              ↓
         API Routes (serverless, 60s timeout)
              ↓ async jobs
         Upstash QStash ──→ /api/workers/* (serverless workers)
              ↓
         Neon Postgres (pgvector)   ← all data
         Cloudflare R2              ← images & videos
         External services:
           Crawl4AI, ComfyUI, Kokoro, Wan, LatentSync (hosted GPU)
           Meta APIs, Reddit API, Stripe, Langfuse
```

## Local dev (Docker-based, BullMQ)

```bash
# Start local infrastructure
docker-compose up -d

# Set in .env.local:
# QUEUE_PROVIDER=bullmq
# DATABASE_URL=postgresql://postgres:postgres@localhost:5432/adcreative

npm run dev          # Next.js on :3000
npm run worker:dev   # BullMQ workers (separate terminal)
```
