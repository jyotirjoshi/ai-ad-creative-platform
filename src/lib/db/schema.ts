import {
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
  integer,
  boolean,
  decimal,
  pgEnum,
  serial,
  customType,
  uniqueIndex,
  check,
  index,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// pgvector column — drizzle-orm/pg-core doesn't export `vector` directly
// so we define it as a custom type
const vector = (name: string, config: { dimensions: number }) =>
  customType<{ data: number[]; driverData: string }>({
    dataType() {
      return `vector(${config.dimensions})`;
    },
    fromDriver(val: string): number[] {
      return val
        .replace(/^\[|\]$/g, "")
        .split(",")
        .map(Number);
    },
    toDriver(val: number[]): string {
      return `[${val.join(",")}]`;
    },
  })(name);

// ─── Extensions ──────────────────────────────────────────
// pgvector extension must be enabled before migration
// CREATE EXTENSION IF NOT EXISTS vector;

// ─── Enums ───────────────────────────────────────────────
export const planEnum = pgEnum("plan", ["free", "starter", "pro", "scale"]);
export const creditTxnTypeEnum = pgEnum("credit_txn_type", ["debit", "credit"]);
export const adFormatEnum = pgEnum("ad_format", [
  "meme",
  "tweet",
  "notes_app",
  "billboard",
  "chalkboard",
  "podcast",
  "ugc_video",
  "static_image",
  "custom",
]);
export const adStatusEnum = pgEnum("ad_status", [
  "draft",
  "generating",
  "ready",
  "approved",
  "rejected",
  "scheduled",
  "published",
  "failed",
]);
export const campaignStatusEnum = pgEnum("campaign_status", [
  "draft",
  "approved",
  "generating",
  "partial",
  "complete",
  "failed",
]);
export const assetTypeEnum = pgEnum("asset_type", [
  "static_ad",
  "ugc_video",
  "creator_sheet",
  "remix",
]);
export const learningSourceEnum = pgEnum("learning_source", [
  "rejection",
  "result",
  "manual",
]);

// ─── Users & Auth ────────────────────────────────────────
export const users = pgTable("users", {
  id: uuid().defaultRandom().primaryKey(),
  email: text().notNull().unique(),
  name: text(),
  image: text(),
  emailVerified: timestamp({ mode: "date" }),
  plan: planEnum().default("free").notNull(),
  monthlyCredits: integer().default(100).notNull(),
  creditsUsed: integer().default(0).notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const accounts = pgTable("accounts", {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  type: text("type").$type<import("next-auth/adapters").AdapterAccount["type"]>().notNull(),
  provider: text().notNull(),
  providerAccountId: text().notNull(),
  refresh_token: text("refreshToken"),
  access_token: text("accessToken"),
  expires_at: integer("expires_at"),
  token_type: text("tokenType"),
  scope: text(),
  id_token: text("idToken"),
  session_state: text("sessionState"),
});

export const sessions = pgTable("sessions", {
  sessionToken: text("id").primaryKey(),
  userId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  expires: timestamp({ mode: "date" }).notNull(),
});

export const verificationTokens = pgTable("verification_tokens", {
  identifier: text().notNull(),
  token: text().notNull(),
  expires: timestamp({ mode: "date" }).notNull(),
});

// ─── Workspaces ──────────────────────────────────────────
export const workspaces = pgTable("workspaces", {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull(),
  ownerId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  stripeCustomerId: text(),
  stripeSubscriptionId: text(),
  seatLimit: integer().default(3).notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const workspaceMembers = pgTable("workspace_members", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  userId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  role: text().default("member").notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Credit Ledger ───────────────────────────────────────
export const creditTransactions = pgTable("credit_transactions", {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }),
  type: creditTxnTypeEnum().notNull(),
  amount: integer().notNull(),
  reason: text().notNull(),
  referenceId: uuid(),
  balanceAfter: integer().notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Brand Profiles (Feature 1) ──────────────────────────
export const brandProfiles = pgTable("brand_profiles", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  name: text().notNull(),
  url: text().notNull(),
  logoUrl: text(),
  products: jsonb().$type<ProductEntry[]>().default([]),
  valueProps: jsonb().$type<string[]>().default([]),
  toneWords: jsonb().$type<string[]>().default([]),
  palette: jsonb().$type<PaletteColor[]>().default([]),
  audience: jsonb().$type<AudienceProfile[]>().default([]),
  productImages: jsonb().$type<string[]>().default([]),
  rawExtraction: jsonb(),
  status: text().default("pending").notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Ad Radar / Competitor Library (Feature 2) ───────────
export const adRadarItems = pgTable("ad_radar_items", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  brandName: text().notNull(),
  metaAdLibraryId: text(),
  platform: text().default("meta").notNull(),
  adFormat: text(),
  hook: text(),
  bodyText: text(),
  imageUrl: text(),
  thumbnailUrl: text(),
  videoUrl: text(),
  startDate: timestamp({ mode: "date" }),
  endDate: timestamp({ mode: "date" }),
  isActive: boolean().default(true),
  daysRunning: integer(),
  isLikelyWinner: boolean().default(false),
  embedding: vector("embedding", { dimensions: 1536 }),
  metadata: jsonb(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const adRadarItemsRelations = relations(adRadarItems, ({ many }) => ({
  tags: many(adRadarTags),
}));

export const adRadarTags = pgTable("ad_radar_tags", {
  id: serial().primaryKey(),
  adRadarId: uuid().references(() => adRadarItems.id, { onDelete: "cascade" }).notNull(),
  tag: text().notNull(),
});

// ─── Audience Research (Feature 3) ───────────────────────
export const audienceResearch = pgTable("audience_research", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  brandProfileId: uuid().references(() => brandProfiles.id, { onDelete: "cascade" }),
  status: text().default("pending").notNull(),
  sources: jsonb().$type<ResearchSource[]>().default([]),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const personas = pgTable("personas", {
  id: uuid().defaultRandom().primaryKey(),
  researchId: uuid().references(() => audienceResearch.id, { onDelete: "cascade" }).notNull(),
  name: text().notNull(),
  description: text(),
  pains: jsonb().$type<string[]>().default([]),
  desires: jsonb().$type<string[]>().default([]),
  language: jsonb().$type<string[]>().default([]),
  demographics: jsonb(),
  embedding: vector("embedding", { dimensions: 1536 }),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const audienceGaps = pgTable("audience_gaps", {
  id: uuid().defaultRandom().primaryKey(),
  researchId: uuid().references(() => audienceResearch.id, { onDelete: "cascade" }).notNull(),
  angle: text().notNull(),
  description: text(),
  competitorsUsing: jsonb().$type<string[]>().default([]),
  opportunity: text(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Campaigns (Feature 4) ──────────────────────────────
export const campaigns = pgTable("campaigns", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  brandProfileId: uuid().references(() => brandProfiles.id, { onDelete: "set null" }),
  researchId: uuid().references(() => audienceResearch.id, { onDelete: "set null" }),
  name: text().notNull(),
  status: campaignStatusEnum().default("draft").notNull(),
  plan: jsonb().$type<CampaignPlan>(),
  metaCampaignId: text(),
  totalCreditCost: integer().default(0),
  metadata: jsonb(),
  approvedAt: timestamp({ mode: "date" }),
  approvedById: uuid().references(() => users.id),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

export const campaignConcepts = pgTable("campaign_concepts", {
  id: uuid().defaultRandom().primaryKey(),
  campaignId: uuid().references(() => campaigns.id, { onDelete: "cascade" }).notNull(),
  personaId: uuid().references(() => personas.id, { onDelete: "set null" }),
  angle: text().notNull(),
  hook: text(),
  formatKey: text().notNull(),
  headline: text(),
  bodyCopy: text(),
  status: text().default("pending").notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Format Library (Feature 5) ─────────────────────────
export const formatTemplates = pgTable("format_templates", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }),
  key: text().notNull(),
  name: text().notNull(),
  description: text(),
  promptRecipe: text().notNull(),
  layout: jsonb().$type<FormatLayout>(),
  fields: jsonb().$type<FormatField[]>().notNull(),
  isBuiltin: boolean().default(false).notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Generated Assets (Features 6, 7, 9) ─────────────────
export const generatedAssets = pgTable("generated_assets", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  campaignId: uuid().references(() => campaigns.id, { onDelete: "set null" }),
  conceptId: uuid().references(() => campaignConcepts.id, { onDelete: "set null" }),
  creatorId: uuid().references(() => aiCreators.id, { onDelete: "set null" }),
  type: assetTypeEnum().notNull(),
  status: adStatusEnum().default("draft").notNull(),
  formatKey: text(),
  headline: text(),
  bodyCopy: text(),
  imageUrl: text(),
  videoUrl: text(),
  thumbnailUrl: text(),
  script: text(),
  rejectionReason: text(),
  metaAdId: text(),
  metaAdsetId: text(),
  metaCampaignId: text(),
  metadata: jsonb(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── AI Creators (Feature 8) ─────────────────────────────
export const aiCreators = pgTable("ai_creators", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  name: text().notNull(),
  description: text(),
  referenceSheetUrl: text().notNull(),
  voiceId: text(),
  voiceName: text(),
  styleProfile: jsonb(),
  isBuiltin: boolean().default(false).notNull(),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Approval Queue (Feature 10) ────────────────────────
export const approvalQueueItems = pgTable("approval_queue_items", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  assetId: uuid().references(() => generatedAssets.id, { onDelete: "cascade" }).notNull(),
  decision: text(), // "approved", "rejected", "more_like_this", null
  decisionById: uuid().references(() => users.id),
  decisionAt: timestamp({ mode: "date" }),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Content Calendar (Feature 11) ──────────────────────
export const calendarEvents = pgTable("calendar_events", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  assetId: uuid().references(() => generatedAssets.id, { onDelete: "set null" }),
  scheduledAt: timestamp({ mode: "date" }).notNull(),
  platform: text().notNull(), // "tiktok", "instagram", "youtube_shorts"
  postizPostId: text(),
  status: text().default("scheduled").notNull(),
  publishedAt: timestamp({ mode: "date" }),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Meta Launch (Feature 12) ──────────────────────────
export const metaLaunches = pgTable("meta_launches", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  campaignId: uuid().references(() => campaigns.id, { onDelete: "cascade" }).notNull(),
  metaCampaignId: text(),
  metaAdSetIds: jsonb().$type<string[]>(),
  metaAdIds: jsonb().$type<Record<string, string>>(),
  budgetDaily: decimal({ precision: 10, scale: 2 }),
  status: text().default("pending").notNull(),
  launchedAt: timestamp({ mode: "date" }),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Results & Winner Detection (Feature 13) ────────────
export const adResults = pgTable("ad_results", {
  id: uuid().defaultRandom().primaryKey(),
  assetId: uuid().references(() => generatedAssets.id, { onDelete: "cascade" }).notNull(),
  metaAdId: text().notNull(),
  metaCampaignId: text(),
  spend: decimal({ precision: 10, scale: 2 }),
  impressions: integer(),
  reach: integer(),
  clicks: integer(),
  thumbstopRate: decimal({ precision: 5, scale: 4 }),
  holdRate: decimal({ precision: 5, scale: 4 }),
  cpa: decimal({ precision: 10, scale: 2 }),
  roas: decimal({ precision: 10, scale: 4 }),
  isWinner: boolean().default(false),
  isLoser: boolean().default(false),
  accountAvgRoas: decimal({ precision: 10, scale: 4 }),
  pulledAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Learning Loop (Feature 14) ─────────────────────────
export const learnings = pgTable("learnings", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  source: learningSourceEnum().notNull(),
  text: text().notNull(),
  category: text(),
  embedding: vector("embedding", { dimensions: 1536 }),
  relatedAssetId: uuid().references(() => generatedAssets.id, { onDelete: "set null" }),
  weight: integer().default(1),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Chat Sessions (Feature 16) ─────────────────────────
export const chatSessions = pgTable("chat_sessions", {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid().references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  userId: uuid().references(() => users.id, { onDelete: "cascade" }).notNull(),
  title: text(),
  messages: jsonb().$type<ChatMessage[]>().default([]),
  createdAt: timestamp({ mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp({ mode: "date" }).defaultNow().notNull(),
});

// ─── Relations ──────────────────────────────────────────
export const workspacesRelations = relations(workspaces, ({ many }) => ({
  members: many(workspaceMembers),
  brandProfiles: many(brandProfiles),
}));

export const brandProfilesRelations = relations(brandProfiles, ({ many, one }) => ({
  workspace: one(workspaces, {
    fields: [brandProfiles.workspaceId],
    references: [workspaces.id],
  }),
  campaigns: many(campaigns),
}));

export const campaignsRelations = relations(campaigns, ({ many, one }) => ({
  workspace: one(workspaces, {
    fields: [campaigns.workspaceId],
    references: [workspaces.id],
  }),
  concepts: many(campaignConcepts),
  assets: many(generatedAssets),
}));

export const generatedAssetsRelations = relations(generatedAssets, ({ one, many }) => ({
  campaign: one(campaigns, {
    fields: [generatedAssets.campaignId],
    references: [campaigns.id],
  }),
  concept: one(campaignConcepts, {
    fields: [generatedAssets.conceptId],
    references: [campaignConcepts.id],
  }),
  creator: one(aiCreators, {
    fields: [generatedAssets.creatorId],
    references: [aiCreators.id],
  }),
  results: many(adResults),
}));

// ─── Type Definitions ───────────────────────────────────
export interface ProductEntry {
  name: string;
  description: string;
  price?: string;
  imageUrl?: string;
  features?: string[];
}

export interface PaletteColor {
  hex: string;
  name: string;
  usage: string;
}

export interface AudienceProfile {
  name: string;
  demographics: string;
  interests: string[];
}

export interface ResearchSource {
  source: string;
  url: string;
  snippet: string;
  retrievedAt: string;
}

export interface CampaignPlan {
  audiences: string[];
  angles: string[];
  hooks: string[];
  formats: string[];
  concepts: Array<{
    persona: string;
    angle: string;
    hook: string;
    format: string;
    rationale: string;
  }>;
}

export interface FormatLayout {
  width: number;
  height: number;
  background: string;
  textPositions: Array<{
    field: string;
    x: number;
    y: number;
    width: number;
    fontSize: number;
    color: string;
    align: string;
  }>;
  imagePositions: Array<{
    field: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
}

export interface FormatField {
  key: string;
  label: string;
  type: "text" | "textarea" | "image";
  required: boolean;
  placeholder?: string;
}

export interface ChatMessage {
  role: "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolArgs?: unknown;
  toolResult?: unknown;
  createdAt: string;
}

// AI UGC Studio: product snapshots refer to the existing brand catalog; no duplicate product store.
export const videoGenerations = pgTable("video_generations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  workspaceId: uuid("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }).notNull(),
  productId: text("product_id").notNull(),
  product: jsonb("product").$type<import("../ai-video/contracts").ProductSnapshot>().notNull(),
  provider: text("provider").default("heygen-avatar-iv+creatomate").notNull(),
  avatarId: text("avatar_id").notNull(),
  avatar: jsonb("avatar").$type<import("../ai-video/contracts").Avatar>().notNull(),
  script: text("script").notNull(),
  videoType: text("video_type").$type<import("../ai-video/contracts").VideoType>().notNull(),
  status: text("status").$type<import("../ai-video/contracts").VideoStatus>().default("queued").notNull(),
  providerJobId: text("provider_job_id"),
  renderJobId: text("render_job_id"),
  presenterUrl: text("presenter_url"),
  videoUrl: text("video_url"),
  thumbnailUrl: text("thumbnail_url"),
  storageKey: text("storage_key"),
  thumbnailKey: text("thumbnail_key"),
  campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
  affiliateUrl: text("affiliate_url"),
  requestId: uuid("request_id").notNull().unique(),
  requestHash: text("request_hash").notNull(),
  approvedAt: timestamp("approved_at", { mode: "date" }).notNull(),
  rightsConfirmedAt: timestamp("rights_confirmed_at", { mode: "date" }).notNull(),
  estimatedCostUsd: decimal("estimated_cost_usd", { precision: 10, scale: 4 }),
  durationSeconds: decimal("duration_seconds", { precision: 10, scale: 2 }),
  error: text("error"),
  attempts: integer("attempts").default(0).notNull(),
  leaseToken: uuid("lease_token"),
  leaseUntil: timestamp("lease_until", { mode: "date" }),
  nextAttemptAt: timestamp("next_attempt_at", { mode: "date" }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { mode: "date" }),
}, table => [
  uniqueIndex("video_one_active_per_user").on(table.userId).where(sql`${table.status} in ('queued', 'submitting_presenter', 'presenter', 'submitting_render', 'rendering', 'storing', 'needs_review')`),
  index("video_history_idx").on(table.userId, table.workspaceId, table.createdAt),
  index("video_recovery_idx").on(table.status, table.nextAttemptAt),
  check("video_format_check", sql`${table.videoType} in ('product_recommendation', 'product_showcase', 'ugc_advertisement')`),
  check("video_status_check", sql`${table.status} in ('queued', 'submitting_presenter', 'presenter', 'submitting_render', 'rendering', 'storing', 'completed', 'failed', 'needs_review')`),
  check("video_completed_check", sql`${table.status} <> 'completed' or (${table.storageKey} is not null and ${table.videoUrl} is not null and ${table.completedAt} is not null)`),
]);

export const aiVideoUsage = pgTable("ai_video_usage", {
  key: text("key").primaryKey(),
  count: integer("count").default(1).notNull(),
  expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
});
