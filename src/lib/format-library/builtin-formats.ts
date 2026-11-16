/**
 * Format Library (Feature 5) — Built-in format templates.
 * Each format has a prompt recipe, layout, and fields the LLM fills in.
 * Users can add their own via the database.
 */

import { db } from "@/lib/db";
import { formatTemplates } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import type { FormatLayout, FormatField } from "@/lib/db/schema";

interface BuiltinFormat {
  key: string;
  name: string;
  description: string;
  promptRecipe: string;
  layout: FormatLayout;
  fields: FormatField[];
}

export const BUILTIN_FORMATS: BuiltinFormat[] = [
  {
    key: "meme",
    name: "Meme",
    description: "Top/bottom text meme format with product image",
    promptRecipe:
      "Create a meme-style ad. Top text: {top_text}. Bottom text: {bottom_text}. Use the product image as the base. The humor should align with {tone}. The meme should appeal to {persona}.",
    layout: {
      width: 1080,
      height: 1080,
      background: "#ffffff",
      textPositions: [
        { field: "top_text", x: 540, y: 80, width: 1000, fontSize: 56, color: "#000000", align: "center" },
        { field: "bottom_text", x: 540, y: 1000, width: 1000, fontSize: 56, color: "#000000", align: "center" },
      ],
      imagePositions: [
        { field: "product_image", x: 90, y: 140, width: 900, height: 800 },
      ],
    },
    fields: [
      { key: "top_text", label: "Top Text", type: "text", required: true, placeholder: "When you see the price..." },
      { key: "bottom_text", label: "Bottom Text", type: "text", required: true, placeholder: "...and it's actually affordable" },
    ],
  },
  {
    key: "tweet",
    name: "Tweet",
    description: "Fake tweet screenshot format",
    promptRecipe:
      "Write a tweet-style ad from the brand. The tweet should read like organic content, not an ad. Hook: {hook}. Body: {body}. Hashtag: {hashtag}. Tone: {tone}. The tweet should appeal to {persona}.",
    layout: {
      width: 1200,
      height: 675,
      background: "#ffffff",
      textPositions: [
        { field: "hook", x: 80, y: 120, width: 1040, fontSize: 32, color: "#0f1419", align: "left" },
        { field: "body", x: 80, y: 200, width: 1040, fontSize: 28, color: "#0f1419", align: "left" },
        { field: "hashtag", x: 80, y: 500, width: 1040, fontSize: 28, color: "#1d9bf0", align: "left" },
      ],
      imagePositions: [],
    },
    fields: [
      { key: "hook", label: "Opening Hook", type: "text", required: true, placeholder: "Nobody talks about this but..." },
      { key: "body", label: "Tweet Body", type: "textarea", required: true, placeholder: "The body of the tweet" },
      { key: "hashtag", label: "Hashtag", type: "text", required: false, placeholder: "#brandname" },
    ],
  },
  {
    key: "notes_app",
    name: "Notes App",
    description: "iPhone Notes app screenshot with headline",
    promptRecipe:
      "Create a Notes app style ad. Title: {title}. Checklist items: {checklist}. The note should feel personal and authentic. Tone: {tone}. Appeal to {persona}. Product mention: {product}.",
    layout: {
      width: 1080,
      height: 1350,
      background: "#fffecd",
      textPositions: [
        { field: "title", x: 540, y: 100, width: 900, fontSize: 48, color: "#000000", align: "center" },
        { field: "checklist", x: 120, y: 200, width: 840, fontSize: 36, color: "#333333", align: "left" },
      ],
      imagePositions: [],
    },
    fields: [
      { key: "title", label: "Note Title", type: "text", required: true, placeholder: "Why I switched to..." },
      { key: "checklist", label: "Checklist Items (one per line)", type: "textarea", required: true, placeholder: "✓ It actually works\n✓ Affordable\n✓ No side effects" },
    ],
  },
  {
    key: "billboard",
    name: "Billboard",
    description: "Minimal text billboard with product cut-out",
    promptRecipe:
      "Create a billboard ad. Headline: {headline}. The headline must be under 7 words and punchy. Subtext: {subtext}. Use brand color {brand_color} as background. Product: {product}. Tone: {tone}. Target: {persona}.",
    layout: {
      width: 1080,
      height: 1080,
      background: "{brand_color}",
      textPositions: [
        { field: "headline", x: 540, y: 400, width: 900, fontSize: 72, color: "#ffffff", align: "center" },
        { field: "subtext", x: 540, y: 520, width: 800, fontSize: 36, color: "#ffffff", align: "center" },
      ],
      imagePositions: [
        { field: "product_image", x: 340, y: 620, width: 400, height: 400 },
      ],
    },
    fields: [
      { key: "headline", label: "Headline (max 7 words)", type: "text", required: true, placeholder: "The last [product] you'll ever need" },
      { key: "subtext", label: "Subtext", type: "text", required: false, placeholder: "Free shipping on first order" },
    ],
  },
  {
    key: "chalkboard",
    name: "Chalkboard",
    description: "Handwritten chalkboard style ad",
    promptRecipe:
      "Create a chalkboard-style ad. Header: {header}. Message: {message}. Call to action: {cta}. The text should look hand-written. Tone: {tone}. Product: {product}. Target: {persona}.",
    layout: {
      width: 1080,
      height: 1350,
      background: "#2d2d2d",
      textPositions: [
        { field: "header", x: 540, y: 150, width: 900, fontSize: 56, color: "#ffffff", align: "center" },
        { field: "message", x: 540, y: 500, width: 900, fontSize: 40, color: "#ffffff", align: "center" },
        { field: "cta", x: 540, y: 1100, width: 700, fontSize: 36, color: "#ffd700", align: "center" },
      ],
      imagePositions: [],
    },
    fields: [
      { key: "header", label: "Header", type: "text", required: true, placeholder: "SPECIAL OFFER" },
      { key: "message", label: "Main Message", type: "textarea", required: true, placeholder: "Buy one get one free this week only" },
      { key: "cta", label: "Call to Action", type: "text", required: true, placeholder: "Link in bio" },
    ],
  },
  {
    key: "podcast",
    name: "Podcast Clip",
    description: "Podcast clip cover image with quote",
    promptRecipe:
      "Create a podcast clip style ad. Quote: {quote}. Attribution: {attribution}. The quote should be a bold claim about {product}. Tone: {tone}. Target: {persona}. Make it feel like an organic podcast moment.",
    layout: {
      width: 1080,
      height: 1920,
      background: "#1a1a1a",
      textPositions: [
        { field: "quote", x: 540, y: 600, width: 900, fontSize: 56, color: "#ffffff", align: "center" },
        { field: "attribution", x: 540, y: 1300, width: 700, fontSize: 36, color: "#888888", align: "center" },
      ],
      imagePositions: [],
    },
    fields: [
      { key: "quote", label: "Quote", type: "textarea", required: true, placeholder: "This is the one product I tell everyone about" },
      { key: "attribution", label: "Attribution", type: "text", required: true, placeholder: "— Host Name, Podcast" },
    ],
  },
  {
    key: "ugc_video",
    name: "UGC Video Script",
    description: "Short-form UGC video script (TikTok/Reels style)",
    promptRecipe:
      "Write a {duration}-second UGC video script. Hook (first 3 seconds): {hook}. Body: {body}. CTA: {cta}. The script should feel like organic user-generated content. Persona: {persona}. Tone: {tone}. Product: {product}. Format: talking head with captions.",
    layout: {
      width: 1080,
      height: 1920,
      background: "#000000",
      textPositions: [
        { field: "hook", x: 540, y: 300, width: 900, fontSize: 48, color: "#ffffff", align: "center" },
        { field: "body", x: 540, y: 800, width: 900, fontSize: 36, color: "#ffffff", align: "center" },
        { field: "cta", x: 540, y: 1600, width: 700, fontSize: 42, color: "#ffd700", align: "center" },
      ],
      imagePositions: [],
    },
    fields: [
      { key: "duration", label: "Duration (seconds)", type: "text", required: true, placeholder: "15" },
      { key: "hook", label: "Hook (first 3 seconds)", type: "text", required: true, placeholder: "Stop scrolling if you..." },
      { key: "body", label: "Body Script", type: "textarea", required: true, placeholder: "The main content of the video" },
      { key: "cta", label: "Call to Action", type: "text", required: true, placeholder: "Link in bio to try it" },
    ],
  },
];

/**
 * Seed built-in format templates into the database.
 */
export async function seedBuiltinFormats(): Promise<void> {
  for (const fmt of BUILTIN_FORMATS) {
    await db
      .insert(formatTemplates)
      .values({
        key: fmt.key,
        name: fmt.name,
        description: fmt.description,
        promptRecipe: fmt.promptRecipe,
        layout: fmt.layout,
        fields: fmt.fields,
        isBuiltin: true,
      })
      .onConflictDoNothing();
  }
}

/**
 * Get a format template by key.
 */
export async function getFormatTemplate(key: string, workspaceId?: string) {
  const result = await db
    .select()
    .from(formatTemplates)
    .where(eq(formatTemplates.key, key))
    .limit(1);
  return result[0];
}
