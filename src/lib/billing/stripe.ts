import Stripe from "stripe";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (_stripe) return _stripe;
  _stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "");
  return _stripe;
}

export const PLAN_CONFIG = {
  free: { monthlyCredits: 100, seatLimit: 1, workspaceLimit: 1, priceId: null },
  starter: { monthlyCredits: 1000, seatLimit: 3, workspaceLimit: 3, priceId: "price_starter" },
  pro: { monthlyCredits: 5000, seatLimit: 10, workspaceLimit: 10, priceId: "price_pro" },
  scale: { monthlyCredits: 20000, seatLimit: 50, workspaceLimit: 50, priceId: "price_scale" },
} as const;

export type PlanName = keyof typeof PLAN_CONFIG;

export async function createCheckoutSession(
  customerId: string | undefined,
  priceId: string,
  successUrl: string,
  cancelUrl: string,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  return stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
}

export async function handleWebhook(
  payload: Buffer,
  signature: string,
): Promise<Stripe.Event> {
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(
    payload,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET || "",
  );
}
