import { Langfuse } from "langfuse";
import { randomUUID } from "crypto";

let _langfuse: Langfuse | null = null;

function getLangfuse(): Langfuse {
  if (_langfuse) return _langfuse;
  _langfuse = new Langfuse({
    publicKey: process.env.LANGFUSE_PUBLIC_KEY || "",
    secretKey: process.env.LANGFUSE_SECRET_KEY || "",
    baseUrl: process.env.LANGFUSE_HOST || "https://cloud.langfuse.com",
  });
  return _langfuse;
}

/**
 * Wrap an LLM or pipeline call with Langfuse tracing.
 */
export async function tracedCall<T>(
  name: string,
  fn: () => Promise<T>,
  opts?: {
    input?: unknown;
    metadata?: Record<string, unknown>;
    model?: string;
  },
): Promise<T> {
  const lf = getLangfuse();
  const traceId = randomUUID();

  const trace = lf.trace({ id: traceId, name, input: opts?.input, metadata: opts?.metadata });
  const generation = trace.generation({
    name,
    model: opts?.model || "claude-sonnet-4-20250514",
    input: opts?.input,
  });

  try {
    const result = await fn();
    generation.end({ output: result, level: "DEFAULT" });
    return result;
  } catch (err) {
    generation.end({
      level: "ERROR",
      statusMessage: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/**
 * Record a named span on an existing trace (non-LLM step).
 */
export function recordStep(traceId: string, name: string, input?: unknown, output?: unknown) {
  const lf = getLangfuse();
  lf.trace({ id: traceId }).span({ name, input, output });
}

export { getLangfuse };
