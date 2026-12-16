export type DifficultyLevel = 'Easy' | 'Difficult' | 'Hard' | 'Scenario Based' | 'Mixed';

export type LegacyDifficultyLevel = 'Level 1' | 'Level 2' | 'Level 3' | 'Level 4';

export type ExamStyle = 'General Academic' | 'School Boards' | 'Exam';

export function mapLevelToNumber(level?: string): number {
  switch (level) {
    case 'Easy':
    case 'Level 1':
      return 1;
    case 'Difficult':
    case 'Level 2':
      return 2;
    case 'Hard':
    case 'Level 3':
      return 3;
    case 'Scenario Based':
    case 'Level 4':
      return 4;
    default:
      return 1;
  }
}

export function normalizeLevelLabel(level?: string): DifficultyLevel {
  switch (level) {
    case 'Level 1':
    case 'Easy':
      return 'Easy';
    case 'Level 2':
    case 'Difficult':
      return 'Difficult';
    case 'Level 3':
    case 'Hard':
      return 'Hard';
    case 'Level 4':
    case 'Scenario Based':
      return 'Scenario Based';
    case 'Mixed':
      return 'Mixed';
    default:
      return 'Easy';
  }
}

export interface UserProfile {
  id: string;
  name: string; // What the website should call you
  email?: string;
  avatarSeed?: string;
  createdAt: string;
  dailyChatCount: number;
  lastChatDate: string; // YYYY-MM-DD
  dailyLimit: number; // default 30
  studyStreakDays: number;
  lastActiveDate: string;
}

export interface StudyMaterial {
  id: string;
  userId: string;
  title: string;
  fileName: string;
  fileType: 'pdf' | 'image' | 'text';
  fileSize?: number;
  previewUrl?: string;
  extractedText: string;
  summary?: string;
  createdAt: string;
  unlockedLevel: number; // 1, 2, 3, or 4
  levelScores: Record<number, { highestScore: number; attempts: number; lastTaken: string }>;
  mcqCount: number;
  flashcardCount: number;
}

export type MCQType =
  | 'conceptual'
  | 'application'
  | 'statement'
  | 'assertion_reason'
  | 'not_except'
  | 'match_sequence'
  | 'numerical';

export interface MCQ {
  id: string;
  materialId: string;
  question: string;
  type: MCQType | string;
  level: DifficultyLevel | LegacyDifficultyLevel | string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correct: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  why_others_wrong: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  exam_tip: string;
  topic: string;
  createdAt?: string;
}

export interface QuizSession {
  id: string;
  userId: string;
  materialId?: string;
  materialTitle: string;
  level: DifficultyLevel;
  examType: string;
  questions: MCQ[];
  userAnswers: Record<string, 'A' | 'B' | 'C' | 'D'>;
  score: number;
  percentage: number;
  passed: boolean; // >= 70%
  completedAt: string;
  timeSpentSeconds: number;
  instantFeedback: boolean;
  isRetryMistakes?: boolean;
}

export type FlashcardTag =
  | 'definition'
  | 'formula'
  | 'date'
  | 'concept'
  | 'comparison'
  | 'exception';

export interface Flashcard {
  id: string;
  userId: string;
  materialId: string;
  materialTitle: string;
  front: string;
  back: string;
  topic: string;
  tag: FlashcardTag;
  status: 'learning' | 'mastered';
  reviewCount: number;
  lastReviewed?: string;
  createdAt: string;
}

export interface MistakeItem {
  id: string;
  userId: string;
  materialId: string;
  materialTitle: string;
  questionId: string;
  question: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  userWrongAnswer: 'A' | 'B' | 'C' | 'D';
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  why_others_wrong: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  exam_tip: string;
  level: string;
  topic: string;
  date: string;
  status: 'needs_review' | 'improved';
  retryCount: number;
  improvedAt?: string;
}

export interface TutorMessage {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  timestamp: string;
  contextQuestion?: {
    question: string;
    userAnswer?: string;
    correctAnswer?: string;
    explanation?: string;
    topic?: string;
  };
  isOutsideMaterial?: boolean;
}

export interface TutorChatSession {
  id: string;
  userId: string;
  materialId?: string;
  materialTitle?: string;
  title: string;
  messages: TutorMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface DiaryEntry {
  id: string;
  userId: string;
  title: string;
  date: string; // YYYY-MM-DD
  body: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AppStats {
  quizzesTaken: number;
  averageScore: number;
  levelScores: Record<number, number>; // avg score per level
  mistakesToReview: number;
  mistakesImproved: number;
  cardsMastered: number;
  cardsLearning: number;
  totalCards: number;
  studyStreakDays: number;
}
