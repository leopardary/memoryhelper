import { NextResponse } from "next/server";

// Origins allowed to call the textbook / mobile-auth APIs from a browser.
// The original Grades 1-6 textbook site is a separate static deployment.
const ALLOWED_ORIGINS = new Set([
  "https://www.mandarinlearner.com",
  "https://mandarinlearner.com",
  "https://mandarinleopardary.vercel.app",
  "http://localhost:3000",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/** Preflight handler: `export const OPTIONS = corsPreflight;` */
export function corsPreflight(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

/** Attach CORS headers to an existing response. */
export function withCors(req: Request, res: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(corsHeaders(req))) {
    res.headers.set(key, value);
  }
  return res;
}
