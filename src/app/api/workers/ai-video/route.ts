import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyQStashSignature } from "@/lib/queue";
import { advance } from "@/lib/ai-video/pipeline";
export const runtime = "nodejs";
export const maxDuration = 180;
export async function POST(req: Request) {
  // Fail closed in every environment; no unsigned development bypass for paid generation.
  if (
    !process.env.QSTASH_CURRENT_SIGNING_KEY ||
    !process.env.QSTASH_NEXT_SIGNING_KEY ||
    !(await verifyQStashSignature(req.clone()))
  ) {
    return NextResponse.json(
      { error: "Invalid worker signature" },
      { status: 401 },
    );
  }
  const input = z.object({ id: z.string().uuid() }).safeParse(await req.json());
  if (!input.success)
    return NextResponse.json({ error: "Invalid job" }, { status: 400 });
  await advance(input.data.id);
  return NextResponse.json({ ok: true });
}
