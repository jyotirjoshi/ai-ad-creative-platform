# InBFF AI UGC Studio — setup and launch

The implementation lives at `/dashboard/ugc-videos`. It uses the existing Next.js/Vercel app, Neon database, Auth.js users, brand catalog, campaigns and S3/R2 storage. No GPU infrastructure or custom video model is needed.

**Live provider generation has not been validated yet:** credentials are not available in the development environment. Finish the account setup and run the acceptance test below before enabling customer use. Automated tests use a real embedded PostgreSQL engine and mocked paid-provider responses, not live avatar generation.

Gemini script drafting is supported via Google’s OpenAI-compatible endpoint. Set `GEMINI_API_KEY` and optionally `GEMINI_SCRIPT_MODEL` (default `gemini-2.5-flash`). Gemini takes priority when its key is present; otherwise the existing OpenAI configuration is used. A provider error never silently switches providers. Script validation and user approval remain mandatory.

## 1. Configure server environment variables

Add these in your hosting provider’s environment settings (for local development use `.env.local`). Never add credentials to a `NEXT_PUBLIC_*` variable, git, screenshots or chat. `NEXT_PUBLIC_APP_URL` is only your public app origin.

| Service | Variables | What you need |
| --- | --- | --- |
| Existing database | `DATABASE_URL` | Existing Neon connection string; verify it and apply the migration below |
| Authentication | `AUTH_SECRET`, `AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth application; callback `https://YOUR-APP/api/auth/callback/google` |
| Script drafting | `OPENAI_API_KEY`; optional `OPENAI_SCRIPT_MODEL=gpt-4.1-mini` | OpenAI API project with billing enabled |
| Avatar IV | `HEYGEN_API_KEY` | HeyGen API billing/credits and a licensed voice ID for every curated creator |
| Composition | `CREATOMATE_API_KEY` | Creatomate project with rendering and automatic transcription enabled; no template is required |
| Creator library | `AI_VIDEO_AVATARS_JSON` | A small JSON array of approved image/voice combinations, described below |
| Background jobs | `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Upstash QStash credentials; allow QStash access through deployment protection |
| Callback security | `AI_VIDEO_WEBHOOK_SECRET` | Random secret of at least 32 characters; generate locally with `openssl rand -hex 32` |
| App address | `NEXT_PUBLIC_APP_URL` | Reachable HTTPS origin, without a path, e.g. `https://app.example.com` |
| Recovery schedule | `CRON_SECRET` | Separate random secret and a scheduler calling the recovery URL every 5 minutes |
| S3 option | `STORAGE_PROVIDER=s3`, `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Private bucket and credentials allowed to PutObject/GetObject under workspace prefixes |
| R2 alternative | `STORAGE_PROVIDER=r2`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Private R2 bucket and object read/write credentials; use instead of S3 variables |
| Optional estimate | `AI_VIDEO_ESTIMATED_USD_PER_MINUTE` | Your combined budget estimate for presenter, render and other costs per finished minute; no price is assumed |

`STORAGE_PUBLIC_URL` is not required for these generated videos. Final objects stay private and fresh 15-minute signed URLs are issued after authorization. Product/brand/creator source images must be publicly readable HTTPS assets for the generation providers.

### Creator library example

Replace every placeholder. The image must depict a person/character you are licensed to animate, and the HeyGen voice must be licensed for your intended commercial use. Do not copy a stranger’s photo. Do not use the old self-hosted Creator Studio’s image as a licensed provider asset without checking its rights.

```json
[
  {
    "id": "alex-en",
    "name": "Alex",
    "description": "Warm, conversational · English",
    "imageUrl": "https://YOUR-ASSET-HOST/licensed-alex.jpg",
    "voiceId": "YOUR-LICENSED-HEYGEN-VOICE-ID",
    "rightsConfirmed": true
  }
]
```

Set the JSON as one environment-variable value. Up to 12 entries, unique IDs. An empty/invalid library disables generation. HeyGen's v3 `type: image` path explicitly uses Avatar IV; the internal creator ID is not a HeyGen stock-avatar ID. The API sends the curated image, licensed voice and approved script. Validate each combination with your HeyGen plan.

### Authentication change

The old Credentials provider accepted an existing email without verifying a password. It has been removed; sign-in now uses Google OAuth. Existing insecure JWTs are invalidated by an authentication-version check. Configure Google before deployment. Existing users whose email is already in the database may need an operator to link their verified Google account following Auth.js account-linking rules; automatic unverified email linking is intentionally not enabled.

The migration adds the missing Auth.js `accounts.type` and integer `accounts.expires_at` columns. Existing camelCase token columns are retained with correct adapter property mappings. The legacy `expiresAt` timestamp is left intact.

## 2. Install and migrate

Use Node.js 24+:

```bash
npm ci
npm run db:ugc-migrate
npm run typecheck
npm test
npm run build
```

The migration runner loads `.env.local`, uses an atomic Neon transaction, and is safe to rerun. `drizzle/0001_ai_video_studio.sql` is additive and assumes the existing users/workspaces/campaigns/accounts tables already exist. It adds `video_generations`, rate-limit counters, indexes and auth columns. Back up the existing database first. On a brand-new database, enable the existing project's pgvector extension and initialize the full existing schema with `npm run db:push`, then apply this migration. The old `db:migrate` script has no migration journal and is not the runner for this change.

The Studio reads products directly from `brand_profiles.products`. Product identity is derived from brand ID and product contents; array reordering does not change identity. Each generation stores an immutable product/creator snapshot so a later catalog edit cannot silently change a paid video. A product edited after selection must be refreshed before submission.

## 3. Enable recovery scheduling

Call `GET https://YOUR-APP/api/cron/ai-video` every five minutes with:

```text
Authorization: Bearer YOUR_CRON_SECRET
```

Use your hosting scheduler or an external scheduler that supports a secret authorization header. For Vercel plans supporting frequent cron execution, add this to the existing `vercel.json` and configure `CRON_SECRET`:

```json
{ "crons": [{ "path": "/api/cron/ai-video", "schedule": "*/5 * * * *" }] }
```

Preserve the file's other settings. Check your plan's cron frequency limits. QStash handles normal delayed progress checks; the schedule is essential recovery for crashes and queue-publication failures. QStash delivers to `/api/workers/ai-video`. All worker requests require valid QStash signatures, including development. Generation never runs synchronously in the UI request.

Deploy on a plan with at least **180 seconds** per worker invocation and enough memory for a bounded 100 MB MP4 buffer. The database lease is 240 seconds. Video length is capped at 120 seconds; the default script targets about 25–40 seconds. Check output quality, memory and provider limits before increasing those bounds.

## 4. Campaigns and affiliate links

The repository already has campaign records, but no separate affiliate-commerce subsystem. Studio associates with existing workspace campaigns using `campaign_id`; it does not create a replacement affiliate system. To mark an existing campaign as affiliate-enabled, store its approved HTTPS affiliate URL in `campaigns.metadata.affiliateUrl`. The rest of the campaign metadata must be retained. The Studio recognizes that field and records the URL snapshot when generation begins.

Select an affiliate campaign **before** generating to burn its affiliate disclosure into the video. The affiliate link remains in the campaign record; MP4 files cannot contain clickable purchase links. Use the campaign link in the publishing caption, landing page or platform CTA. Post-generation association is available in the preview panel; adding an affiliate association to a video that lacks the rendered affiliate disclosure is rejected. Association changes never rewrite a rendered MP4.

## 5. First real-product acceptance test

1. Sign in, select a workspace, and verify an existing product has factual description, features and a public HTTPS image. Add a logo and brand color if desired.
2. Open AI UGC Studio. Its setup checklist should show no missing configuration. Confirm a curated creator appears.
3. Draft a script for each of the three formats. Verify facts, edit as needed, and approve the exact script. Editing product/creator/format/script/campaign invalidates approval.
4. Generate **one** video. Record start time, HeyGen job ID, Creatomate render ID, completion time and provider invoices/credit usage. Do not run bulk tests before checking cost.
5. Inspect face/voice quality, pronunciation, captions, product image, branding, CTA and AI disclosure. Confirm output is a vertical MP4 and audio stays synchronized. Test an affiliate video separately.
6. Preview and download the MP4. Close/reopen the page; history and fresh download URLs should still work after 15 minutes.
7. Verify another user/workspace cannot read the generation, download it or associate another workspace's campaign.
8. Replay a callback and a queue delivery. Confirm provider dashboards show only one job at each stage. Disable storage temporarily and verify retry resumes storage without paying to regenerate.
9. Record measured quality, latency, actual total cost and approval outcome. Until this passes, treat the integration as configured code awaiting live validation.

## Reliability and security model

- `POST /api/ai-video/generate` requires workspace membership, a catalog product, a curated creator, exact script approval, claims review, rights confirmation and a client UUID. It returns a persisted job ID with HTTP 202. Reusing the UUID with different content returns 409.
- One active or unresolved generation per user is enforced by a partial unique database index. Up to 10 generation requests/day, 5 script drafts/minute and 50 drafts/day per user. Counters are atomic across serverless instances; failed requests still use a slot.
- Presenter and render POSTs are never blindly retried after ambiguous timeouts, 5xx responses or worker crashes. Those jobs become `needs_review`, which blocks another active generation until an operator reconciles it. Read/status/download/storage failures retry with bounded backoff. Jobs time out after 24 hours.
- Callbacks use a per-job, per-provider, expiring HMAC-signed URL. **This is application-generated callback authentication, not a claim that either provider signs raw request bodies.** Provider docs do not establish a common native signature protocol. The payload is ignored; authenticated provider GET requests confirm the known stored job ID, final status and URLs. A forged callback body cannot publish media. Keep signed callback query strings out of access logs.
- Duplicate/early/out-of-order callbacks are harmless triggers. Durable leases serialize workers. Database recovery covers callbacks that arrive before their provider job ID is persisted.
- A final URL is saved only after Creatomate reports successful 9:16 MP4 output and the object has been copied to S3/R2. Source media URLs come from authenticated provider status, not webhook bodies. Server downloads are HTTPS-only, reject redirects, enforce byte limits, and allow only `creatomate.com` media hosts. If your provider account uses another CDN, verify it before extending the allowlist.
- Draft prompt rules and a small server-side phrase check discourage invented testimonials and unsupported guarantees. This is not a comprehensive claims classifier: human claim/rights review remains required. Every render includes an AI/ad disclosure.
- `estimated_cost_usd` is a configured estimate based on script word count, not an invoice or credit debit. `duration_seconds`, timestamps and provider job IDs support later cost/latency reconciliation. The feature does not debit the old fixed “25 credits” ledger; settle production pricing after measuring real provider costs. Script responses include OpenAI token usage for inspection.

## Operator recovery

Inspect `video_generations.error`, `status`, `provider_job_id`, `render_job_id` and provider dashboards. Do not automatically requeue `submitting_*` or `needs_review` jobs.

For a `needs_review` job, after an operator verifies the corresponding provider request:

- If HeyGen accepted it, record the verified provider job ID and set status to `presenter`.
- If Creatomate accepted it, record the verified render ID and set status to `rendering`.
- If the provider confirms it never accepted/billed the request, mark the record `failed`; the user may explicitly create a new generation with a new request ID.
- Clear `lease_token`/`lease_until`, reset `attempts` to zero, set `next_attempt_at=now()`, and let recovery dispatch the row. Match updates on both generation ID and expected `needs_review` status to avoid overwriting concurrent work.
- Never guess a provider ID or attach another user's media. A confirmed provider failure is terminal; creating a replacement can incur a new charge.

## API map

All user endpoints require Auth.js session and `x-workspace-id`; all videos are additionally owner-scoped.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/ai-video/catalog` | Existing workspace products and campaigns |
| `GET /api/ai-video/avatars` | Curated public creator fields and missing configuration names |
| `POST /api/ai-video/scripts` | OpenAI draft from the server-loaded product |
| `POST /api/ai-video/generate` | Approve and enqueue a generation |
| `GET /api/ai-video/status/:id` | Status and fresh authorized preview URLs |
| `GET /api/ai-video/history?before=ISO_DATE` | Paginated owner history |
| `GET /api/ai-video/media/:id` | Fresh signed download URL |
| `PATCH /api/ai-video/campaign/:id` | Associate a completed video with an existing campaign |
| `POST /api/ai-video/webhook` | Signed callback trigger, no browser session |
| `POST /api/workers/ai-video` | QStash-signed worker |
| `GET /api/cron/ai-video` | Secret-protected recovery and rate-counter cleanup |

The old `/api/ugc-video` and `/api/workers/ugc-video` endpoints return 410 to prevent the obsolete, unapproved-script GPU pipeline from continuing.

## Provider references checked during implementation

- [HeyGen official Avatar IV/image generation reference](https://github.com/heygen-com/skills-legacy/blob/master/skills/avatar-video/references/video-generation.md)
- [HeyGen official v3 status reference](https://github.com/heygen-com/skills-legacy/blob/master/skills/avatar-video/references/video-status.md)
- [Creatomate render creation](https://creatomate.com/docs/api/reference/create-a-render)
- [Creatomate automatic subtitles](https://creatomate.com/docs/api/quick-start/add-auto-generated-subtitles)
- [Creatomate webhook behavior](https://creatomate.com/docs/api/reference/set-up-a-webhook)
- [OpenAI Chat API](https://developers.openai.com/api/reference/resources/chat)

HeyGen's referenced official skill repository is archived; confirm account-specific availability with the live API during the acceptance test. No live provider quality, latency or cost results are claimed here.

## Private pilot without Google sign-in

The public `/try` page explains the workflow without invoking paid APIs. For a private single-user test, set `UGC_PILOT_MODE=true`, create a dedicated Neon database, enable `vector`, initialize the schema with `npm run db:push`, then run `npm run db:ugc-migrate`. Do not use schema push on an existing customer database; use reviewed migrations there.

Run `node --import tsx scripts/init-ugc-pilot.ts`. It creates one dedicated pilot user and workspace, and prints the two non-secret IDs to set as `UGC_PILOT_USER_ID` and `UGC_PILOT_WORKSPACE_ID`. Set a random `UGC_PILOT_PASSWORD` of at least 24 characters directly in Vercel. Redeploy and enter username `pilot` plus that password in the browser's access prompt. Google OAuth and AUTH_SECRET are not required for these pilot routes. Existing authentication remains required for all other app features. Do not disable Vercel's deployment protection without separately configuring provider/queue access.

The pilot uses the same ownership checks, script approval, durable jobs, limits, and private media storage. It does not expose paid generation anonymously. Cross-origin browser writes are rejected. `NEXT_PUBLIC_APP_URL` must exactly match the HTTPS origin used for the pilot.

For a complete video the required services remain: Neon, Gemini, HeyGen, Creatomate, QStash, private S3/R2 storage, and an approved creator image/voice. Google login, Stripe, affiliate campaigns, analytics, and team onboarding can wait. For the first quality experiment alone, a HeyGen presenter clip can be assessed separately; that is not the composed/captioned final MP4.

## Standalone self-serve presenter demo

`/demo` is separate from the production Studio. It requires only the configured Gemini and HeyGen keys, a private Vercel Blob store, and a random `DEMO_ACCESS_TOKEN` (32+ characters). A private `/demo#access=TOKEN` link exchanges the fragment token for an HttpOnly, Secure, SameSite=Strict cookie and removes the fragment from the address bar. Rotating the token revokes all demo sessions. Never commit the token or put it in NEXT_PUBLIC variables.

This demo supports manual product facts, Gemini drafts, exact script/rights approval, curated HeyGen public portrait looks, 720p 9:16 presenter generation, status checks, private job history, and provider-hosted MP4 links. It does NOT claim to deliver Creatomate captions, product overlays, campaign links, or permanent video storage. Download promptly. No Neon, OAuth, QStash, or Creatomate credentials are required for this limited demo. The existing full Studio remains unchanged.

Blob stores JSON job records and atomic no-overwrite reservations. The demo allows 20 script requests and 3 video submissions per UTC day. Duplicate request IDs cannot trigger another paid submission; ambiguous submission errors remain needs_review. Paid POST requests are never automatically retried. Do not clear reservations without reconciling HeyGen's dashboard. The selected creators must be allowed by the account's commercial-use terms. API credits and model permissions are still required in HeyGen. The app does not buy credits or upgrade plans automatically.

## Main Studio and private image library

The main application opens at `/studio`; `/demo` remains a compatibility route for existing access links. The main Studio uses the same private access cookie and existing Gemini, HeyGen, and Blob configuration. The existing limits still apply. It is a single-owner workspace, not an anonymously accessible multi-tenant SaaS.

Product and face photos upload through `/api/studio/assets`. Supported content is JPEG/PNG/WebP, up to 3 MB, at least 128 pixels per dimension, with a 16-million-pixel decode limit. Images are decoded, oriented, resized and re-encoded to JPEG without source metadata. Files and records are private. Upload permission is required; face assets require consent for AI animation and provider processing. Delete images from Media library. Deleting a local asset does not delete an already-submitted provider job.

Product photos optionally inform Gemini drafts; they do not get composited into the presenter MP4. A selected face photo creates a NEW talking video via HeyGen's image path, using the library voice. It does not clone the subject's voice. Existing-video face replacement is not available in this integration; the UI explicitly states this instead of offering an upload that cannot be processed. Creatomate captions/product overlays still require the separate composition service.

## Latin American Spanish

Main Studio defaults to `es-419` with selectable Paola/Emiliano public Spanish voices and their original voice samples. The provider's live `/v3/videos/voice-capabilities` lists `mockingbird` for `es-419`; requests explicitly set that engine and locale instead of relying on automatic voice routing. Script drafting asks Gemini for conversational Latin American Spanish and uses a Spanish AI disclosure. English is still selectable. Language/voice changes invalidate approval. Original audio previews do not prove the exact rendered accent. Output now requests 1080p. No paid Spanish video has been rendered or quality-rated yet.
