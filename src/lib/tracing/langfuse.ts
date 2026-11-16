import { Langfuse } from "langfuse";
import { randomUUID } from "crypto";

// Singleton Langfuse client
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

export interface TraceContext {
  traceId: string;
  stepName: string;
  parentId?: string;
}

/**
 * Wrap an LLM or pipeline call with Langfuse tracing.
 * Records input, output, model, tokens, and cost.
 */
export async function tracedCall<T>(
  name: string,
  fn: (ctx: TraceContext) => Promise<T>,
  opts?: {
    input?: unknown;
    metadata?: Record<string, unknown>;
    model?: string;
  },
): Promise<T> {
  const lf = getLangfuse();
  const traceId = randomUUID();
  const trace = lf.trace({
    id: traceId,
    name,
    input: opts?.input,
    metadata: opts?.metadata,
  });

  const generation = trace.generation({
    name,
    model: opts?.model || "claude-sonnet-4-20250514",
    input: opts?.input,
  });

  try {
    const result = await fn({ traceId, stepName: name });
    generation.end({
      output: result,
      status: "success",
    });
    return result;
  } catch (err) {
    generation.end({
      status: "error",
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

/**
 * Record a pipeline step (non-LLM) to the current trace.
 */
export function recordStep(
  traceId: string,
  name: string,
  input?: unknown,
  output?: unknown,
) {
  const lf = getLangfuse();
  const trace = lf.trace({ id: traceId });
  trace.span({
    name,
    input,
    output,
  });
}

export { getLangfuse };
