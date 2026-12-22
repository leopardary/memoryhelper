import mongoose, { Model } from 'mongoose';

/**
 * Progress tracking for the original Grades 1-6 Chinese textbook
 * (static site at mandarinleopardary.vercel.app).
 *
 * Mirrors the existing Subscription / MemoryCheck SRS design, but keyed by
 * textbook identifiers (lessonId like "g1-up-u1-l1", and the character
 * itself) instead of MemoryPiece ObjectIds, since textbook content lives
 * in the static site, not in this database.
 *
 * `learnerId` is reserved for multiple children under one parent account;
 * it defaults to "default" until learner profiles are built.
 */

export interface TextbookCharProgressProps {
  _id?: mongoose.Types.ObjectId | string;
  userId: mongoose.Types.ObjectId | string;
  learnerId: string;
  char: string;
  grade: number;
  lessonId: string;
  status: 'new' | 'learning' | 'learned' | 'lapsed';
  easeFactor: number;
  currentInterval: number;
  nextTestDate: Date;
  correctCount: number;
  wrongCount: number;
  lastScore?: number;
  lastCheckedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TextbookLessonProgressProps {
  _id?: mongoose.Types.ObjectId | string;
  userId: mongoose.Types.ObjectId | string;
  learnerId: string;
  lessonId: string;
  grade: number;
  status: 'learning' | 'completed';
  firstOpenedAt?: Date;
  completedAt?: Date;
  bestQuizScore?: number; // 0-1 accuracy
  quizAttempts: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TextbookCheckProps {
  _id?: mongoose.Types.ObjectId | string;
  userId: mongoose.Types.ObjectId | string;
  learnerId: string;
  char: string;
  lessonId: string;
  grade: number;
  score: number; // 0-5, same scale as MemoryCheck
  correct: boolean;
  quizType?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

let TextbookCharProgress: Model<TextbookCharProgressProps>;
if (!mongoose.models.TextbookCharProgress) {
  const schema = new mongoose.Schema<TextbookCharProgressProps>(
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      learnerId: { type: String, default: 'default' },
      char: { type: String, required: true },
      grade: { type: Number, required: true },
      lessonId: { type: String, required: true },
      status: {
        type: String,
        enum: ['new', 'learning', 'learned', 'lapsed'],
        default: 'new',
      },
      easeFactor: { type: Number, default: 2.5 },
      currentInterval: { type: Number, default: 1 },
      nextTestDate: { type: Date, default: Date.now },
      correctCount: { type: Number, default: 0 },
      wrongCount: { type: Number, default: 0 },
      lastScore: { type: Number },
      lastCheckedAt: { type: Date },
    },
    { timestamps: true, collection: 'textbookCharProgress' }
  );
  schema.index({ userId: 1, learnerId: 1, char: 1 }, { unique: true });
  schema.index({ userId: 1, learnerId: 1, nextTestDate: 1 });
  TextbookCharProgress = mongoose.model<TextbookCharProgressProps>(
    'TextbookCharProgress',
    schema
  );
} else {
  TextbookCharProgress = mongoose.models
    .TextbookCharProgress as Model<TextbookCharProgressProps>;
}

let TextbookLessonProgress: Model<TextbookLessonProgressProps>;
if (!mongoose.models.TextbookLessonProgress) {
  const schema = new mongoose.Schema<TextbookLessonProgressProps>(
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      learnerId: { type: String, default: 'default' },
      lessonId: { type: String, required: true },
      grade: { type: Number, required: true },
      status: {
        type: String,
        enum: ['learning', 'completed'],
        default: 'learning',
      },
      firstOpenedAt: { type: Date },
      completedAt: { type: Date },
      bestQuizScore: { type: Number },
      quizAttempts: { type: Number, default: 0 },
    },
    { timestamps: true, collection: 'textbookLessonProgress' }
  );
  schema.index({ userId: 1, learnerId: 1, lessonId: 1 }, { unique: true });
  TextbookLessonProgress = mongoose.model<TextbookLessonProgressProps>(
    'TextbookLessonProgress',
    schema
  );
} else {
  TextbookLessonProgress = mongoose.models
    .TextbookLessonProgress as Model<TextbookLessonProgressProps>;
}

let TextbookCheck: Model<TextbookCheckProps>;
if (!mongoose.models.TextbookCheck) {
  const schema = new mongoose.Schema<TextbookCheckProps>(
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      learnerId: { type: String, default: 'default' },
      char: { type: String, required: true },
      lessonId: { type: String, required: true },
      grade: { type: Number, required: true },
      score: { type: Number, required: true },
      correct: { type: Boolean, required: true },
      quizType: { type: String },
    },
    { timestamps: true, collection: 'textbookChecks' }
  );
  schema.index({ userId: 1, learnerId: 1, createdAt: -1 });
  schema.index({ userId: 1, learnerId: 1, char: 1, createdAt: 1 });
  TextbookCheck = mongoose.model<TextbookCheckProps>('TextbookCheck', schema);
} else {
  TextbookCheck = mongoose.models.TextbookCheck as Model<TextbookCheckProps>;
}

export { TextbookCharProgress, TextbookLessonProgress, TextbookCheck };
