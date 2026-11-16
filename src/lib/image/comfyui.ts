/**
 * ComfyUI Integration (Features 6, 7, 8) — runs Qwen-Image models.
 * Qwen-Image renders readable text well and has a commercial-friendly licence.
 */

import { nanoid } from "nanoid";

const COMFYUI_URL = process.env.COMFYUI_API_URL || "http://localhost:8188";

export interface ComfyUIWorkflowOptions {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  seed?: number;
  steps?: number;
  cfgScale?: number;
  samplerName?: string;
  scheduler?: string;
  modelCheckpoint?: string;
}

/**
 * Queue a prompt in ComfyUI and poll for completion.
 */
export async function runComfyWorkflow(
  workflowJson: Record<string, unknown>,
): Promise<{ images: ComfyUIOutputImage[] }> {
  // 1. Queue the prompt
  const clientId = nanoid();
  const response = await fetch(`${COMFYUI_URL}/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: workflowJson,
      client_id: clientId,
    }),
  });

  if (!response.ok) {
    throw new Error(`ComfyUI prompt error: ${response.status} ${await response.text()}`);
  }

  const { prompt_id } = await response.json();

  // 2. Poll for completion
  const maxWait = 300000; // 5 minutes
  const startTime = Date.now();

  while (Date.now() - startTime < maxWait) {
    await new Promise((r) => setTimeout(r, 2000));

    const statusRes = await fetch(`${COMFYUI_URL}/history/${prompt_id}`);
    if (!statusRes.ok) continue;

    const history = await statusRes.json();
    const promptHistory = history[prompt_id];

    if (promptHistory?.status?.completed) {
      const outputs = promptHistory.outputs || {};
      const images: ComfyUIOutputImage[] = [];

      for (const nodeId of Object.keys(outputs)) {
        const nodeOutput = outputs[nodeId];
        if (nodeOutput.images) {
          for (const img of nodeOutput.images) {
            images.push({
              filename: img.filename,
              subfolder: img.subfolder || "",
              type: img.type || "output",
              url: `${COMFYUI_URL}/view?filename=${img.filename}&subfolder=${img.subfolder || ""}&type=${img.type || "output"}`,
            });
          }
        }
      }

      return { images };
    }

    if (promptHistory?.status?.status_str === "error") {
      throw new Error("ComfyUI workflow execution failed");
    }
  }

  throw new Error("ComfyUI workflow timed out");
}

export interface ComfyUIOutputImage {
  filename: string;
  subfolder: string;
  type: string;
  url: string;
}

/**
 * Build a Qwen-Image workflow for static ad generation.
 * The model generates the ad with text rendered directly in the image.
 */
export function buildStaticAdWorkflow(opts: ComfyUIWorkflowOptions): Record<string, unknown> {
  const seed = opts.seed ?? Math.floor(Math.random() * 1000000);
  return {
    "3": {
      class_type: "KSampler",
      inputs: {
        seed,
        steps: opts.steps ?? 20,
        cfg: opts.cfgScale ?? 7,
        sampler_name: opts.samplerName ?? "euler",
        scheduler: opts.scheduler ?? "normal",
        denoise: 1,
        model: ["10", 0],
        positive: ["6", 0],
        negative: ["7", 0],
        latent_image: ["5", 0],
      },
    },
    "4": {
      class_type: "VAEDecode",
      inputs: {
        samples: ["3", 0],
        vae: ["11", 0],
      },
    },
    "5": {
      class_type: "EmptyLatentImage",
      inputs: {
        width: opts.width ?? 1080,
        height: opts.height ?? 1080,
        batch_size: 1,
      },
    },
    "6": {
      class_type: "CLIPTextEncode",
      inputs: {
        text: opts.prompt,
        clip: ["10", 1],
      },
    },
    "7": {
      class_type: "CLIPTextEncode",
      inputs: {
        text: opts.negativePrompt || "blurry, low quality, distorted, watermark, extra text, typo",
        clip: ["10", 1],
      },
    },
    "8": {
      class_type: "SaveImage",
      inputs: {
        images: ["4", 0],
        filename_prefix: "static_ad",
      },
    },
    "10": {
      class_type: "CheckpointLoaderSimple",
      inputs: {
        ckpt_name: opts.modelCheckpoint || "qwen-image-q40.gguf",
      },
    },
    "11": {
      class_type: "VAELoader",
      inputs: {
        vae_name: "qwen_vae.safetensors",
      },
    },
  };
}

/**
 * Build a Qwen-Image-Edit workflow for remixing existing ads.
 */
export function buildRemixWorkflow(
  sourceImageUrl: string,
  opts: ComfyUIWorkflowOptions,
): Record<string, unknown> {
  const seed = opts.seed ?? Math.floor(Math.random() * 1000000);
  return {
    "3": {
      class_type: "KSampler",
      inputs: {
        seed,
        steps: opts.steps ?? 25,
        cfg: opts.cfgScale ?? 7.5,
        sampler_name: opts.samplerName ?? "euler",
        scheduler: opts.scheduler ?? "normal",
        denoise: 0.75,
        model: ["10", 0],
        positive: ["6", 0],
        negative: ["7", 0],
        latent_image: ["12", 0],
      },
    },
    "4": {
      class_type: "VAEDecode",
      inputs: {
        samples: ["3", 0],
        vae: ["11", 0],
      },
    },
    "6": {
      class_type: "CLIPTextEncode",
      inputs: {
        text: opts.prompt,
        clip: ["10", 1],
      },
    },
    "7": {
      class_type: "CLIPTextEncode",
      inputs: {
        text: opts.negativePrompt || "blurry, low quality, distorted, watermark",
        clip: ["10", 1],
      },
    },
    "8": {
      class_type: "SaveImage",
      inputs: {
        images: ["4", 0],
        filename_prefix: "remix_ad",
      },
    },
    "10": {
      class_type: "CheckpointLoaderSimple",
      inputs: {
        ckpt_name: opts.modelCheckpoint || "qwen-image-edit-q40.gguf",
      },
    },
    "11": {
      class_type: "VAELoader",
      inputs: {
        vae_name: "qwen_vae.safetensors",
      },
    },
    "12": {
      class_type: "VAEEncode",
      inputs: {
        pixels: ["13", 0],
        vae: ["11", 0],
      },
    },
    "13": {
      class_type: "LoadImage",
      inputs: {
        image: sourceImageUrl,
      },
    },
  };
}

/**
 * Build a workflow for generating creator reference sheets.
 */
export function buildCreatorSheetWorkflow(
  opts: ComfyUIWorkflowOptions,
): Record<string, unknown> {
  const base = buildStaticAdWorkflow({
    ...opts,
    prompt: `${opts.prompt}. Full body reference sheet, multiple angles, neutral background, consistent face and outfit`,
    width: 1024,
    height: 1024,
  });
  return base;
}
