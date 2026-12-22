import { NextResponse } from "next/server";
import { authenticateMobile, isAuthError } from "@/lib/utils/mobileAuth";
import { corsPreflight, withCors } from "@/lib/utils/cors";
import { getTextbookProgress } from "@/lib/db/api/textbook";

export const OPTIONS = corsPreflight;

// GET /api/textbook/progress — all lesson + character progress for the user
export async function GET(req: Request) {
  const auth = await authenticateMobile(req);
  if (isAuthError(auth)) return withCors(req, auth);
  try {
    const progress = await getTextbookProgress(auth.userId);
    return withCors(req, NextResponse.json(progress));
  } catch (error) {
    console.error("Textbook progress error:", error);
    return withCors(
      req,
      NextResponse.json({ error: "Internal server error" }, { status: 500 })
    );
  }
}
