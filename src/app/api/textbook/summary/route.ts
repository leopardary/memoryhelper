import { NextResponse } from "next/server";
import { authenticateMobile, isAuthError } from "@/lib/utils/mobileAuth";
import { corsPreflight, withCors } from "@/lib/utils/cors";
import { getTextbookSummary } from "@/lib/db/api/textbook";

export const OPTIONS = corsPreflight;

// GET /api/textbook/summary — per-grade totals, unmastered chars,
// last-30-days activity, streak. For the parent view.
export async function GET(req: Request) {
  const auth = await authenticateMobile(req);
  if (isAuthError(auth)) return withCors(req, auth);
  try {
    const summary = await getTextbookSummary(auth.userId);
    return withCors(req, NextResponse.json(summary));
  } catch (error) {
    console.error("Textbook summary error:", error);
    return withCors(
      req,
      NextResponse.json({ error: "Internal server error" }, { status: 500 })
    );
  }
}
