import { connectDB } from '@/lib/db/utils';
import {
  TextbookCharProgress,
  TextbookLessonProgress,
  TextbookCheck,
} from '@/lib/db/model/TextbookProgress';
import {
  SRS_PARAMETERS,
  processMemoryCheckWithHistory,
} from '@/lib/utils/subscriptionUtils';

const LESSON_ID_RE = /^g[1-6]-(up|down)-u[1-8]-l[1-4]$/;

export function isValidLessonId(lessonId: unknown): lessonId is string {
  return typeof lessonId === 'string' && LESSON_ID_RE.test(lessonId);
}

export async function getTextbookProgress(userId: string, learnerId = 'default') {
  await connectDB();
  const [lessons, chars] = await Promise.all([
    TextbookLessonProgress.find({ userId, learnerId }).lean(),
    TextbookCharProgress.find({ userId, learnerId }).lean(),
  ]);
  return {
    lessons: lessons.map((l) => ({
      lessonId: l.lessonId,
      grade: l.grade,
      status: l.status,
      firstOpenedAt: l.firstOpenedAt,
      completedAt: l.completedAt,
      bestQuizScore: l.bestQuizScore,
      quizAttempts: l.quizAttempts,
    })),
    chars: chars.map(serializeChar),
  };
}

function serializeChar(c: {
  char: string;
  grade: number;
  lessonId: string;
  status: string;
  easeFactor: number;
  currentInterval: number;
  nextTestDate: Date;
  correctCount: number;
  wrongCount: number;
  lastScore?: number;
  lastCheckedAt?: Date;
}) {
  return {
    char: c.char,
    grade: c.grade,
    lessonId: c.lessonId,
    status: c.status,
    easeFactor: c.easeFactor,
    currentInterval: c.currentInterval,
    nextTestDate: c.nextTestDate,
    correctCount: c.correctCount,
    wrongCount: c.wrongCount,
    lastScore: c.lastScore,
    lastCheckedAt: c.lastCheckedAt,
  };
}

export async function upsertLessonProgress(
  userId: string,
  learnerId: string,
  lessonId: string,
  grade: number,
  status: 'learning' | 'completed'
) {
  await connectDB();
  const now = new Date();
  const existing = await TextbookLessonProgress.findOne({ userId, learnerId, lessonId });
  if (!existing) {
    const created = await TextbookLessonProgress.create({
      userId,
      learnerId,
      lessonId,
      grade,
      status,
      firstOpenedAt: now,
      completedAt: status === 'completed' ? now : undefined,
      quizAttempts: 0,
    });
    return created.toObject();
  }
  // Never downgrade a completed lesson back to learning.
  if (status === 'completed' && existing.status !== 'completed') {
    existing.status = 'completed';
    existing.completedAt = now;
  }
  if (!existing.firstOpenedAt) existing.firstOpenedAt = now;
  await existing.save();
  return existing.toObject();
}

export interface QuizResultInput {
  char: string;
  score: number; // 0-5
  correct: boolean;
  quizType?: string;
}

/**
 * Record one quiz (a lesson's new characters, or a review batch grouped by
 * lesson) and advance each character's SRS schedule using the same
 * algorithm as MemoryPiece subscriptions.
 */
export async function recordTextbookQuiz(
  userId: string,
  learnerId: string,
  lessonId: string,
  grade: number,
  results: QuizResultInput[]
) {
  await connectDB();
  const now = new Date();
  const updatedChars = [];

  for (const result of results) {
    const score = Math.max(0, Math.min(5, Math.round(result.score)));
    await TextbookCheck.create({
      userId,
      learnerId,
      char: result.char,
      lessonId,
      grade,
      score,
      correct: result.correct,
      quizType: result.quizType,
    });

    let progress = await TextbookCharProgress.findOne({
      userId,
      learnerId,
      char: result.char,
    });
    if (!progress) {
      progress = await TextbookCharProgress.create({
        userId,
        learnerId,
        char: result.char,
        grade,
        lessonId,
        status: 'new',
        easeFactor: SRS_PARAMETERS.DEFAULT_EASE_FACTOR,
        currentInterval: SRS_PARAMETERS.INITIAL_INTERVAL_NEW_WORD,
        nextTestDate: now,
        correctCount: 0,
        wrongCount: 0,
      });
    }

    const history = await TextbookCheck.find({ userId, learnerId, char: result.char })
      .sort({ createdAt: 1 })
      .select('createdAt score')
      .lean();
    const srs = processMemoryCheckWithHistory(
      progress.easeFactor,
      progress.currentInterval,
      history.map((h) => ({ createdAt: h.createdAt as Date, score: h.score }))
    );

    progress.status = srs.new_status ?? progress.status;
    progress.easeFactor = srs.new_ease_factor;
    progress.currentInterval = srs.new_interval;
    progress.nextTestDate = srs.next_review_date;
    progress.correctCount += result.correct ? 1 : 0;
    progress.wrongCount += result.correct ? 0 : 1;
    progress.lastScore = score;
    progress.lastCheckedAt = now;
    // Keep the earliest lesson a character belongs to; only fill if unset.
    if (!progress.lessonId) progress.lessonId = lessonId;
    await progress.save();
    updatedChars.push(serializeChar(progress.toObject()));
  }

  const accuracy =
    results.length === 0
      ? 0
      : results.filter((r) => r.correct).length / results.length;

  const lesson = await upsertLessonProgress(
    userId,
    learnerId,
    lessonId,
    grade,
    'completed'
  );
  const lessonDoc = await TextbookLessonProgress.findOne({ userId, learnerId, lessonId });
  if (lessonDoc) {
    lessonDoc.quizAttempts += 1;
    lessonDoc.bestQuizScore = Math.max(lessonDoc.bestQuizScore ?? 0, accuracy);
    await lessonDoc.save();
  }

  return {
    chars: updatedChars,
    accuracy,
    lesson: {
      lessonId,
      grade,
      status: lessonDoc?.status ?? lesson.status,
      completedAt: lessonDoc?.completedAt ?? lesson.completedAt,
      bestQuizScore: lessonDoc?.bestQuizScore ?? accuracy,
      quizAttempts: lessonDoc?.quizAttempts ?? 1,
    },
  };
}

export async function getTextbookSummary(userId: string, learnerId = 'default') {
  await connectDB();
  const [lessons, chars] = await Promise.all([
    TextbookLessonProgress.find({ userId, learnerId }).lean(),
    TextbookCharProgress.find({ userId, learnerId }).lean(),
  ]);

  const byGrade = [1, 2, 3, 4, 5, 6].map((grade) => ({
    grade,
    completedLessons: lessons.filter(
      (l) => l.grade === grade && l.status === 'completed'
    ).length,
    charsLearned: chars.filter((c) => c.grade === grade && c.status === 'learned')
      .length,
    charsLearning: chars.filter(
      (c) => c.grade === grade && (c.status === 'learning' || c.status === 'new')
    ).length,
    charsLapsed: chars.filter((c) => c.grade === grade && c.status === 'lapsed')
      .length,
  }));

  const unmastered = chars
    .filter((c) => {
      const total = c.correctCount + c.wrongCount;
      return c.status === 'lapsed' || (total >= 2 && c.correctCount / total < 0.6);
    })
    .sort((a, b) => a.nextTestDate.getTime() - b.nextTestDate.getTime())
    .map(serializeChar);

  const since = new Date();
  since.setDate(since.getDate() - 29);
  since.setHours(0, 0, 0, 0);
  const checks = await TextbookCheck.find({
    userId,
    learnerId,
    createdAt: { $gte: since },
  })
    .select('createdAt correct')
    .lean();

  const dayKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  const recentDays: {
    date: string;
    checks: number;
    correct: number;
    lessonsCompleted: number;
  }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(since);
    day.setDate(since.getDate() + (29 - i));
    recentDays.push({
      date: dayKey(day),
      checks: 0,
      correct: 0,
      lessonsCompleted: 0,
    });
  }
  const byDate = new Map(recentDays.map((d) => [d.date, d]));
  for (const check of checks) {
    const entry = byDate.get(dayKey(new Date(check.createdAt as Date)));
    if (entry) {
      entry.checks += 1;
      if (check.correct) entry.correct += 1;
    }
  }
  for (const lesson of lessons) {
    if (lesson.completedAt) {
      const entry = byDate.get(dayKey(new Date(lesson.completedAt)));
      if (entry) entry.lessonsCompleted += 1;
    }
  }

  let streakDays = 0;
  for (let i = recentDays.length - 1; i >= 0; i--) {
    const day = recentDays[i];
    const active = day.checks > 0 || day.lessonsCompleted > 0;
    if (active) streakDays += 1;
    else if (i === recentDays.length - 1) continue; // today not started yet
    else break;
  }

  return { byGrade, unmastered, recentDays, streakDays };
}
