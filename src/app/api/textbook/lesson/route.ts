import { NextResponse } from "next/server";
import { authenticateMobile, isAuthError } from "@/lib/utils/mobileAuth";
import { corsPreflight, withCors } from "@/lib/utils/cors";
import { isValidLessonId, upsertLessonProgress } from "@/lib/db/api/textbook";

export const OPTIONS = corsPreflight;

// POST /api/textbook/lesson {lessonId, grade, status: 'learning'|'completed'}
export async function POST(req: Request) {
  const auth = await authenticateMobile(req);
  if (isAuthError(auth)) return withCors(req, auth);
  try {
    const { lessonId, grade, status } = await req.json();
    if (!isValidLessonId(lessonId) || ![1, 2, 3, 4, 5, 6].includes(grade)) {
      return withCors(
        req,
        NextResponse.json({ error: "Invalid lessonId or grade" }, { status: 400 })
      );
    }
    if (status !== "learning" && status !== "completed") {
      return withCors(
        req,
        NextResponse.json({ error: "Invalid status" }, { status: 400 })
      );
    }
    const lesson = await upsertLessonProgress(
      auth.userId,
      "default",
      lessonId,
      grade,
      status
    );
    return withCors(
      req,
      NextResponse.json({
        lessonId: lesson.lessonId,
        grade: lesson.grade,
        status: lesson.status,
        firstOpenedAt: lesson.firstOpenedAt,
        completedAt: lesson.completedAt,
        bestQuizScore: lesson.bestQuizScore,
        quizAttempts: lesson.quizAttempts,
      })
    );
  } catch (error) {
    console.error("Textbook lesson error:", error);
    return withCors(
      req,
      NextResponse.json({ error: "Internal server error" }, { status: 500 })
    );
  }
}
