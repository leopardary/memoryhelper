import { NextResponse } from "next/server";
import { authenticateMobile, isAuthError } from "@/lib/utils/mobileAuth";
import { corsPreflight, withCors } from "@/lib/utils/cors";
import { isValidLessonId, recordTextbookQuiz } from "@/lib/db/api/textbook";

export const OPTIONS = corsPreflight;

// POST /api/textbook/quiz
// {lessonId, grade, results: [{char, score (0-5), correct, quizType}]}
export async function POST(req: Request) {
  const auth = await authenticateMobile(req);
  if (isAuthError(auth)) return withCors(req, auth);
  try {
    const { lessonId, grade, results } = await req.json();
    if (!isValidLessonId(lessonId) || ![1, 2, 3, 4, 5, 6].includes(grade)) {
      return withCors(
        req,
        NextResponse.json({ error: "Invalid lessonId or grade" }, { status: 400 })
      );
    }
    if (!Array.isArray(results) || results.length === 0 || results.length > 50) {
      return withCors(
        req,
        NextResponse.json({ error: "results array is required" }, { status: 400 })
      );
    }
    for (const r of results) {
      if (
        typeof r?.char !== "string" ||
        r.char.length === 0 ||
        r.char.length > 2 ||
        typeof r?.score !== "number" ||
        typeof r?.correct !== "boolean"
      ) {
        return withCors(
          req,
          NextResponse.json({ error: "Invalid result entry" }, { status: 400 })
        );
      }
    }
    const outcome = await recordTextbookQuiz(
      auth.userId,
      "default",
      lessonId,
      grade,
      results
    );
    return withCors(req, NextResponse.json(outcome));
  } catch (error) {
    console.error("Textbook quiz error:", error);
    return withCors(
      req,
      NextResponse.json({ error: "Internal server error" }, { status: 500 })
    );
  }
}
