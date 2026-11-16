/**
 * AI UGC Video Generator (Feature 9) — Full pipeline:
 * script → voice → video → lip-sync → captions → assembly
 *
 * Uses: Kokoro (voice), Wan 2.x (video), LatentSync (lip-sync),
 * faster-whisper (word-level captions), FFmpeg (assembly)
 *
 * Inspired by OpenShorts pipeline architecture.
 */

import { db } from "@/lib/db";
import { generatedAssets, aiCreators, campaignConcepts } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { callClaudeJSON } from "@/lib/ai/claude";
import { chargeCredits, refundCredits } from "@/lib/billing/credits";
import { tracedCall } from "@/lib/tracing/langfuse";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import { promises as fs } from "fs";

const execAsync = promisify(exec);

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
  "fullScript": "The complete script as one string, ready for text-to-speech",
  "wordTimings": [
    {{ "word": "Stop", "start": 0.0, "end": 0.3 }},
    ...
  ]
}}

Rules:
- Sound like a real person, not an ad
- The hook must stop the scroll
- Keep within the duration
- Natural pauses and conversational tone`;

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

export interface VideoScript {
  hook: string;
  body: string;
  cta: string;
  fullScript: string;
  wordTimings: Array<{ word: string; start: number; end: number }>;
}

// ─── Step 2: Voice (Kokoro) ────────────────────────────

export async function generateVoice(
  script: string,
  voiceId: string,
): Promise<Buffer> {
  return tracedCall("ugc-voice-generation", async () => {
    const kokoroUrl = process.env.KOKORO_API_URL || "http://localhost:5000";
    const response = await fetch(`${kokoroUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: script,
        voice: voiceId,
        speed: 1.0,
      }),
    });

    if (!response.ok) {
      throw new Error(`Kokoro TTS error: ${response.status}`);
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    return audioBuffer;
  });
}

// ─── Step 3: Video (Wan 2.x) ────────────────────────────

export async function generateVideoClip(
  creatorImageUrl: string,
  audioBuffer: Buffer,
  workspaceId: string,
): Promise<string> {
  return tracedCall("ugc-video-generation", async () => {
    const wanUrl = process.env.WAN_VIDEO_API_URL || "http://localhost:8001";

    // Save audio temporarily
    const audioDir = path.join(process.cwd(), "storage", workspaceId, "temp");
    await fs.mkdir(audioDir, { recursive: true });
    const audioPath = path.join(audioDir, `${nanoid()}.wav`);
    await fs.writeFile(audioPath, audioBuffer);

    const response = await fetch(`${wanUrl}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image_url: creatorImageUrl,
        audio_path: audioPath,
        duration: "auto",
      }),
    });

    if (!response.ok) {
      throw new Error(`Wan video error: ${response.status}`);
    }

    const data = await response.json();
    return data.video_url as string;
  });
}

// ─── Step 4: Lip-Sync (LatentSync) ──────────────────────

export async function applyLipSync(
  videoUrl: string,
  audioBuffer: Buffer,
  workspaceId: string,
): Promise<string> {
  return tracedCall("ugc-lip-sync", async () => {
    const latentSyncUrl =
      process.env.LATENT_SYNC_API_URL || "http://localhost:8002";

    const audioDir = path.join(process.cwd(), "storage", workspaceId, "temp");
    await fs.mkdir(audioDir, { recursive: true });
    const audioPath = path.join(audioDir, `${nanoid()}.wav`);
    await fs.writeFile(audioPath, audioBuffer);

    const response = await fetch(`${latentSyncUrl}/lipsync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        video_url: videoUrl,
        audio_path: audioPath,
      }),
    });

    if (!response.ok) {
      throw new Error(`LatentSync error: ${response.status}`);
    }

    const data = await response.json();
    return data.video_url as string;
  });
}

// ─── Step 5: Captions (faster-whisper) ──────────────────

export async function generateCaptions(
  audioBuffer: Buffer,
  workspaceId: string,
): Promise<CaptionSegment[]> {
  return tracedCall("ugc-captions", async () => {
    // Use faster-whisper via an API endpoint
    // Could also be a local Python service
    const whisperUrl = process.env.WHISPER_API_URL || "http://localhost:8003";

    const formData = new FormData();
    const blob = new Blob([audioBuffer], { type: "audio/wav" });
    formData.append("audio", blob, "audio.wav");
    formData.append("word_level", "true");

    const response = await fetch(`${whisperUrl}/transcribe`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Whisper error: ${response.status}`);
    }

    const data = await response.json();
    return data.segments as CaptionSegment[];
  });
}

export interface CaptionSegment {
  word: string;
  start: number;
  end: number;
}

// ─── Step 6: Assembly (FFmpeg) ───────────────────────────

export async function assembleVideo(
  videoUrl: string,
  captions: CaptionSegment[],
  workspaceId: string,
  outputPath: string,
): Promise<string> {
  return tracedCall("ugc-assembly", async () => {
    // Download the video
    const videoResponse = await fetch(videoUrl);
    const videoBuffer = Buffer.from(await videoResponse.arrayBuffer());

    const tempDir = path.join(process.cwd(), "storage", workspaceId, "temp");
    await fs.mkdir(tempDir, { recursive: true });
    const localVideoPath = path.join(tempDir, `${nanoid()}.mp4`);
    await fs.writeFile(localVideoPath, videoBuffer);

    // Build caption file (SRT format)
    const srtPath = path.join(tempDir, `${nanoid()}.srt`);
    const srtContent = buildSrt(captions);
    await fs.writeFile(srtPath, srtContent);

    // FFmpeg: burn captions into video
    const ffmpegPath = process.env.FFMPEG_PATH || "ffmpeg";
    const { stdout, stderr } = await execAsync(
      `"${ffmpegPath}" -i "${localVideoPath}" -vf "subtitles=${srtPath}:force_style='FontName=Arial,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2'" -c:a copy "${outputPath}"`,
    );

    return outputPath;
  });
}

function buildSrt(captions: CaptionSegment[]): string {
  return captions
    .map((cap, i) => {
      const start = formatSrtTime(cap.start);
      const end = formatSrtTime(cap.end);
      return `${i + 1}\n${start} --> ${end}\n${cap.word}\n`;
    })
    .join("\n");
}

function formatSrtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

// ─── Full Pipeline ──────────────────────────────────────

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
    // Load creator
    const [creator] = await db
      .select()
      .from(aiCreators)
      .where(eq(aiCreators.id, creatorId))
      .limit(1);

    if (!creator) throw new Error("Creator not found");

    // Step 1: Script
    const script = await generateScript(
      brandName,
      product,
      hook,
      persona,
      toneWords,
      duration,
    );

    // Step 2: Voice
    const voiceId = creator.voiceId || "default";
    const audioBuffer = await generateVoice(script.fullScript, voiceId);

    // Step 3: Video clip
    const videoUrl = await generateVideoClip(
      creator.referenceSheetUrl,
      audioBuffer,
      workspaceId,
    );

    // Step 4: Lip-sync
    const lipSyncedUrl = await applyLipSync(videoUrl, audioBuffer, workspaceId);

    // Step 5: Captions
    const captions = await generateCaptions(audioBuffer, workspaceId);

    // Step 6: Assembly
    const outputPath = path.join(
      process.cwd(),
      "storage",
      workspaceId,
      "ugc-videos",
      `${nanoid()}.mp4`,
    );
    const finalVideoPath = await assembleVideo(
      lipSyncedUrl,
      captions,
      workspaceId,
      outputPath,
    );

    // Save the asset
    const [asset] = await db
      .insert(generatedAssets)
      .values({
        workspaceId,
        conceptId,
        creatorId,
        type: "ugc_video",
        status: "ready",
        script: script.fullScript,
        videoUrl: finalVideoPath.replace(process.cwd(), ""),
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
