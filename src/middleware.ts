import { auth } from "@/lib/auth/config";
import { NextResponse, type NextRequest, type NextFetchEvent, type NextMiddleware } from "next/server";

export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;

  // Always allow — auth, webhooks, workers (QStash), crons, and static files
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/stripe-webhook") ||
    pathname === "/api/ai-video/webhook" ||
    pathname.startsWith("/api/workers") ||    // QStash callbacks — verified by signature
    pathname.startsWith("/api/cron") ||       // Vercel crons — verified by CRON_SECRET
    pathname.startsWith("/storage") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  if (!process.env.DATABASE_URL || !process.env.AUTH_SECRET) {
    return NextResponse.json({ error: "Application setup required: configure database and authentication." }, { status: 503 });
  }

  // Lazy Auth.js configuration returns a promise of the wrapped handler.
  const handler = await auth((req) => {
  // Protect dashboard and all other API routes
  if ((pathname.startsWith("/dashboard") || pathname.startsWith("/api")) && !req.auth) {
    if (pathname.startsWith("/api")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
  });
  return (handler as unknown as NextMiddleware)(req, event);
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
