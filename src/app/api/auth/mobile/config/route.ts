import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { corsPreflight, withCors } from "@/lib/utils/cors";

export const OPTIONS = corsPreflight;

// GET /api/auth/mobile/config — public client config for browser sign-in.
// The Google client ID is a public identifier (it ships in web pages);
// no secret is exposed here.
export async function GET(req: Request) {
  return withCors(
    req,
    NextResponse.json({ googleClientId: env.GOOGLE_CLIENT_ID })
  );
}
