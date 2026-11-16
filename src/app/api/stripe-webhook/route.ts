import { NextRequest, NextResponse } from "next/server";
import { handleWebhook } from "@/lib/billing/stripe";
import { handleStripeSubscription } from "@/lib/billing/plans";

export async function POST(req: NextRequest) {
  const payload = Buffer.from(await req.arrayBuffer());
  const signature = req.headers.get("stripe-signature") || "";

  try {
    const event = await handleWebhook(payload, signature);
    await handleStripeSubscription(event);
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook error" },
      { status: 400 },
    );
  }
}
