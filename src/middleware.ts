import { pilotEnabled, pilotAuthorized, pilotIdentity } from "@/lib/ai-video/pilot";
import { auth } from "@/lib/auth/config";
import { NextResponse, type NextRequest, type NextFetchEvent, type NextMiddleware } from "next/server";

export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;

  // Standalone demo authenticates its own cookie and never enters the app DB.
  if (pathname === "/api/demo" || pathname === "/api/studio" || pathname === "/api/studio/assets") return NextResponse.next();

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

  const pilotRoute = pathname === "/dashboard/ugc-videos" || pathname.startsWith("/api/ai-video/") || (pathname === "/api/workspaces" && req.method === "GET");
  if (pilotEnabled() && pilotRoute) {
    if (!process.env.DATABASE_URL || !pilotIdentity() || (process.env.UGC_PILOT_PASSWORD || "").length < 24)
      return NextResponse.json({ error: "Private pilot setup is incomplete." }, { status: 503 });
    if (!(await pilotAuthorized(req.headers)))
      return new NextResponse("Private pilot access required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="InBFF private pilot", charset="UTF-8"', "Cache-Control": "no-store" } });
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
