/**
 * AI UGC Video Generator (Feature 9) — Full pipeline:
 * script → voice → video → lip-sync → captions → assembly
 *
 * All steps call external HTTP APIs — no local file I/O, Vercel-compatible.
 * Uses: Kokoro (voice), Wan 2.x (video), LatentSync (lip-sync),
 *       faster-whisper (captions), FFmpeg API (assembly)
 */

import { db } from "@/lib/db";
import { generatedAssets, aiCreators, campaignConcepts } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { callClaudeJSON } from "@/lib/ai/claude";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import { tracedCall } from "@/lib/tracing/langfuse";
import { saveImage } from "@/lib/image/storage";

// ─── Step 1: Script ────────────────────────────────────

const SCRIPT_PROMPT = `Write a short UGC-style video script for a TikTok/Reels ad.

Brand: {brand}
Product: {product}
Hook: {hook}
Persona: {persona}
Tone: {tone}
Duration: {duration} seconds

Return JSON:
{{
  "hook": "The opening line (first 3 seconds, must grab attention)",
  "body": "The main script (conversational, authentic, not salesy)",
  "cta": "The call to action (last 3 seconds)",
  "fullScript": "The complete script as one string, ready for text-to-speech"
}}

Rules:
- Sound like a real person, not an ad
- The hook must stop the scroll
- Keep within the duration
- Natural pauses and conversational tone`;

export interface VideoScript {
  hook: string;
  body: string;
  cta: string;
  fullScript: string;
}

export interface CaptionSegment {
  word: string;
  start: number;
  end: number;
}

export async function generateScript(
  brandName: string,
  product: string,
  hook: string,
  persona: string,
  toneWords: string[],
  duration: number,
): Promise<VideoScript> {
  return tracedCall("ugc-script-generation", async () => {
    return callClaudeJSON<VideoScript>(
      SCRIPT_PROMPT
        .replace("{brand}", brandName)
        .replace("{product}", product)
        .replace("{hook}", hook)
        .replace("{persona}", persona)
        .replace("{tone}", JSON.stringify(toneWords))
        .replace("{duration}", String(duration)),
      {
        traceName: "ugc-script",
        model: "sonnet",
        temperature: 0.8,
        metadata: { duration },
      },
    );
  });
}

// ─── Step 2: Voice (Kokoro) ───────────────────────────

export async function generateVoice(
  script: string,
  voiceId: string,
): Promise<Buffer> {
  return tracedCall("ugc-voice-generation", async () => {
    const kokoroUrl = process.env.KOKORO_API_URL || "http://localhost:5000";
    const response = await fetch(`${kokoroUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: script, voice: voiceId, speed: 1.0 }),
    });
    if (!response.ok) throw new Error(`Kokoro TTS error: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  });
}

// ─── Step 3: Video (Wan 2.x) — sends audio as multipart ─

export async function generateVideoClip(
  creatorImageUrl: string,
  audioBuffer: Buffer,
): Promise<string> {
  return tracedCall("ugc-video-generation", async () => {
    const wanUrl = process.env.WAN_VIDEO_API_URL || "http://localhost:8001";
    const form = new FormData();
    form.append("image_url", creatorImageUrl);
    form.append("audio", new Blob([new Uint8Array(audioBuffer)], { type: "audio/wav" }), "audio.wav");
    form.append("duration", "auto");

    const response = await fetch(`${wanUrl}/generate`, { method: "POST", body: form });
    if (!response.ok) throw new Error(`Wan video error: ${response.status}`);
    const data = await response.json() as { video_url: string };
    return data.video_url;
  });
}

// ─── Step 4: Lip-Sync (LatentSync) ──────────────────────

export async function applyLipSync(
  videoUrl: string,
  audioBuffer: Buffer,
): Promise<string> {
  return tracedCall("ugc-lip-sync", async () => {
    const latentSyncUrl = process.env.LATENT_SYNC_API_URL || "http://localhost:8002";
    const form = new FormData();
    form.append("video_url", videoUrl);
    form.append("audio", new Blob([new Uint8Array(audioBuffer)], { type: "audio/wav" }), "audio.wav");

    const response = await fetch(`${latentSyncUrl}/lipsync`, { method: "POST", body: form });
    if (!response.ok) throw new Error(`LatentSync error: ${response.status}`);
    const data = await response.json() as { video_url: string };
    return data.video_url;
  });
}

// ─── Step 5: Captions (faster-whisper) ──────────────────

export async function generateCaptions(
  audioBuffer: Buffer,
): Promise<CaptionSegment[]> {
  return tracedCall("ugc-captions", async () => {
    const whisperUrl = process.env.WHISPER_API_URL || "http://localhost:8003";
    const form = new FormData();
    form.append("audio", new Blob([new Uint8Array(audioBuffer)], { type: "audio/wav" }), "audio.wav");
    form.append("word_level", "true");

    const response = await fetch(`${whisperUrl}/transcribe`, { method: "POST", body: form });
    if (!response.ok) throw new Error(`Whisper error: ${response.status}`);
    const data = await response.json() as { segments: CaptionSegment[] };
    return data.segments;
  });
}

// ─── Step 6: Assembly (FFmpeg API) ───────────────────────

export async function assembleVideo(
  videoUrl: string,
  captions: CaptionSegment[],
  workspaceId: string,
): Promise<string> {
  return tracedCall("ugc-assembly", async () => {
    const ffmpegApiUrl = process.env.FFMPEG_API_URL || "http://localhost:8004";
    const response = await fetch(`${ffmpegApiUrl}/assemble`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        video_url: videoUrl,
        captions,
        style: {
          font: "Arial",
          font_size: 24,
          color: "white",
          outline_color: "black",
          outline_width: 2,
        },
      }),
    });
    if (!response.ok) throw new Error(`FFmpeg API error: ${response.status}`);
    const data = await response.json() as { video_url: string };
    return data.video_url;
  });
}

// ─── Full Pipeline ───────────────────────────────────────

export async function generateUgcVideo(
  conceptId: string,
  creatorId: string,
  workspaceId: string,
  userId: string,
  brandName: string,
  product: string,
  hook: string,
  persona: string,
  toneWords: string[],
  duration: number,
): Promise<string> {
  await chargeCredits(userId, workspaceId, "ugc_video");

  try {
    const [creator] = await db
      .select()
      .from(aiCreators)
      .where(eq(aiCreators.id, creatorId))
      .limit(1);
    if (!creator) throw new Error("Creator not found");

    // 1 — Script
    const script = await generateScript(brandName, product, hook, persona, toneWords, duration);

    // 2 — Voice
    const voiceId = creator.voiceId || "default";
    const audioBuffer = await generateVoice(script.fullScript, voiceId);

    // 3 — Video clip
    const videoUrl = await generateVideoClip(creator.referenceSheetUrl, audioBuffer);

    // 4 — Lip-sync
    const lipSyncedUrl = await applyLipSync(videoUrl, audioBuffer);

    // 5 — Captions
    const captions = await generateCaptions(audioBuffer);

    // 6 — Assembly
    const finalVideoUrl = await assembleVideo(lipSyncedUrl, captions, workspaceId);

    // Download the final video and store it in S3/R2
    const videoResponse = await fetch(finalVideoUrl);
    if (!videoResponse.ok) throw new Error("Failed to download assembled video");
    const videoBuffer = Buffer.from(await videoResponse.arrayBuffer());
    const filename = `${nanoid()}.mp4`;
    const storedUrl = await saveImage(videoBuffer, workspaceId, "ugc-videos", filename);

    const [asset] = await db
      .insert(generatedAssets)
      .values({
        workspaceId,
        conceptId,
        creatorId,
        type: "ugc_video",
        status: "ready",
        script: script.fullScript,
        videoUrl: storedUrl,
        metadata: {
          hook: script.hook,
          cta: script.cta,
          creatorName: creator.name,
          duration,
        },
      })
      .returning();

    return asset.id;
  } catch (err) {
    await refundCredits(userId, workspaceId, "ugc_video");
    throw err;
  }
}
